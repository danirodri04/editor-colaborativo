# Frontend (Next.js) en modo producción. Dos etapas: una construye y la otra solo corre el
# resultado, así la imagen final no lleva el código fuente ni las herramientas de compilación.

# --- Etapa 1: construir ---
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Dirección pública del sitio (https://servidor). Next la usa al construir para armar la CSP, así
# que si cambia el nombre del servidor hay que volver a construir esta imagen.
ARG SITE_URL
ENV SITE_URL=$SITE_URL \
    NEXT_OUTPUT=standalone \
    NEXT_PUBLIC_SYNC_URL=/sync \
    API_URL=http://api:8000 \
    NEXT_TELEMETRY_DISABLED=1
RUN test -n "$SITE_URL" && npm run build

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
