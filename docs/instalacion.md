# Instalación en el servidor (modo empresa)

Guía corta para instalar el editor en un servidor propio al que las empresas cliente entran por VPN.
Todo corre con Docker Compose: PostgreSQL, la API, el servidor de sincronización, el frontend, Caddy (HTTPS) y un servicio de backups diarios.

```
Computadoras (VPN) ──HTTPS 443──▶ Caddy ──▶ frontend (Next) ──▶ API ──▶ PostgreSQL
                                     └─/sync (WebSocket)──▶ sync ──▶ API
```

Desde afuera solo se entra por Caddy (puertos 443 y 80; el 80 redirige a HTTPS). La base, la API y el sync no publican puertos.

## 1. Requisitos

- Docker con Docker Compose v2 (`docker version` y `docker compose version` tienen que responder).
- Un nombre para el servidor que las computadoras de la VPN puedan resolver, por ejemplo `editor.empresa.local`. Puede ser una entrada en el DNS interno o una línea en el archivo `hosts` de cada computadora.
- El firewall del servidor tiene que permitir el puerto 443 (y el 80, si se quiere la redirección) desde la VPN.

## 2. Configuración

```bash
cp .env.example .env
```

Completar `.env`. El archivo tiene secretos: no se sube a Git y solo lo lee el administrador del servidor.

| Variable | Qué es |
|---|---|
| `SITE_HOST` | Nombre del servidor, sin `https://` (por ejemplo `editor.empresa.local`). |
| `POSTGRES_PASSWORD` | Contraseña de la base. Solo letras y números: `openssl rand -hex 32`. |
| `API_SECRET` | Clave entre la API y el sync (al menos 32 caracteres): `openssl rand -hex 32`. |
| `TZ` | Zona horaria (por defecto `America/Argentina/Buenos_Aires`). |
| `BACKUP_HOUR`, `BACKUP_KEEP_DAYS`, `BACKUP_DIR` | Hora del backup diario, días que se guardan y carpeta del servidor. |

Sin `openssl`, en PowerShell sirve: `-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })`.

## 3. Levantar todo

```bash
docker compose up -d --build
docker compose ps        # todos "Up"; api y postgres "healthy"
```

La primera vez tarda unos minutos, porque construye las imágenes. La API crea las tablas sola al arrancar.

> Si se cambia `SITE_HOST`, hay que volver a construir el frontend (`docker compose up -d --build frontend`), porque Next arma la política de seguridad (CSP) con ese nombre al compilar.

## 4. Certificado HTTPS en las computadoras

Caddy firma los certificados con su propia autoridad certificante interna (`tls internal`), porque en una red privada no se puede usar Let's Encrypt. Cada computadora tiene que confiar en el certificado raíz **una sola vez**. Ese certificado dura 10 años, y Caddy renueva solo los demás.

Para sacar el certificado del servidor:

```bash
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
```

Para instalarlo en cada computadora:

- **Windows:** abrir `caddy-root.crt` → "Instalar certificado" → "Equipo local" → "Colocar todos los certificados en el siguiente almacén" → "Entidades de certificación raíz de confianza". Otra opción, como administrador: `certutil -addstore -f ROOT caddy-root.crt`.
- **macOS:** abrirlo con "Acceso a Llaveros", agregarlo al llavero "Sistema" y marcarlo como "Confiar siempre".
- **Linux (Debian/Ubuntu):** copiarlo a `/usr/local/share/ca-certificates/caddy-root.crt` y correr `sudo update-ca-certificates`.
- **Firefox** usa su propio almacén: en Ajustes → Privacidad y seguridad → Certificados → Ver certificados → Autoridades → Importar.

El volumen `caddy-data` guarda esa autoridad certificante. Si se borra, Caddy crea otra y hay que repetir este paso en todas las computadoras.

## 5. Crear una empresa y su administrador

```bash
docker compose exec api python manage.py crear-empresa "Nombre de la empresa" --admin usuario --nombre "Nombre y apellido"
```

Pide la contraseña dos veces. No se ve al escribirla, no queda en el historial y nunca se muestra (mínimo 12 caracteres).
Después, ese administrador entra a `https://SITE_HOST`, va al ícono de personas de la barra y desde ahí crea al resto de los usuarios de su empresa, los da de baja o les restablece la contraseña.

Para automatizarlo sin terminal interactiva, la contraseña se puede pasar desde un archivo:
`docker compose exec -T api python manage.py crear-empresa "Empresa" --admin usuario --password-stdin < archivo`.

## 6. Backups

El servicio `backup` hace un `pg_dump` todos los días a las `BACKUP_HOUR` en `BACKUP_DIR`. Los archivos se llaman `editor-AAAA-MM-DD_HHMMSS.dump` y se borran los de más de `BACKUP_KEEP_DAYS` días. Conviene copiar esa carpeta a otro disco o equipo: si el servidor se rompe, el backup no puede estar solo ahí.

```bash
docker compose run --rm backup --once        # backup ahora (por ejemplo, antes de actualizar)
docker compose logs backup                   # ver los últimos backups
```

**Probar un backup sin tocar los datos reales:** lo restaura en otra base y la compara con la real.

```bash
docker compose run --rm --entrypoint sh backup /scripts/restore.sh /backups/editor-AAAA-MM-DD_HHMMSS.dump editor_prueba
docker compose exec postgres psql -U editor -d editor_prueba -c "SELECT count(*) FROM documents"
docker compose exec postgres psql -U editor -d editor -c "DROP DATABASE editor_prueba"
```

**Restaurar de verdad** (reemplaza los datos actuales por los del backup):

```bash
docker compose run --rm backup --once                    # por las dudas, un backup del estado actual
docker compose stop api sync                             # que nadie escriba mientras tanto
docker compose run --rm --entrypoint sh backup /scripts/restore.sh /backups/editor-AAAA-MM-DD_HHMMSS.dump
docker compose start api sync
```

## 7. Actualizar

```bash
docker compose run --rm backup --once
git pull
docker compose up -d --build
```

Los datos viven en los volúmenes `postgres-data` y `caddy-data`: sobreviven a `docker compose down` y a las actualizaciones. **No** usar `docker compose down -v`, porque `-v` borra los volúmenes, es decir, la base y la autoridad certificante.

## 8. Problemas frecuentes

- **"La conexión no es privada" en el navegador:** falta instalar el certificado raíz (paso 4) en esa computadora, o el nombre usado no es `SITE_HOST`.
- **El editor queda en "Sin conexión":** revisar `docker compose logs sync caddy`. El WebSocket entra por `https://SITE_HOST/sync`.
- **Ver qué pasa:** `docker compose logs -f api` (o `sync`, `frontend`, `caddy`, `backup`).
