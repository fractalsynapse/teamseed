#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

mode=${1:-}
case "$mode" in
  neutral|neutral-visual) required_fixture=riverbend ;;
  historical-xml|historical-xml-source|historical-xml-restore|founding|founding-visual|founding-provider-visual|founding-credential|hosted) required_fixture=empty ;;
  visual|route-parity|lifecycle|treeseed-split-adoption|export-recovery|phase-4-website|integration) required_fixture=fractalsynapse ;;
  *) required_fixture= ;;
esac
audit_fixture=${TEAMSEED_AUDIT_FIXTURE:-${required_fixture:-fractalsynapse}}
case "$audit_fixture" in
  fractalsynapse|riverbend|empty) ;;
  *) printf 'Unknown Teamseed audit fixture "%s". Choose fractalsynapse, riverbend, or empty.\n' "$audit_fixture" >&2; exit 1 ;;
esac
if [ -n "$required_fixture" ] && [ "$audit_fixture" != "$required_fixture" ]; then
  printf 'The %s audit requires TEAMSEED_AUDIT_FIXTURE=%s.\n' "$mode" "$required_fixture" >&2
  exit 1
fi
TEAMSEED_AUDIT_FIXTURE=$audit_fixture
export TEAMSEED_AUDIT_FIXTURE

# Share the lock across checkouts for this user. Keep its file in place so
# concurrent processes always lock the same inode.
uid=$(id -u)
runtime_dir=/run/user/$uid
[ -d "$runtime_dir" ] || runtime_dir=/tmp/publishing-platform-audit-$uid
(umask 077; mkdir -p "$runtime_dir")
if ! command -v flock >/dev/null; then
  printf '%s\n' 'Teamseed audits require flock from util-linux.' >&2
  exit 1
fi
exec 9>"$runtime_dir/publishing-platform-audit.lock"
if ! flock -n 9; then
  printf '%s\n' 'A Teamseed audit is already running on this host.' >&2
  exit 1
fi

