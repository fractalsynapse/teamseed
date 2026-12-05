#!/bin/sh
set -eu

project=${TEAMSEED_ACCEPTANCE_PROJECT:-teamseed-acceptance}
fault_project="teamseed-migration-failure-$$"
scratch=$(mktemp -d)
chmod 755 "$scratch"

stack() {
  docker compose -p "$project" "$@"
}

fault_stack() {
  TEAMSEED_PORT=14321 TEAMSEED_IDENTITY_PORT=18082 TEAMSEED_MAIL_PORT=18086 docker compose \
    -p "$fault_project" -f compose.yaml -f "$scratch/failure.yaml" "$@"
}

cleanup() {
  if [ -f "$scratch/failure.yaml" ]; then fault_stack down --volumes; fi
  rm -r -- "$scratch"
}
trap cleanup EXIT

fixture_revision() {
  stack exec -T postgres psql -U postgres -d teamseed -Atqc \
    "SELECT xmin FROM local_fixture_manifests WHERE workspace_id = 'ws_fractal_synapse'"
}

keycloak_realm() {
  stack exec -T postgres psql -U postgres -d keycloak -Atqc \
    "SELECT id FROM realm WHERE name = 'teamseed'"
}

stack config --quiet
stack up --wait --wait-timeout 150
fixture=$(fixture_revision)
realm=$(keycloak_realm)
test -n "$fixture"
test -n "$realm"
stack run --rm migrate
test "$fixture" = "$(fixture_revision)"

stack down
stack up --wait --wait-timeout 150
test "$fixture" = "$(fixture_revision)"
test "$realm" = "$(keycloak_realm)"
printf '%s\n' 'Retained database volumes, realm identity, and equivalent fixture retry verified.'

cp config/postgres/migrations/*.sql "$scratch/"
printf '%s\n' 'SELECT * FROM migration_acceptance_missing_relation;' > "$scratch/999_intentional_failure.sql"
cat > "$scratch/failure.yaml" <<EOF
services:
  migrate:
    environment:
      TEAMSEED_MIGRATIONS_DIRECTORY: /acceptance-migrations
    volumes:
      - $scratch:/acceptance-migrations:ro
EOF

if fault_stack up --wait --wait-timeout 150; then
  printf '%s\n' 'The intentionally failing migration unexpectedly started the app.' >&2
  exit 1
fi
fault_stack logs migrate | grep -q 'relation "migration_acceptance_missing_relation" does not exist'
test -z "$(fault_stack ps --status running --quiet app)"
rolled_back=$(fault_stack exec -T postgres psql -U postgres -d teamseed -Atqc \
  "SELECT to_regclass('public.schema_migrations') IS NULL AND to_regclass('public.local_fixture_manifests') IS NULL")
test "$rolled_back" = t
printf '%s\n' 'The failing migration rolled back and prevented app startup.'
