# API (FastAPI). Imagen oficial de Python 3.14, variante "slim" (Debian mínimo).
FROM python:3.14-slim

# Sin archivos .pyc y con la salida sin buffer (los logs aparecen al instante en docker logs).
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Primero solo las dependencias: si el código cambia pero ellas no, Docker reutiliza esta capa.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# El código (sin pruebas, ni entorno virtual, ni .env: ver .dockerignore).
COPY *.py ./

# Usuario sin privilegios: si alguien encontrara una falla en la API, no sería root.
RUN useradd --uid 10001 --no-create-home app
USER app

EXPOSE 8000
# Escucha en todas las interfaces, pero solo dentro de la red interna de Docker (no se publica).
CMD ["fastapi", "run", "main.py", "--host", "0.0.0.0", "--port", "8000"]
