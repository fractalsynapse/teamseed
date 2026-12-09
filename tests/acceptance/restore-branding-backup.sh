#!/bin/sh
set -eu

case "${TEAMSEED_AUDIT_PROJECT:-}" in
  teamseed-audit-[0-9]*) ;;
  *) printf '%s\n' 'Restoration is only supported in a disposable audit project.' >&2; exit 1 ;;
esac
: "${TEAMSEED_AUDIT_RESTORE_DIR:?Select a local backup directory}"
backup=$TEAMSEED_AUDIT_RESTORE_DIR
for database in teamseed keycloak website; do test -s "$backup/$database.dump"; done
test -d "$backup/exports"

docker compose -p "$TEAMSEED_AUDIT_PROJECT" up --wait --wait-timeout 120 postgres website-db
for database in teamseed keycloak; do
  docker compose -p "$TEAMSEED_AUDIT_PROJECT" exec -T postgres pg_restore --exit-on-error --clean --if-exists     -U postgres -d "$database" < "$backup/$database.dump"
done
docker compose -p "$TEAMSEED_AUDIT_PROJECT" exec -T website-db pg_restore --exit-on-error --clean --if-exists   -U website -d website < "$backup/website.dump"
tar -C "$backup/exports" -cf - . | docker compose -p "$TEAMSEED_AUDIT_PROJECT" run --no-deps --rm -T --user 0   --entrypoint sh app -ec 'tar -xf - -C /var/lib/teamseed/exports && chown -R node:node /var/lib/teamseed/exports'
printf '%s\n' 'Restored the retained data in the disposable audit project.'