active_projects=$(docker ps --format '{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.project.working_dir"}}')
running=$(printf '%s\n' "$active_projects" | awk -F '|' -v root="$PWD" '
  ($1 ~ /^teamseed($|-)/ || $2 == root || index($2, root "/") == 1) && !seen[$1]++ { print $1 }
')
if [ -n "$running" ]; then
  printf 'Stop the running Teamseed projects before starting an audit.\n%s\n' "$running" >&2
  exit 1
fi

TEAMSEED_AUDIT_PROJECT=teamseed-audit-$$
if { [ "$mode" = founding-visual ] || { [ "$mode" = founding ] && [ "$#" = 1 ]; }; } &&
  { [ -z "${TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE:-}" ] || [ ! -r "$TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE" ]; }; then
  printf '%s\n' 'Set TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE to the readable, exact private Draft 2 file.' >&2
  exit 1
fi
check_project_available() {
  filter=label=com.docker.compose.project=$1
  resources=$(docker ps -aq --filter "$filter" &&
    docker volume ls -q --filter "$filter" &&
    docker network ls -q --filter "$filter")
  if [ -n "$resources" ]; then
    printf 'Audit project %s already has Docker resources.\n' "$1" >&2
    exit 1
  fi
}
check_project_available "$TEAMSEED_AUDIT_PROJECT"
restored_project=
if [ "$mode" = export-recovery ]; then
  restored_project=$TEAMSEED_AUDIT_PROJECT-restored
  check_project_available "$restored_project"
fi
COMPOSE_FILE="$PWD/compose.yaml"
fixture_dir=
historical_dir=
COMPOSE_PROJECT_NAME=$TEAMSEED_AUDIT_PROJECT
TEAMSEED_PORT=${TEAMSEED_AUDIT_PORT:-14324}
TEAMSEED_IDENTITY_PORT=${TEAMSEED_AUDIT_IDENTITY_PORT:-18087}
TEAMSEED_MAIL_PORT=${TEAMSEED_AUDIT_MAIL_PORT:-18088}
TEAMSEED_ACCEPTANCE_PROJECT=$TEAMSEED_AUDIT_PROJECT
TEAMSEED_ACCEPTANCE_ORIGIN=http://127.0.0.1:$TEAMSEED_PORT
TEAMSEED_ACCEPTANCE_ISSUER=http://127.0.0.1:$TEAMSEED_IDENTITY_PORT/realms/teamseed
TEAMSEED_ACCEPTANCE_MAIL=http://127.0.0.1:$TEAMSEED_MAIL_PORT
if [ "$audit_fixture" != fractalsynapse ]; then
  TEAMSEED_ORGANIZATION_NAME=${TEAMSEED_ORGANIZATION_NAME:-Riverbend Cooperative}
  export TEAMSEED_ORGANIZATION_NAME
else
  website_root=$(cd "${TEAMSEED_WEBSITE_CHECKOUT:-../fractalsynapse-website}" && pwd)
  TEAMSEED_AUDIT_FIXTURES=$website_root/tests/fixtures/fractalsynapse
  if [ ! -r "$TEAMSEED_AUDIT_FIXTURES/compose.yaml" ]; then
    printf 'The website checkout at %s does not contain the Fractal Synapse audit fixture.\n' "$website_root" >&2
    exit 1
  fi
  FRACTAL_SYNAPSE_DEPLOYMENT_DIR=$website_root/deployment/fractal-synapse
  FRACTAL_SYNAPSE_WORDMARK_FILE=$website_root/docs/mockups/assets/fractalsynapse-wordmark.png
  TEAMSEED_DEMO_FIXTURE_FILE=$TEAMSEED_AUDIT_FIXTURES/data/supplier-onboarding.json
  TEAMSEED_DEMO_PUBLIC_EDITIONS_FILE=$TEAMSEED_AUDIT_FIXTURES/data/fractal-synapse-public-editions.json
  export TEAMSEED_AUDIT_FIXTURES FRACTAL_SYNAPSE_DEPLOYMENT_DIR FRACTAL_SYNAPSE_WORDMARK_FILE
  export TEAMSEED_DEMO_FIXTURE_FILE TEAMSEED_DEMO_PUBLIC_EDITIONS_FILE
  COMPOSE_FILE="$COMPOSE_FILE:$FRACTAL_SYNAPSE_DEPLOYMENT_DIR/teamseed.compose.yaml:$TEAMSEED_AUDIT_FIXTURES/compose.yaml"
fi
export TEAMSEED_AUDIT_PROJECT TEAMSEED_PORT TEAMSEED_IDENTITY_PORT TEAMSEED_MAIL_PORT
export TEAMSEED_ACCEPTANCE_PROJECT TEAMSEED_ACCEPTANCE_ORIGIN TEAMSEED_ACCEPTANCE_ISSUER TEAMSEED_ACCEPTANCE_MAIL
export COMPOSE_FILE COMPOSE_PROJECT_NAME

stack() { docker compose -p "$TEAMSEED_AUDIT_PROJECT" "$@"; }

package_integration() {
  stack run --rm -e TEAMSEED_ISOLATED_ACCEPTANCE=1 \
    -e TEAMSEED_DEMO_FIXTURE_FILE=/fixtures/supplier-onboarding.json \
    -v "$PWD/tests/fixtures:/app/tests/fixtures:ro" app npm run test:integration
}

cleanup() {
  result=$?
  trap - EXIT
  if [ -n "$restored_project" ]; then
    docker compose -p "$restored_project" down --volumes --remove-orphans || result=1
  fi
  stack down --volumes --remove-orphans || result=1
  if [ -n "$historical_dir" ]; then
    rm -f "$historical_dir/source.xml" "$historical_dir/source.json"
    rmdir "$historical_dir" || result=1
  fi
  if [ -n "$fixture_dir" ]; then
    rm -f "$fixture_dir/compose.json" "$fixture_dir/website-compose.json" "$fixture_dir/profile-names.json" "$fixture_dir/profile-names.next" "$fixture_dir/participant-names.json" \
      "$fixture_dir/reference-time.txt" "$fixture_dir/reference-time.next" "$fixture_dir/prepared.json"
    rm -f "$fixture_dir/hosted.json" "$fixture_dir/proxy.key" "$fixture_dir/proxy.crt"
    rmdir "$fixture_dir" || result=1
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

if [ "$mode" = hosted ]; then
  mkdir -p .teamseed
  fixture_dir=$(mktemp -d "$PWD/.teamseed/audit-hosted.XXXXXX")
  TEAMSEED_HOSTED_PROXY_PORT=${TEAMSEED_HOSTED_PROXY_PORT:-24431}
  TEAMSEED_HOSTED_ORIGIN=https://teamseed.example.test:$TEAMSEED_HOSTED_PROXY_PORT
  TEAMSEED_HOSTED_IDENTITY=https://identity.example.test:$TEAMSEED_HOSTED_PROXY_PORT
  TEAMSEED_HOSTED_CERTIFICATE_DIR=$fixture_dir
  export TEAMSEED_HOSTED_PROXY_PORT TEAMSEED_HOSTED_ORIGIN TEAMSEED_HOSTED_IDENTITY TEAMSEED_HOSTED_CERTIFICATE_DIR
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=teamseed.example.test' \
    -addext 'subjectAltName=DNS:teamseed.example.test,DNS:identity.example.test' \
    -keyout "$fixture_dir/proxy.key" -out "$fixture_dir/proxy.crt" 2>/dev/null
  cat > "$fixture_dir/hosted.json" <<EOF
{"services":{
  "identity":{"environment":{"KC_HOSTNAME":"$TEAMSEED_HOSTED_IDENTITY","TEAMSEED_ORIGIN":"$TEAMSEED_HOSTED_ORIGIN"}},
  "app":{"environment":{"TEAMSEED_DEPLOY_PROFILE":"hosted","TEAMSEED_ORIGIN":"$TEAMSEED_HOSTED_ORIGIN","TEAMSEED_OIDC_ISSUER":"$TEAMSEED_HOSTED_IDENTITY/realms/teamseed","TEAMSEED_NOTICE_DELIVERY":"0","TEAMSEED_KEYCLOAK_ADMIN_CLIENT_ID":"hosted-audit-admin","TEAMSEED_KEYCLOAK_ADMIN_CLIENT_SECRET":"hosted-audit-only-secret"}}
}}
EOF
  COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/hosted.json"
fi

if [ "$audit_fixture" != empty ] || [ "$mode" = founding ] || [ "${mode#historical-xml}" != "$mode" ]; then
  mkdir -p .teamseed
  fixture_dir=$(mktemp -d "$PWD/.teamseed/audit-fixtures.XXXXXX")
  chmod 755 "$fixture_dir"
  printf '{}\n' > "$fixture_dir/profile-names.json"
  touch "$fixture_dir/reference-time.txt"
  chmod 644 "$fixture_dir/profile-names.json" "$fixture_dir/reference-time.txt"
  if [ "$audit_fixture" = fractalsynapse ]; then
    node scripts/audit-compose.ts names "$TEAMSEED_AUDIT_FIXTURES/data/demo-accounts.json" > "$fixture_dir/participant-names.json"
  else
    printf '{}\n' > "$fixture_dir/participant-names.json"
  fi
  node scripts/audit-compose.ts fixtures "$fixture_dir" > "$fixture_dir/compose.json"
  COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/compose.json"
  export TEAMSEED_AUDIT_PROFILE_DIR="$fixture_dir"
fi

if [ "$mode" = phase-4-website ]; then
  if [ -n "$(docker ps -q --filter label=com.docker.compose.service=website)" ]; then
    printf '%s\n' 'Stop the running Fractal Synapse website before starting an integrated audit.' >&2
    exit 1
  fi
  test -f "$website_root/compose.yaml"
  WEBSITE_PORT=${TEAMSEED_AUDIT_WEBSITE_PORT:-14325}
  WEBSITE_MAIL_PORT=${TEAMSEED_AUDIT_WEBSITE_MAIL_PORT:-18089}
  WEBSITE_ORIGIN=http://127.0.0.1:$WEBSITE_PORT
  WEBSITE_ACCEPTANCE_MAIL=http://127.0.0.1:$WEBSITE_MAIL_PORT
  TEAMSEED_PUBLIC_API_ORIGIN=http://app:4321
  TEAMSEED_BROWSER_ORIGIN=$TEAMSEED_ACCEPTANCE_ORIGIN
  TEAMSEED_PUBLIC_READER_ORIGIN=$WEBSITE_ORIGIN
  TEAMSEED_WEBSITE_AUDIT=1
  export WEBSITE_PORT WEBSITE_MAIL_PORT WEBSITE_ORIGIN WEBSITE_ACCEPTANCE_MAIL
  export TEAMSEED_PUBLIC_API_ORIGIN TEAMSEED_BROWSER_ORIGIN TEAMSEED_PUBLIC_READER_ORIGIN TEAMSEED_WEBSITE_AUDIT
  node scripts/audit-compose.ts website "$COMPOSE_FILE" "$website_root/compose.yaml" > "$fixture_dir/website-compose.json"
  COMPOSE_FILE="$fixture_dir/website-compose.json"
fi

if [ -n "${TEAMSEED_AUDIT_IMAGE:-}" ]; then
  TEAMSEED_IMAGE=$TEAMSEED_AUDIT_IMAGE
  export TEAMSEED_IMAGE
  docker image inspect "$TEAMSEED_IMAGE" --format '{{.Id}}'
  stack build identity
else
  stack build app identity
fi
if [ "$audit_fixture" != empty ] || [ -n "${TEAMSEED_AUDIT_PROFILE_DIR:-}" ]; then
  candidate=${TEAMSEED_IMAGE:-teamseed-local:development}
  if docker run --rm --entrypoint cat "$candidate" profiles/cooperative/cordis.yml | grep -q 'teamseed-identity-policy'; then
    audit_image=teamseed-local:cooperative-audit
    docker build --build-context fixtures="$PWD/tests/fixtures" --build-arg CANDIDATE="$candidate" \
      -f tests/fixtures/audit.Dockerfile -t "$audit_image" .
    TEAMSEED_IMAGE=$audit_image
    export TEAMSEED_IMAGE
    if [ "$audit_fixture" = riverbend ]; then
      node scripts/audit-compose.ts prepared > "$fixture_dir/prepared.json"
      COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/prepared.json"
    fi
  elif [ "$audit_fixture" = riverbend ]; then
    node scripts/audit-compose.ts prepared > "$fixture_dir/prepared.json"
    COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/prepared.json"
  fi
fi
case "$mode" in
  visual)
    shift
    stack up --wait --wait-timeout 150
    node tests/visual/run.mts "$@"
    ;;
  route-parity)
    shift
    printf '%s\n' '2026-12-13T15:30:00Z' > "$fixture_dir/reference-time.txt"
    stack up --wait --wait-timeout 150
    "$@"
    ;;
  lifecycle)
    sh tests/acceptance/compose-lifecycle.sh
    ;;
  treeseed-split-adoption)
    stack up --wait --wait-timeout 150 || { stack logs --no-color --tail 35 app identity postgres; exit 1; }
    node --test tests/acceptance/treeseed-split-adoption.test.mts
    ;;
  export-recovery)
    sh tests/acceptance/export-recovery.sh
    ;;
  phase-4-website)
    shift
    stack build website
    if ! stack up --wait --wait-timeout 150; then
      stack logs --no-color --tail 35 app audit-fixture website-db website-migrate website >&2
      exit 1
    fi
    if [ "$#" -gt 0 ]; then
      "$@"
    else
      node --test --test-concurrency=1 tests/acceptance/website-split.test.mts tests/acceptance/branding-settings.test.mts tests/acceptance/branding-sign-in.visual.test.mts
      node --test --test-name-pattern='public XML streams identical bytes through the website' tests/acceptance/knowledge-xml.test.ts
      stack exec -T -e TEAMSEED_ISOLATED_ACCEPTANCE=1 website node --test packages/inquiries/tests/intake.integration.test.ts
      (
        cd "$website_root"
        npm run test:acceptance:browser && node tests/visual/website-recovery.mts
      )
    fi
    ;;
  neutral|neutral-visual)
    shift
    stack up --wait --wait-timeout 150 || { stack logs --no-color --tail 50 app; exit 1; }
    if [ "$#" -gt 0 ]; then "$@"; else node --test tests/acceptance/neutral-installation.test.ts; fi
    ;;
  founding-credential)
    stack up --wait --wait-timeout 150 postgres identity
    stack run --rm --no-deps --user root --entrypoint sh app -ec '
      mv dist /tmp/tree-build
      test ! -e dist
      ./node_modules/.bin/trsd migrate
      credential=$(./node_modules/.bin/trsd setup credential)
      test -n "$credential"
    '
    printf '%s\n' 'The reviewed profile issued a setup credential without a web build.'
    ;;
  historical-xml|historical-xml-source|historical-xml-restore)
    if [ "$mode" = historical-xml ]; then
      historical_dir=$(mktemp -d)
      TEAMSEED_HISTORICAL_AUDIT_DIR=$historical_dir
    else
      test -d "${TEAMSEED_HISTORICAL_AUDIT_DIR:?Select a directory to keep the Historical knowledge rehearsal files.}"
    fi
    export TEAMSEED_HISTORICAL_AUDIT_DIR
    stack up --wait --wait-timeout 150
    if [ "$mode" != historical-xml-restore ]; then
      node --test --test-concurrency=1 tests/acceptance/founding-knowledge-xml.test.mts || { stack logs --no-color --tail 70 app; exit 1; }
    fi
    if [ "$mode" = historical-xml-source ]; then exit 0; fi
    for restore_mode in recovery test_copy; do
      if [ "$mode" = historical-xml ] || [ "$restore_mode" = test_copy ]; then
        stack down --volumes --remove-orphans
        stack up --wait --wait-timeout 150
      fi
      TEAMSEED_HISTORICAL_RESTORE_MODE=$restore_mode node --test --test-concurrency=1 tests/acceptance/historical-restore.test.mts || { stack logs --no-color --tail 70 app; exit 1; }
    done
    ;;
  founding|founding-visual|founding-provider-visual)
    shift
    if [ "$mode" = founding-visual ]; then export TEAMSEED_FOUNDING_REDESIGN_VISUAL=gate; fi
    if [ "$mode" = founding-provider-visual ]; then export TEAMSEED_FOUNDING_VISUAL=gate; fi
    stack up --wait --wait-timeout 150
    if [ "$#" -gt 0 ]; then "$@";
    elif [ "$mode" = founding-provider-visual ]; then node --test tests/acceptance/founding-provider.test.mts;
    else
      node --test --test-concurrency=1 tests/acceptance/founding-welcome.test.mts tests/acceptance/founding-provider.test.mts
      node --test tests/acceptance/founding-redesign.test.mts
    fi
    ;;
  integration)
    stack up --wait --wait-timeout 150
    package_integration
    ;;
  hosted)
    stack up --wait --wait-timeout 150 postgres identity
    stack exec -T identity bash -euc '
      cli=/opt/keycloak/bin/kcadm.sh
      "$cli" config credentials --server http://127.0.0.1:8080 --realm master --user local-admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD"
      "$cli" create users -r teamseed -s username=hosted-audit -s email=hosted-audit@example.test -s emailVerified=true -s enabled=true -s firstName=Hosted -s lastName=Audit
      "$cli" set-password -r teamseed --username hosted-audit --new-password hosted-audit-only-password
      "$cli" create clients -r teamseed -s clientId=hosted-audit-admin -s enabled=true -s publicClient=false -s serviceAccountsEnabled=true -s standardFlowEnabled=false -s secret=hosted-audit-only-secret
      "$cli" add-roles -r teamseed --uusername service-account-hosted-audit-admin --cclientid realm-management --rolename manage-realm --rolename manage-users
    '
    stack up --wait --wait-timeout 150
    node --test tests/acceptance/hosted-launch.mts
    ;;
  *)
    stack up --wait --wait-timeout 150
    if [ "$#" -gt 0 ]; then
      "$@"
    elif [ "$audit_fixture" = fractalsynapse ]; then
      npm run test:acceptance:http
      npm run test:acceptance:browser -- --workers=1
      package_integration
    elif [ "$audit_fixture" = riverbend ]; then
      node --test tests/acceptance/neutral-installation.test.ts
    else
      node --test --test-concurrency=1 tests/acceptance/founding-welcome.test.mts tests/acceptance/founding-provider.test.mts
    fi
    ;;
esac
