from fastapi import FastAPI

app = FastAPI(title="Editor colaborativo API")


@app.get("/health")
def health():
    return {"status": "ok"}
