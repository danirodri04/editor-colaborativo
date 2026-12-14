#!/bin/sh
# Backup diario de PostgreSQL (corre en el contenedor "backup" de compose.yaml).
#
# - Todos los días a las BACKUP_HOUR (03 por defecto) guarda /backups/editor-AAAA-MM-DD_HHMMSS.dump
#   con pg_dump en formato "custom" (comprimido; se restaura con pg_restore, ver restore.sh).
# - Borra los backups de más de BACKUP_KEEP_DAYS días (14 por defecto).
# - `sh backup.sh --once` hace un backup ahora y termina (para probar o antes de actualizar).
# La conexión sale de las variables PGHOST, PGUSER, PGDATABASE y PGPASSWORD (las lee pg_dump).
set -u

KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
HOUR="${BACKUP_HOUR:-03}"

backup_once() {
	file="/backups/editor-$(date +%Y-%m-%d_%H%M%S).dump"
	# Primero a un archivo temporal: si pg_dump falla a la mitad, no queda un backup roto.
	if pg_dump --format=custom --file="$file.tmp"; then
		mv "$file.tmp" "$file"
		echo "$(date '+%F %T') Backup creado: $file ($(du -h "$file" | cut -f1))"
		find /backups -name 'editor-*.dump' -mtime +"$KEEP_DAYS" -print -delete
	else
		rm -f "$file.tmp"
		echo "$(date '+%F %T') ERROR: falló el backup" >&2
		return 1
	fi
}

if [ "${1:-}" = "--once" ]; then
	backup_once
	exit $?
fi

echo "Backups diarios a las ${HOUR}:00, se guardan ${KEEP_DAYS} días."
while true; do
	now=$(date +%s)
	next=$(date -d "today ${HOUR}:00" +%s)
	if [ "$next" -le "$now" ]; then
		next=$(date -d "tomorrow ${HOUR}:00" +%s)
	fi
	sleep $((next - now))
	backup_once || true # si falla, se avisa en el log y se reintenta al día siguiente
done
