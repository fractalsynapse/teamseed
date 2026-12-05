#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

# Share the lock across checkouts for this user. Keep its file in place so
# concurrent processes always lock the same inode.
uid=$(id -u)
runtime_dir=/run/user/$uid
[ -d "$runtime_dir" ] || runtime_dir=/tmp/teamseed-audit-$uid
(umask 077; mkdir -p "$runtime_dir")
if ! command -v flock >/dev/null; then
  printf '%s\n' 'Teamseed audits require flock from util-linux.' >&2
  exit 1
fi
exec 9>"$runtime_dir/teamseed-audit.lock"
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
mode=${1:-}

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
if [ "$mode" = export-recovery ]; then
  check_project_available "$TEAMSEED_AUDIT_PROJECT-restored"
fi
COMPOSE_FILE="$PWD/compose.yaml"
COMPOSE_PROJECT_NAME=$TEAMSEED_AUDIT_PROJECT
TEAMSEED_PORT=${TEAMSEED_AUDIT_PORT:-14324}
TEAMSEED_IDENTITY_PORT=${TEAMSEED_AUDIT_IDENTITY_PORT:-18087}
TEAMSEED_MAIL_PORT=${TEAMSEED_AUDIT_MAIL_PORT:-18088}
TEAMSEED_ACCEPTANCE_PROJECT=$TEAMSEED_AUDIT_PROJECT
TEAMSEED_ACCEPTANCE_ORIGIN=http://127.0.0.1:$TEAMSEED_PORT
TEAMSEED_ACCEPTANCE_ISSUER=http://127.0.0.1:$TEAMSEED_IDENTITY_PORT/realms/teamseed
TEAMSEED_ACCEPTANCE_MAIL=http://127.0.0.1:$TEAMSEED_MAIL_PORT
export TEAMSEED_AUDIT_PROJECT TEAMSEED_PORT TEAMSEED_IDENTITY_PORT TEAMSEED_MAIL_PORT
export TEAMSEED_ACCEPTANCE_PROJECT TEAMSEED_ACCEPTANCE_ORIGIN TEAMSEED_ACCEPTANCE_ISSUER TEAMSEED_ACCEPTANCE_MAIL
export COMPOSE_FILE COMPOSE_PROJECT_NAME

stack() { docker compose -p "$TEAMSEED_AUDIT_PROJECT" "$@"; }

cleanup() {
  result=$?
  trap - EXIT
  if [ "$mode" = export-recovery ]; then
    docker compose -p "$TEAMSEED_AUDIT_PROJECT-restored" down --volumes --remove-orphans || result=1
  fi
  stack down --volumes --remove-orphans || result=1
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

stack build app
case "$mode" in
  lifecycle)
    sh tests/acceptance/compose-lifecycle.sh
    ;;
  export-recovery)
    sh tests/acceptance/export-recovery.sh
    ;;
  *)
    stack up --wait --wait-timeout 150
    if [ "$#" -gt 0 ]; then
      "$@"
    else
      npm run test:acceptance:http
      npm run test:acceptance:browser -- --workers=1
      stack run --rm -e TEAMSEED_ISOLATED_ACCEPTANCE=1 app npm run test:integration
    fi
    ;;
esac
