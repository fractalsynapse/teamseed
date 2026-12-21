#!/bin/sh
set -eu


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

audit_begin teamseed "$PWD/.teamseed" audit-fixtures
TEAMSEED_AUDIT_PROJECT=$audit_project
if { [ "$mode" = founding-visual ] || { [ "$mode" = founding ] && [ "$#" = 1 ]; }; } &&
  { [ -z "${TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE:-}" ] || [ ! -r "$TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE" ]; }; then
  printf '%s\n' 'Set TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE to the readable, exact private Draft 2 file.' >&2
  exit 1
fi
if [ "$mode" = export-recovery ]; then
  audit_require_unused "$audit_project-restored"
  audit_extra_project=$audit_project-restored
fi
fixture_dir=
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

package_integration() {
  stack run --rm -e TEAMSEED_ISOLATED_ACCEPTANCE=1 \
    -e TEAMSEED_DEMO_FIXTURE_FILE=/fixtures/supplier-onboarding.json \
    -v "$PWD/packages:/app/packages:ro" \
    -v "$PWD/tests/fixtures:/app/tests/fixtures:ro" app npm run test:integration
}

if [ "$mode" = hosted ]; then
  fixture_dir=$audit_temp
  TEAMSEED_HOSTED_PROXY_PORT=${TEAMSEED_HOSTED_PROXY_PORT:-24431}
  TEAMSEED_HOSTED_ORIGIN=https://teamseed.example.test:$TEAMSEED_HOSTED_PROXY_PORT
  TEAMSEED_HOSTED_IDENTITY=https://identity.example.test:$TEAMSEED_HOSTED_PROXY_PORT
  TEAMSEED_HOSTED_CERTIFICATE_DIR=$fixture_dir
  export TEAMSEED_HOSTED_PROXY_PORT TEAMSEED_HOSTED_ORIGIN TEAMSEED_HOSTED_IDENTITY TEAMSEED_HOSTED_CERTIFICATE_DIR
  audit_certificate "$fixture_dir" teamseed.example.test DNS:teamseed.example.test,DNS:identity.example.test
  cat > "$fixture_dir/hosted.json" <<EOF
{"services":{
  "identity":{"environment":{"KC_HOSTNAME":"$TEAMSEED_HOSTED_IDENTITY","TEAMSEED_ORIGIN":"$TEAMSEED_HOSTED_ORIGIN"}},
  "app":{"environment":{"TEAMSEED_DEPLOY_PROFILE":"hosted","TEAMSEED_ORIGIN":"$TEAMSEED_HOSTED_ORIGIN","TEAMSEED_OIDC_ISSUER":"$TEAMSEED_HOSTED_IDENTITY/realms/teamseed","TEAMSEED_NOTICE_DELIVERY":"0","TEAMSEED_KEYCLOAK_ADMIN_CLIENT_ID":"hosted-audit-admin","TEAMSEED_KEYCLOAK_ADMIN_CLIENT_SECRET":"hosted-audit-only-secret"}}
}}
EOF
  COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/hosted.json"
fi

if [ "$audit_fixture" != empty ] || [ "$mode" = founding ] || [ "${mode#historical-xml}" != "$mode" ]; then
  fixture_dir=$audit_temp
  chmod 755 "$fixture_dir"
  printf '{}\n' > "$fixture_dir/profile-names.json"
  touch "$fixture_dir/reference-time.txt"
  chmod 644 "$fixture_dir/profile-names.json" "$fixture_dir/reference-time.txt"
  if [ "$audit_fixture" = fractalsynapse ]; then
    node tests/audit/compose.ts names "$TEAMSEED_AUDIT_FIXTURES/data/demo-accounts.json" > "$fixture_dir/participant-names.json"
  else
    printf '{}\n' > "$fixture_dir/participant-names.json"
  fi
  node tests/audit/compose.ts fixtures "$fixture_dir" > "$fixture_dir/compose.json"
  COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/compose.json"
  if [ "$audit_fixture" = fractalsynapse ]; then
    node tests/audit/compose.ts website-fixture "$PWD/tests/fixtures/cooperative-audit.sql" > "$fixture_dir/fixture-database.json"
    COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/fixture-database.json"
  fi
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
  node tests/audit/compose.ts website "$COMPOSE_FILE" "$website_root/compose.yaml" > "$fixture_dir/website-compose.json"
  COMPOSE_FILE="$fixture_dir/website-compose.json"
fi

if [ -n "${TEAMSEED_AUDIT_IMAGE:-}" ]; then
  TEAMSEED_IMAGE=$TEAMSEED_AUDIT_IMAGE
  export TEAMSEED_IMAGE
