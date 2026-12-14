#!/bin/sh
# Restaura un backup hecho por backup.sh.
#
#   sh restore.sh /backups/editor-AAAA-MM-DD_HHMMSS.dump [base]
#
# - Sin [base], restaura sobre la base "editor" (la real). Antes hay que frenar la API y el sync
#   (docker compose stop api sync) para que nadie escriba mientras tanto.
# - Con otra base (por ejemplo editor_prueba), la crea si no existe: sirve para probar un backup
#   sin tocar los datos reales.
set -eu

file="${1:?Indicá el archivo de backup}"
target="${2:-editor}"

if [ "$target" != "editor" ]; then
	createdb "$target" 2>/dev/null || echo "La base $target ya existía."
fi
# --clean --if-exists: borra y vuelve a crear los objetos del backup (tablas, índices).
# --no-owner: los objetos quedan a nombre del usuario que restaura.
pg_restore --clean --if-exists --no-owner --dbname="$target" "$file"
echo "Restaurado $file en la base $target."
