# Frontend (Next.js) en modo producción. Dos etapas: una construye y la otra solo corre el
# resultado, así la imagen final no lleva el código fuente ni las herramientas de compilación.

# --- Etapa 1: construir ---
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Next lee next.config al construir (rewrites y CSP quedan fijos en la imagen), por eso estas
# direcciones son argumentos de construcción: si cambian, hay que volver a construir.
# - SITE_URL: dirección del sitio en el navegador.
# - NEXT_PUBLIC_SYNC_URL: dirección del sync para el navegador (puerto publicado en la máquina).
# - API_URL: la API dentro de la red de Docker (Next le pasa /api/auth, /api/history y /api/doc).
ARG SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_SYNC_URL=ws://127.0.0.1:1234
ENV SITE_URL=$SITE_URL \
    NEXT_PUBLIC_SYNC_URL=$NEXT_PUBLIC_SYNC_URL \
    NEXT_OUTPUT=standalone \
    API_URL=http://api:8000 \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --- Etapa 2: correr ---
FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
# Según la doc de Next (output: standalone): server.js + public/ + .next/static/.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
