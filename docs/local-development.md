# Run Teamseed locally

The repository starts one Teamseed application, Keycloak, PostgreSQL 18, and a Mailpit inbox through the root `compose.yaml`. The Teamseed and Keycloak databases have separate owners. The database stays on the Compose network, while the browser-facing ports bind to loopback. [Local delivery plan](plan.md#local-delivery-and-architecture)

## Start and inspect the stack

From the repository root, run the following commands. The local defaults work without an `.env` file. Copy `.env.example` to `.env` to set a different free port or local credentials before first startup.

```sh
docker compose config --quiet
docker compose up --build --wait
docker compose ps --all
```

The default Teamseed origin is `http://127.0.0.1:4321`. Its readiness endpoint is `/readyz`, the HTTP API runs under `/api/v1`, and the MCP endpoint is `/mcp`. The canonical provider issuer is `http://127.0.0.1:18081/realms/teamseed`. The app checks discovery over the Compose network and verifies that it advertises the canonical browser issuer.

The `migrate` service should exit with status zero. To inspect startup or a failed migration, run `docker compose logs migrate app identity postgres`. Stop with `docker compose down` to retain the database and export volumes. Repeat startup to reopen the same realm and local records. Set credentials and addresses when creating the local project, since an installed PostgreSQL database and Keycloak realm retain their current settings.

The foundation uses sandbox credentials and an example realm. `employee-author` is the browser fixture from `config/keycloak/teamseed-realm.json`. Open the [exact supplier onboarding edition](http://127.0.0.1:4321/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3) to sign in and return to the book. The local API and MCP fixture clients can verify the exact saved record with their separate provider audiences. [Fixture manifest](../fixtures/supplier-onboarding.json) · [Progress checklist](checklist.md)

The Platfolio sign-in choice uses a second, representative Keycloak realm with supplier and customer fixtures. Check Keycloak recovery and verification messages in the [local Mailpit inbox](http://127.0.0.1:18084). Start a new Compose project to exercise changed realm fixtures with a fresh database. Existing Keycloak databases keep the settings from their first import. [Keycloak import behavior](https://www.keycloak.org/server/importExport)

## Verify the foundation

Run Node 24 for the test tools. Keep the development Compose project stopped if it uses the same loopback ports as this acceptance project.

```sh
npm ci
npx playwright install chromium
npm test
docker compose -p teamseed-acceptance up --build --wait
npm run test:acceptance:http
npm run test:acceptance:browser
docker compose -p teamseed-acceptance run --rm -e TEAMSEED_ISOLATED_ACCEPTANCE=1 app npm run test:integration
sh tests/acceptance/compose-lifecycle.sh
sh tests/acceptance/export-recovery.sh
```

The browser suite runs desktop and mobile Chromium profiles against the assembled stack. The HTTP suite contacts the real Hono, Keycloak, and MCP listeners. The integration tests run inside Compose against its PostgreSQL database. The lifecycle test retains the acceptance volume, then creates and removes a separate disposable project to verify a migration failure rolls back and prevents startup. Its fault scenario uses loopback ports `14321` and `18082`. The export recovery test uses its own disposable project on ports `14323` and `18083`, seeds a pack over 2 MiB, and checks saved bytes across HTTP, MCP, a restart, and artifact restoration. If acceptance uses non-default addresses, set `TEAMSEED_ACCEPTANCE_ORIGIN`, `TEAMSEED_ACCEPTANCE_ISSUER`, and `TEAMSEED_ACCEPTANCE_MAIL` to match the stack. [Implementation evidence](checklist.md#evidence-and-handoffs)

## Verify scoped administration

Use a fresh acceptance project for the full browser suite so the invitation starts with an applicant awaiting admission. Then run the two isolated authority and identity mutation checks sequentially. They temporarily change the supplier’s team access and Platfolio sign-in availability for that test project.

```sh
TEAMSEED_ADMIN_MUTATIONS=1 npx playwright test membership.spec.ts --grep 'authority grant' --project desktop
TEAMSEED_IDENTITY_MUTATIONS=1 npx playwright test identity-connection.spec.ts --project desktop
```

The sandbox clients exercise the implementation fixtures. The separate sponsored API and MCP clients use distinct resource audiences and require an active Teamseed grant from an authorized sponsor. Grant records contain scope, targets, and expiry. The brief contains the endpoint and grant reference. Keycloak issues the independent access token. [Authority contract](../packages/access/specs/authority.yaml) · [Agent grants contract](../packages/access/specs/agent-grants.yaml)

## Verify membership activity and recovery

Use a fresh acceptance project and run the browser suite with `--workers=1` when multiple profile tests first sign in with the same brokered fixture. This avoids racing Keycloak’s initial account creation. The fixtures include a current customer snapshot, a delayed supplier attempt with older verified totals, and an employee holding from the simulated employee system. Sample levels describe these local fixtures. An authorized production activity feed and binding level mapping are separate integration inputs. [Membership package contract](../packages/access/specs/membership.yaml) · [Platfolio source evidence](membership-projection-contract-draft.md#platfolio-source-evidence)

The bundled Platfolio broker forwards the authentication maximum age for recovery. For a retained Keycloak realm imported before this setting was added, enable **Pass max_age** on the broker or use a fresh acceptance project. The recovery test verifies that the browser requests fresh upstream authentication and that each account separately proves control. [Keycloak broker handling](https://github.com/keycloak/keycloak/blob/26.7.2/services/src/main/java/org/keycloak/broker/oidc/OIDCIdentityProvider.java) · [OpenID Connect authentication request](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)

## Verify public inquiries

Use **Get involved** to send a contact message. The investor page opens from **Membership** and offers the approved PDF before the form. The visitor gets a receipt as soon as the inquiry and delivery record commit. The app retries delivery to the bundled Mailpit inbox. Investor follow-up and membership admission remain separate. [Inquiry package contract](../packages/inquiries/specs/intake.yaml) · [Approved investor copy](mockups/cooperative/membership/investors/copy.md)

Run the delivery recovery check only against its dedicated acceptance project. Use that project's port configuration if it differs from the defaults. The check stops Mailpit, submits a message, observes its queued delivery, then starts Mailpit and checks the investor inbox for the same receipt reference. [Mailpit send API](https://mailpit.axllent.org/docs/api-v1/) · [Restarting Compose services](https://docs.docker.com/reference/cli/docker/compose/start/)

```sh
TEAMSEED_INQUIRY_RECOVERY_PROJECT=teamseed-acceptance node --test --test-name-pattern 'during local mail' tests/acceptance/inquiries.test.ts
```

## Verify notice delivery after restart

Set `TEAMSEED_NOTICE_DELIVERY=0` when recreating the app to pause in-app notice delivery. Reports and their Audit entries are still saved. Recreate the app with `TEAMSEED_NOTICE_DELIVERY=1` to publish queued notices. A participant’s topic preferences and per-notice read times persist separately. [Notice contract](../packages/workspace/specs/notices.yaml)

On an isolated acceptance project with matching local port variables, run the same browser case before and after enabling delivery. Use a distinct report title for each run.

```sh
export TEAMSEED_ACCEPTANCE_NOTICE_TITLE="Queued report $(date +%s)"
TEAMSEED_NOTICE_DELIVERY=0 docker compose -p teamseed-acceptance up --no-deps --wait app
TEAMSEED_ACCEPTANCE_NOTICE_MODE=disabled npx playwright test notices.spec.ts --project desktop --grep 'queued report'
TEAMSEED_NOTICE_DELIVERY=1 docker compose -p teamseed-acceptance up --no-deps --wait app
TEAMSEED_ACCEPTANCE_NOTICE_MODE=enabled npx playwright test notices.spec.ts --project desktop --grep 'queued report'
```

## Back up and restore a local installation

Keep a backup of both PostgreSQL databases and the export volume. The application stores saved knowledge pack metadata and access scope in PostgreSQL and the exact Markdown in the export volume. Copy the original local configuration separately so the isolated restore uses the recorded issuer, loopback ports, and database credentials. Back up only stacks you control and restrict access to the resulting archives. [PostgreSQL backup format](https://www.postgresql.org/docs/18/app-pgdump.html) · [Docker volumes](https://docs.docker.com/engine/storage/volumes/#back-up-restore-or-migrate-data-volumes)

Pause the writers before taking the three copies. Run these commands from the source checkout with the configuration used for that project.

```sh
umask 077
mkdir -p .teamseed/backups
backup=$(mktemp -d "$PWD/.teamseed/backups/installation.XXXXXX")
docker compose stop app identity
docker compose exec -T postgres pg_dump -U postgres -Fc teamseed > "$backup/teamseed.dump"
docker compose exec -T postgres pg_dump -U postgres -Fc keycloak > "$backup/keycloak.dump"
docker compose run --rm --no-deps -T --entrypoint tar app -C /var/lib/teamseed/exports -cf - . > "$backup/exports.tar"
printf 'Backup directory: %s\n' "$backup"
```

Restore into a new project with empty volumes. Keep the source project stopped while testing on the same loopback ports. Use the same Teamseed build and locally installed role settings for the initial restore, then apply a later build and its migrations as a separate step.

```sh
docker compose stop
docker compose -p teamseed-restored up --wait postgres
docker compose -p teamseed-restored exec -T postgres pg_restore --exit-on-error -U postgres -d teamseed < "$backup/teamseed.dump"
docker compose -p teamseed-restored exec -T postgres pg_restore --exit-on-error -U postgres -d keycloak < "$backup/keycloak.dump"
docker compose -p teamseed-restored run --rm --no-deps -T --entrypoint tar app -C /var/lib/teamseed/exports -xf - < "$backup/exports.tar"
docker compose -p teamseed-restored up --wait
```

Open `/readyz`, sign in, then reopen a saved knowledge pack and compare its SHA-256 with the original receipt. Check an exact publication and observation link using the restored role and compare the pack and observation against their MCP resources. Stop the isolated restore with `docker compose -p teamseed-restored down` before starting the original. The dedicated `sh tests/acceptance/export-recovery.sh` exercise covers restoration and authorization on the assembled local stack. [PostgreSQL restore](https://www.postgresql.org/docs/18/app-pgrestore.html)
