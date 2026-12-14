import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from typing import Annotated, Literal
from urllib.parse import unquote

import psycopg
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool

import admin
import auth
import history
import versions
from database import (
    create_tables,
    get_connection,
    get_document,
    list_document_names,
    save_document,
)
from security import verify_api_secret
from sessions import delete_expired_sessions

# Límite de tamaño para una versión (un documento de texto real queda muy por debajo).
MAX_DOCUMENT_BYTES = 5 * 1024 * 1024


logger = logging.getLogger(__name__)

# Cada cuánto se borran las sesiones vencidas mientras la API está prendida.
SESSION_CLEANUP_INTERVAL_SECONDS = 60 * 60


async def clean_expired_sessions_forever(interval: float) -> None:
    # Si una limpieza falla (por ejemplo, la base no responde), se registra y se sigue:
    # la próxima vuelta lo intenta de nuevo. Las sesiones vencidas igual no sirven para entrar.
    while True:
        await asyncio.sleep(interval)
        try:
            await run_in_threadpool(delete_expired_sessions)
        except Exception:
            logger.exception("No se pudieron borrar las sesiones vencidas")


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    versions.create_versions_table()
    delete_expired_sessions()
    cleanup = asyncio.create_task(clean_expired_sessions_forever(SESSION_CLEANUP_INTERVAL_SECONDS))
    yield
    # Al apagar la API se corta la tarea de limpieza.
    cleanup.cancel()
    with suppress(asyncio.CancelledError):
        await cleanup


app = FastAPI(title="Editor colaborativo API", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(history.router)
app.include_router(admin.router)


@app.get("/health")
def health():
    with get_connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok", "database": "ok"}


# Lista de nombres (para scripts de mantenimiento, como la conversión del 5.8). Protegida.
@app.get("/documents", dependencies=[Depends(verify_api_secret)])
def read_document_names() -> list[str]:
    return list_document_names()


@app.get("/documents/{name}", dependencies=[Depends(verify_api_secret)])
def read_document(name: str):
    content = get_document(name)
    if content is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    return Response(content=content, media_type="application/octet-stream")


MAX_TITLE_LENGTH = 100


def clean_title(raw: str | None) -> str | None:
    """Título que manda el sync en X-Document-Title (codificado con encodeURIComponent).
    Se decodifica, se sacan caracteres de control y se limita el largo. None = no vino."""
    if raw is None:
        return None
    text = unquote(raw, errors="replace")
    # Caracteres de control (saltos de línea, tabulaciones, \x00...) → espacio.
    text = "".join(char if char.isprintable() else " " for char in text)
    return " ".join(text.split())[:MAX_TITLE_LENGTH]


@app.put("/documents/{name}", status_code=204, dependencies=[Depends(verify_api_secret)])
async def write_document(name: str, request: Request):
    content = await request.body()
    if not content:
        raise HTTPException(status_code=400, detail="El cuerpo del pedido está vacío")
    title = clean_title(request.headers.get("x-document-title"))
    # Solo se guardan documentos ya registrados para una empresa (al pedir el token).
    if not await run_in_threadpool(save_document, name, content, title):
        raise HTTPException(status_code=404, detail="Documento no registrado")
    # Historial (5.6): como mucho una versión automática cada 10 minutos.
    await run_in_threadpool(versions.save_auto_version_if_due, name, content)
    return Response(status_code=204)


# Versión manual o "antes de restaurar" (5.6). La pide el sync, que tiene el contenido actual
# del documento y sabe quién es el usuario por el token; por eso es una ruta interna.
@app.post(
    "/documents/{name}/versions",
    status_code=201,
    dependencies=[Depends(verify_api_secret)],
)
async def create_document_version(
    name: str,
    request: Request,
    kind: Annotated[Literal["manual", "before_restore"], Query()],
    author_id: Annotated[int, Query(gt=0)],
) -> dict:
    content = await request.body()
    if not content:
        raise HTTPException(status_code=400, detail="El cuerpo del pedido está vacío")
    if len(content) > MAX_DOCUMENT_BYTES:
        raise HTTPException(status_code=413, detail="Documento demasiado grande")
    try:
        version = await run_in_threadpool(versions.save_version, name, content, kind, author_id)
    except psycopg.errors.ForeignKeyViolation:
        raise HTTPException(status_code=400, detail="Autor inexistente") from None
    return {"id": version["id"], "created_at": version["created_at"].isoformat()}
