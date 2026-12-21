#!/bin/sh
set -eu

if [ -z "${TEAMSEED_AUDIT_PROJECT:-}" ]; then
  exec npm run audit -- lifecycle
fi

project=$TEAMSEED_AUDIT_PROJECT
scratch=$(mktemp -d)
chmod 755 "$scratch"

stack() {
  docker compose -p "$project" "$@"
}

fault_stack() {
  COMPOSE_FILE="$COMPOSE_FILE:$scratch/failure.yaml" docker compose -p "$project" "$@"
}

trap 'rm -r -- "$scratch"' EXIT

fixture_revision() {
  stack exec -T postgres psql -U postgres -d teamseed -Atqc \
    "SELECT xmin FROM audit_fixture.local_fixture_manifests WHERE workspace_id = 'ws_fractal_synapse'"
}

keycloak_realm() {
  stack exec -T postgres psql -U postgres -d keycloak -Atqc \
    "SELECT id FROM realm WHERE name = 'teamseed'"
}

stack config --quiet
stack up --wait --wait-timeout 150 postgres identity
db() { stack exec -T postgres psql -U postgres -d teamseed -v ON_ERROR_STOP=1 -Atqc "$1"; }
db 'CREATE TABLE schema_migrations (retired text)'
if timeout 60 docker compose -p "$project" run --rm --no-deps app > "$scratch/old-ledger.log" 2>&1; then
  printf '%s\n' 'The obsolete database ledger unexpectedly passed migration.' >&2
  exit 1
fi
grep -q 'obsolete migration ledger' "$scratch/old-ledger.log" || { cat "$scratch/old-ledger.log" >&2; exit 1; }
test "$(db "SELECT to_regclass('public.treeseed_schema_migrations') IS NULL")" = t
db 'DROP TABLE schema_migrations'
db "CREATE TABLE treeseed_schema_migrations (name text PRIMARY KEY, checksum text NOT NULL,
      sequence bigint GENERATED ALWAYS AS IDENTITY);
    INSERT INTO treeseed_schema_migrations (name, checksum) VALUES
      ('publishing-database/001_publishing_core.sql', 'bfcca392537d1b5c209dc23806ef0234db4739f4a97089c871304b2cdaa4a43b');
    ALTER TABLE treeseed_schema_migrations OWNER TO teamseed;"
if timeout 60 docker compose -p "$project" run --rm --no-deps app > "$scratch/current-release-ledger.log" 2>&1; then
  printf '%s\n' 'The previous release ledger unexpectedly passed the fresh-baseline check.' >&2
  exit 1
fi
grep -q 'Start with a fresh database and restore a logical backup' "$scratch/current-release-ledger.log" || { cat "$scratch/current-release-ledger.log" >&2; exit 1; }
test "$(db "SELECT to_regclass('public.documents') IS NULL")" = t
db 'DROP TABLE treeseed_schema_migrations'
printf '%s\n' 'Startup refused both the obsolete and previous release ledgers.'
stack up --wait --wait-timeout 150
fixture=$(fixture_revision)
realm=$(keycloak_realm)
test -n "$fixture"
test -n "$realm"
stack up --no-deps --force-recreate --wait --wait-timeout 150 app
test "$fixture" = "$(fixture_revision)"

stack down
stack up --wait --wait-timeout 150
test "$fixture" = "$(fixture_revision)"
test "$realm" = "$(keycloak_realm)"
printf '%s\n' 'Retained database volumes, realm identity, and equivalent fixture retry verified.'

stack stop postgres
node node_modules/@fractalsynapse/treeseed/dist/apps/cli/src/deployment/check-unavailable.js "$TEAMSEED_ACCEPTANCE_ORIGIN"
stack up --wait --wait-timeout 150
printf '%s\n' 'Readiness reported PostgreSQL loss and recovered after the database restarted.'

db 'ALTER TABLE treeseed_schema_migrations ALTER COLUMN sequence DROP IDENTITY;
    UPDATE treeseed_schema_migrations SET sequence = -sequence'
test "$(curl -sS -o /dev/null -w '%{http_code}' "$TEAMSEED_ACCEPTANCE_ORIGIN/readyz")" = 503
db 'UPDATE treeseed_schema_migrations SET sequence = -sequence;
    ALTER TABLE treeseed_schema_migrations ALTER COLUMN sequence ADD GENERATED ALWAYS AS IDENTITY (START WITH 3)'
test "$(curl -sS -o /dev/null -w '%{http_code}' "$TEAMSEED_ACCEPTANCE_ORIGIN/readyz")" = 200
printf '%s\n' 'Readiness refused the reversed migration ledger and accepted the restored order.'

# The fault scenario requires an empty database. Retire the first stack
# before reusing its project and ports.
stack down --volumes
printf '%s\n' 'SELECT * FROM migration_acceptance_missing_relation;' > "$scratch/999_intentional_failure.sql"
cat > "$scratch/migrate.sh" <<'SH'
#!/bin/sh
set -eu
cp /acceptance/999_intentional_failure.sql config/postgres/migrations/
node --input-type=module-typescript <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'packages/runtime/src/installation-plugin.ts';
const source = readFileSync(file, 'utf8');
const marker = 'migrations: [';
if (!source.includes(marker)) throw new Error('Installation plugin did not declare migrations.');
writeFileSync(file, source.replace(/(migrations: \[[^\]]*)(\])/, "$1, './../../../config/postgres/migrations/999_intentional_failure.sql'$2"));
NODE
./node_modules/.bin/trsd plugin build
./node_modules/.bin/trsd build
exec ./node_modules/.bin/trsd serve
SH
cat > "$scratch/failure.yaml" <<EOF
services:
  app:
    user: '0:0'
    command: [sh, /acceptance/migrate.sh]
    volumes:
      - $scratch:/acceptance:ro
EOF

stack up --wait --wait-timeout 150 postgres identity
if fault_stack up --no-deps --wait --wait-timeout 150 app; then
  printf '%s\n' 'The intentionally failing migration unexpectedly started the app.' >&2
  exit 1
fi
fault_logs=$(fault_stack logs --no-color app)
if ! printf '%s\n' "$fault_logs" | grep -q 'relation "migration_acceptance_missing_relation" does not exist'; then
  printf '%s\n' "$fault_logs" >&2
  exit 1
fi
test -z "$(fault_stack ps --status running --quiet app)"
rolled_back=$(fault_stack exec -T postgres psql -U postgres -d teamseed -Atqc \
  "SELECT to_regclass('public.treeseed_schema_migrations') IS NULL
    AND to_regclass('public.documents') IS NULL AND to_regclass('public.local_fixture_manifests') IS NULL")
test "$rolled_back" = t
printf '%s\n' 'The failing migration rolled back and prevented app startup.'
stack up --force-recreate --wait --wait-timeout 150
test -n "$(fixture_revision)"
printf '%s\n' 'The reviewed profile migrated the same database successfully on retry.'
