from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool

import auth
from database import (
    create_tables,
    get_connection,
    get_document,
    list_document_names,
    save_document,
)
from security import verify_api_secret
from sessions import delete_expired_sessions


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    delete_expired_sessions()
    yield


app = FastAPI(title="Editor colaborativo API", lifespan=lifespan)
app.include_router(auth.router)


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


@app.put("/documents/{name}", status_code=204, dependencies=[Depends(verify_api_secret)])
async def write_document(name: str, request: Request):
    content = await request.body()
    if not content:
        raise HTTPException(status_code=400, detail="El cuerpo del pedido está vacío")
    await run_in_threadpool(save_document, name, content)
    return Response(status_code=204)
