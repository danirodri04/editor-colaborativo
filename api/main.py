from contextlib import asynccontextmanager

from fastapi import FastAPI

from database import create_tables, get_connection


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(title="Editor colaborativo API", lifespan=lifespan)


@app.get("/health")
def health():
    with get_connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok", "database": "ok"}
