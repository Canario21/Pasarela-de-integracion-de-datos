#!/bin/bash
# Crea una base de datos y un usuario propios para HAPI FHIR y para Open Integration Engine.
# Solo se ejecuta la primera vez que arranca PostgreSQL con el volumen vacío.
set -euo pipefail

create_db() {
  local db="$1" user="$2" pass="$3"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -c "CREATE USER \"$user\" WITH PASSWORD '$pass';" \
    -c "CREATE DATABASE \"$db\" OWNER \"$user\";"
}

create_db "$HAPI_DB" "$HAPI_DB_USER" "$HAPI_DB_PASSWORD"
create_db "$OIE_DB" "$OIE_DB_USER" "$OIE_DB_PASSWORD"