fi
audit_build "${TEAMSEED_AUDIT_IMAGE:-}"
if [ "$audit_fixture" != empty ] || [ -n "${TEAMSEED_AUDIT_PROFILE_DIR:-}" ]; then
  candidate=${TEAMSEED_IMAGE:-teamseed-local:development}
  if docker run --rm --entrypoint cat "$candidate" profiles/cooperative/cordis.yml | grep -q 'teamseed-identity-policy'; then
    audit_image=teamseed-local:cooperative-audit
    docker build --build-context fixtures="$PWD/tests/fixtures" --build-arg CANDIDATE="$candidate" \
      -f tests/fixtures/audit.Dockerfile -t "$audit_image" .
    TEAMSEED_IMAGE=$audit_image
    export TEAMSEED_IMAGE
    if [ "$audit_fixture" = riverbend ]; then
      node tests/audit/compose.ts prepared > "$fixture_dir/prepared.json"
      COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/prepared.json"
    fi
  elif [ "$audit_fixture" = riverbend ]; then
    node tests/audit/compose.ts prepared > "$fixture_dir/prepared.json"
    COMPOSE_FILE="$COMPOSE_FILE:$fixture_dir/prepared.json"
  fi
fi
case "$mode" in
  visual)
    shift
    audit_up
    node tests/visual/run.mts "$@"
    ;;
  route-parity)
    shift
    printf '%s\n' '2026-12-13T15:30:00Z' > "$fixture_dir/reference-time.txt"
    audit_up
    "$@"
    ;;
  lifecycle)
    sh tests/acceptance/compose-lifecycle.sh
    ;;
  treeseed-split-adoption)
    audit_up
    node --test tests/acceptance/treeseed-split-adoption.test.mts
    ;;
  export-recovery)
    sh tests/acceptance/export-recovery.sh
    ;;
  phase-4-website)
    shift
    stack build website
    audit_up
    if [ "$#" -gt 0 ]; then
      "$@"
    else
      node --test --test-concurrency=1 tests/acceptance/website-split.test.mts tests/acceptance/branding-settings.test.mts tests/acceptance/branding-sign-in.visual.test.mts
      node --test --test-name-pattern='public XML streams identical bytes through the website' tests/acceptance/knowledge-xml.test.ts
      (
        cd "$website_root"
        node tests/visual/website-recovery.mts
      )
    fi
    ;;
  neutral|neutral-visual)
    shift
    audit_up
    if [ "$#" -gt 0 ]; then "$@"; else node --test tests/acceptance/neutral-installation.test.ts; fi
    ;;
  founding-credential)
    audit_up postgres identity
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
      TEAMSEED_HISTORICAL_AUDIT_DIR=$audit_temp
    else
      test -d "${TEAMSEED_HISTORICAL_AUDIT_DIR:?Select a directory to keep the Historical knowledge rehearsal files.}"
    fi
    export TEAMSEED_HISTORICAL_AUDIT_DIR
    audit_up
    if [ "$mode" != historical-xml-restore ]; then
      node --test --test-concurrency=1 tests/acceptance/founding-knowledge-xml.test.mts || { stack logs --no-color --tail 70 app; exit 1; }
    fi
    if [ "$mode" = historical-xml-source ]; then exit 0; fi
    for restore_mode in recovery test_copy; do
      if [ "$mode" = historical-xml ] || [ "$restore_mode" = test_copy ]; then
        audit_reset
      fi
      TEAMSEED_HISTORICAL_RESTORE_MODE=$restore_mode node --test --test-concurrency=1 tests/acceptance/historical-restore.test.mts || { stack logs --no-color --tail 70 app; exit 1; }
    done
    ;;
  founding|founding-visual|founding-provider-visual)
    shift
    if [ "$mode" = founding-visual ]; then export TEAMSEED_FOUNDING_REDESIGN_VISUAL=gate; fi
    if [ "$mode" = founding-provider-visual ]; then export TEAMSEED_FOUNDING_VISUAL=gate; fi
    audit_up
    if [ "$#" -gt 0 ]; then "$@";
    elif [ "$mode" = founding-provider-visual ]; then node --test tests/acceptance/founding-provider.test.mts;
    else
      node --test --test-concurrency=1 tests/acceptance/founding-welcome.test.mts tests/acceptance/founding-provider.test.mts
      node --test tests/acceptance/founding-redesign.test.mts
    fi
    ;;
  integration)
    audit_up
    package_integration
    ;;
  hosted)
    audit_up postgres identity
    stack exec -T identity bash -euc '
      cli=/opt/keycloak/bin/kcadm.sh
      "$cli" config credentials --server http://127.0.0.1:8080 --realm master --user local-admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD"
      "$cli" create users -r teamseed -s username=hosted-audit -s email=hosted-audit@example.test -s emailVerified=true -s enabled=true -s firstName=Hosted -s lastName=Audit
      "$cli" set-password -r teamseed --username hosted-audit --new-password hosted-audit-only-password
      "$cli" create clients -r teamseed -s clientId=hosted-audit-admin -s enabled=true -s publicClient=false -s serviceAccountsEnabled=true -s standardFlowEnabled=false -s secret=hosted-audit-only-secret
      "$cli" add-roles -r teamseed --uusername service-account-hosted-audit-admin --cclientid realm-management --rolename manage-realm --rolename manage-users
    '
    audit_up
    node --test tests/acceptance/hosted-launch.mts
    ;;
  *)
    audit_up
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
