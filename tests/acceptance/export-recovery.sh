#!/bin/sh
set -eu

TEAMSEED_ACCEPTANCE_EXPORT_PROJECT="teamseed-export-acceptance-$$"
TEAMSEED_PORT=14323
TEAMSEED_IDENTITY_PORT=18083
TEAMSEED_MAIL_PORT=18085
TEAMSEED_ACCEPTANCE_ORIGIN="http://127.0.0.1:$TEAMSEED_PORT"
TEAMSEED_ACCEPTANCE_ISSUER="http://127.0.0.1:$TEAMSEED_IDENTITY_PORT/realms/teamseed"
TEAMSEED_ACCEPTANCE_EXPECT_LARGE=1
export TEAMSEED_ACCEPTANCE_EXPORT_PROJECT TEAMSEED_PORT TEAMSEED_IDENTITY_PORT TEAMSEED_MAIL_PORT
export TEAMSEED_ACCEPTANCE_ORIGIN TEAMSEED_ACCEPTANCE_ISSUER TEAMSEED_ACCEPTANCE_EXPECT_LARGE

compose() { docker compose -p "$TEAMSEED_ACCEPTANCE_EXPORT_PROJECT" "$@"; }
trap 'compose down --volumes' EXIT
compose up --wait --wait-timeout 120

compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d teamseed <<'SQL'
INSERT INTO governance_books (id, workspace_id, document_type, title, visibility)
SELECT 'doc_export_stress_' || n, 'ws_fractal_synapse', 'guide', 'Export stress fixture ' || n, 'organization'
FROM generate_series(1, 12) n;
INSERT INTO governance_editions (id, document_id, number, created_at, content)
SELECT 'ver_export_stress_' || n, 'doc_export_stress_' || n, 1, now(), jsonb_build_object(
  'title', 'Export stress fixture ' || n,
  'summary', 'Local large-library test.',
  'bodyMarkdown', repeat(E'Evidence used to verify complete local streaming.\n', 4700),
  'links', '[]'::jsonb, 'measureTargets', '[]'::jsonb
) FROM generate_series(1, 12) n;
INSERT INTO governance_adoptions (document_id, version_id, decision_id, effective_at)
SELECT 'doc_export_stress_' || n, 'ver_export_stress_' || n, 'dec_export_stress_' || n, now()
FROM generate_series(1, 12) n;
SQL

node --test tests/acceptance/export.test.ts
node --test tests/acceptance/export-recovery.test.ts
