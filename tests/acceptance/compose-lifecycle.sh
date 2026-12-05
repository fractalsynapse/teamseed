#!/bin/sh
set -eu

if [ -z "${TEAMSEED_AUDIT_PROJECT:-}" ]; then
  exec sh scripts/audit.sh lifecycle
fi

project=$TEAMSEED_AUDIT_PROJECT
scratch=$(mktemp -d)
chmod 755 "$scratch"

stack() {
  docker compose -p "$project" "$@"
}

fault_stack() {
  docker compose -p "$project" -f compose.yaml -f "$scratch/failure.yaml" "$@"
}

trap 'rm -r -- "$scratch"' EXIT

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

stack stop postgres
node --input-type=module - "$TEAMSEED_ACCEPTANCE_ORIGIN" <<'JS'
import assert from 'node:assert/strict';
const response = await fetch(new URL('/readyz', process.argv[2]), { signal: AbortSignal.timeout(10_000) });
assert.equal(response.status, 503);
assert.deepEqual(await response.json(), { status: 'unavailable' });
JS
stack up --wait --wait-timeout 150
printf '%s\n' 'Readiness reported PostgreSQL loss and recovered after the database restarted.'

# The fault scenario requires an empty database. Retire the first stack
# before reusing its project and ports.
stack down --volumes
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
