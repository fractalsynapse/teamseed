#!/bin/sh
set -eu

psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 \
  --set teamseed_password="$TEAMSEED_DATABASE_PASSWORD" \
  --set keycloak_password="$KEYCLOAK_DATABASE_PASSWORD" <<'SQL'
CREATE ROLE teamseed LOGIN PASSWORD :'teamseed_password';
CREATE ROLE keycloak LOGIN PASSWORD :'keycloak_password';
CREATE DATABASE teamseed OWNER teamseed;
CREATE DATABASE keycloak OWNER keycloak;
REVOKE CONNECT ON DATABASE teamseed FROM PUBLIC;
REVOKE CONNECT ON DATABASE keycloak FROM PUBLIC;
SQL
