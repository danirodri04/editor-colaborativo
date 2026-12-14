# Servidor de sincronización (Hocuspocus). Imagen oficial de Node 26 (LTS), variante "slim".
FROM node:26-slim

ENV NODE_ENV=production
WORKDIR /app

# Dependencias exactas del package-lock, sin las de desarrollo.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY *.js ./

# El usuario "node" ya viene en la imagen y no tiene privilegios.
USER node
EXPOSE 1234
# Las variables (API_URL, API_SECRET, SYNC_HOST) las pone Docker Compose: no hace falta .env.
CMD ["node", "index.js"]
