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

Every service has a hard memory limit and a matching memory-plus-swap limit. The caps are 2 GiB for Keycloak, 768 MiB for the app, 512 MiB for PostgreSQL, 384 MiB for migrations, and 128 MiB for Mailpit. Keycloak uses at most half its limit for the JVM heap to leave room for native memory and startup. [Compose settings](../compose.yaml) · [Docker memory and swap limits](https://docs.docker.com/reference/compose-file/services/#memswap_limit) · [Keycloak JVM memory settings](https://www.keycloak.org/server/containers#_specifying_different_memory_settings)

The default stack creates an empty cooperative with its own workspace ID, a built-in public reader, and a bundled Keycloak realm. Set `TEAMSEED_ORGANIZATION_NAME` before the first startup. The saved organization name and reader mode are editable in **Administration → Organization settings** after an operator has been provisioned. Guided founder provisioning belongs to the setup slice. Set `TEAMSEED_PUBLIC_READER_ORIGIN` to offer a separate public reader address in settings.

Start the Fractal Synapse demo in a separate Compose project with fresh volumes and free loopback ports. The fixture includes a bundled employee account, known public editions, and sandbox API and MCP clients.

```sh
TEAMSEED_FIXTURE_PROFILE=fractal_synapse docker compose -p teamseed-fractal-demo \
  -f compose.yaml -f compose.fractal-synapse.yaml up --build --wait
````

An upgrade of an existing Fractal Synapse installation keeps its volumes and workspace ID. Set `TEAMSEED_FRACTAL_SYNAPSE_COMPATIBILITY=1` to continue serving its corporate routes. Keep the original provider issuer and the restored Keycloak database for the existing identity links. Reserve `TEAMSEED_FIXTURE_PROFILE=fractal_synapse` for disposable demos and audits. [Phase 1 migration](split-profile-migration.md) · [Fixture manifest](../fixtures/supplier-onboarding.json)

The Platfolio sign-in choice uses a second, representative Keycloak realm with supplier and customer fixtures. Check Keycloak recovery and verification messages in the [local Mailpit inbox](http://127.0.0.1:18084). Start a new Compose project to exercise changed realm fixtures with a fresh database. Existing Keycloak databases keep the settings from their first import. [Keycloak import behavior](https://www.keycloak.org/server/importExport)

## Run a single-stack audit

Use Node 24 and Linux `flock`, provided by util-linux. Stop any running Teamseed stack before starting an audit. The runner holds one lock across this user's Teamseed checkouts, checks for existing Teamseed Compose containers, and starts a disposable project. It removes that project's containers and volumes on exit, including on a failed test or a handled interruption. Run diagnostic commands in the foreground so the lock covers their full lifetime. [Audit runner](../scripts/audit.sh)

```sh
npm ci
npx playwright install chromium
npm test
npm run audit
npm run audit -- lifecycle
npm run audit -- export-recovery
npm run audit -- neutral
npm run audit -- phase-1-upgrade
```

The default audit uses the Fractal Synapse fixtures for live HTTP and MCP, desktop and mobile Playwright, and package integration tests. The neutral audit starts an empty Riverbend installation and provisions its operator only inside the disposable test. For a focused check, pass a foreground command such as `npm run audit -- npx playwright test progress.spec.ts --workers=1`. Audit defaults use loopback ports `14324` for Teamseed, `18087` for Keycloak, and `18088` for Mailpit. Override these with `TEAMSEED_AUDIT_PORT`, `TEAMSEED_AUDIT_IDENTITY_PORT`, and `TEAMSEED_AUDIT_MAIL_PORT`. The runner sets the acceptance URLs and Compose project for the command.

The lifecycle audit verifies volume retention through restart, then removes its working database before running the deliberately failing migration. The export recovery audit checks a pack over 2 MiB and brings down the source stack before starting the restore. Both run under the same host lock. [Implementation evidence](checklist.md#evidence-and-handoffs)

The Phase 1 upgrade audit builds the released tree at `c30e6c7`, saves an export, then starts the current build against the same disposable volumes. It compares the published records, the verified Platfolio holding, and the saved export across HTTP and MCP. [Phase 1 upgrade evidence](split-profile-migration.md#phase-1-implementation-evidence)

Run the Phase 1 visual profiles sequentially. Each command stops at the first page with an interaction or pixel difference. The scenario produces the fresh capture, diff, and per-viewport results in its disposable audit’s evidence directory. The Fractal Synapse Administration state runs in the regular gate.

```sh
env -u TEAMSEED_PUBLIC_READER_ORIGIN npm run audit -- neutral-visual node tests/visual/phase-1.mjs
TEAMSEED_PUBLIC_READER_ORIGIN=http://127.0.0.1:14325 npm run audit -- neutral-visual node tests/visual/phase-1.mjs
npm run audit -- visual administration
```

[Phase 1 states and reference sizes](split-review.md#phase-1-image-review)

## Verify mockup parity

Run `npm run audit -- visual` from the repository root. The gate walks the [design index](design-index.md#page-catalog) in order. A failed scenario, missing reference, missing capture, unapproved difference, or failed check for an approved exception makes the command exit nonzero. A focused run such as `npm run audit -- visual document-new` checks the selected page and any pages needed to prepare its fixtures.

Open the report in the fresh run directory printed by the command. Each capture records its role, fixture scenario, viewport, interaction, and linked mockup. The gate compares the full image dimensions and decoded pixels with the artwork. It saves the rendered image and highlights differences. Unvisited states stay open if the run stops early.

Each page report links to its acceptance command logs and records their exit statuses. Use those logs to verify behavior without a capture, including live MCP checks for approved external-client references.

Visual scenarios can set fictional display names and restrict a sandbox account's default teams in a temporary fixture. The existing identities and access checks still apply. A scenario that needs additional team authority grants it through the live API. The runner removes the fixture directory when it tears down the stack.

Each page starts from the seeded database or from the saved state of its declared prerequisite. Cases on the same page can share records as they move through a workflow. A different page inherits those records only through its declared prerequisite. This keeps temporary grants, draft records, and consumed edition numbers out of unrelated cases while using one Compose stack. The Playwright logs and captures stay in the run report. [Fixture plan](../tests/visual/plan.mjs) · [Snapshot options](https://www.postgresql.org/docs/18/app-pgdump.html) · [Restore transaction](https://www.postgresql.org/docs/18/app-psql.html)

Date-sensitive scenarios can use the reference instant mounted by the visual runner or store the approved dates in disposable fixture records. This lets the browser verify the dates supplied by the running application. Each scenario restores the previous clock setting before the runner moves to the next page.

The public editorial cases use full Chromium and follow the source mockups’ wide-to-compact render sequence. Cases whose artwork was rendered after another page first visit the public homepage in the same browser context so shared images rasterize consistently. The homepage gate checks the complete desktop and mobile images, including the approved Goals panel, and also checks the panel by itself. [Public page references](design-index.md#public-site-and-sign-in)

Proposal detail, Proposal review, and Document revision captures disable Chromium partial raster. The capture report records that setting with the browser version. [Chromium renderer switches](https://chromium.googlesource.com/chromium/src.git/+/refs/heads/main/third_party/blink/common/switches.cc)

Refresh artwork only after the maintainer approves the exact design change. The public export preview verifies the manifest and streamed file against the fixture cutoff. The external MCP client exceptions are tied to the exact reference images and still require their live protocol checks. A rendering exception requires the approved reference, an exact decoded capture, its recorded browser scenario, and passing interactions. The report retains the capture, diff, and approval for review. [Approved exceptions](../tests/visual/exceptions.json)

## Verify scoped administration

Run the authority and identity mutation checks sequentially in one disposable project. They temporarily change the supplier’s team access and Platfolio sign-in availability.

```sh
npm run audit -- sh -ec '
  TEAMSEED_ADMIN_MUTATIONS=1 npx playwright test membership.spec.ts --grep "authority grant" --project desktop
  TEAMSEED_IDENTITY_MUTATIONS=1 npx playwright test identity-connection.spec.ts --project desktop
'
```

The sandbox clients exercise the implementation fixtures. The separate sponsored API and MCP clients use distinct resource audiences and require an active Teamseed grant from an authorized sponsor. Grant records contain scope, targets, and expiry. The brief contains the endpoint and grant reference. Keycloak issues the independent access token. [Authority contract](../packages/access/specs/authority.yaml) · [Agent grants contract](../packages/access/specs/agent-grants.yaml)

## Verify membership activity and recovery

Use a fresh acceptance project and run the browser suite with `--workers=1` when multiple profile tests first sign in with the same brokered fixture. This avoids racing Keycloak’s initial account creation. The fixtures include a current customer snapshot, a delayed supplier attempt with older verified totals, and an employee holding from the simulated employee system. Sample levels describe these local fixtures. An authorized production activity feed and binding level mapping are separate integration inputs. [Membership package contract](../packages/access/specs/membership.yaml) · [Platfolio source evidence](membership-projection-contract-draft.md#platfolio-source-evidence)

The bundled Platfolio broker forwards the authentication maximum age for recovery. For a retained Keycloak realm imported before this setting was added, enable **Pass max_age** on the broker or use a fresh acceptance project. The recovery test verifies that the browser requests fresh upstream authentication and that each account separately proves control. [Keycloak broker handling](https://github.com/keycloak/keycloak/blob/26.7.2/services/src/main/java/org/keycloak/broker/oidc/OIDCIdentityProvider.java) · [OpenID Connect authentication request](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)

## Verify public inquiries

Use **Get involved** to send a contact message. The investor page opens from **Membership** and offers the approved PDF before the form. The visitor gets a receipt as soon as the inquiry and delivery record commit. The app retries delivery to the bundled Mailpit inbox. Investor follow-up and membership admission remain separate. [Inquiry package contract](../packages/inquiries/specs/intake.yaml) · [Approved investor copy](mockups/cooperative/membership/investors/copy.md)

The delivery recovery check stops Mailpit in the audit project, submits a message, observes its queued delivery, then starts Mailpit and checks the investor inbox for the same receipt reference. [Mailpit send API](https://mailpit.axllent.org/docs/api-v1/) · [Restarting Compose services](https://docs.docker.com/reference/cli/docker/compose/start/)

```sh
npm run audit -- sh -ec '
  TEAMSEED_INQUIRY_RECOVERY_PROJECT="$TEAMSEED_ACCEPTANCE_PROJECT" \
    node --test --test-name-pattern "during local mail" tests/acceptance/inquiries.test.ts
'
```

## Verify notice delivery after restart

Set `TEAMSEED_NOTICE_DELIVERY=0` when recreating the app to pause in-app notice delivery. Reports and their Audit entries are still saved. Recreate the app with `TEAMSEED_NOTICE_DELIVERY=1` to publish queued notices. A participant’s topic preferences and per-notice read times persist separately. [Notice contract](../packages/workspace/specs/notices.yaml)

Run the same browser case before and after enabling delivery within one audit.

```sh
TEAMSEED_NOTICE_DELIVERY=0 npm run audit -- sh -ec '
  export TEAMSEED_ACCEPTANCE_NOTICE_TITLE="Queued report $(date +%s)"
  TEAMSEED_ACCEPTANCE_NOTICE_MODE=disabled npx playwright test notices.spec.ts --project desktop --grep "queued report"
  TEAMSEED_NOTICE_DELIVERY=1 docker compose up --no-deps --wait app
  TEAMSEED_ACCEPTANCE_NOTICE_MODE=enabled npx playwright test notices.spec.ts --project desktop --grep "queued report"
'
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

Open `/readyz`, sign in, then reopen a saved knowledge pack and compare its SHA-256 with the original receipt. Check an exact publication and observation link using the restored role and compare the pack and observation against their MCP resources. Stop the isolated restore with `docker compose -p teamseed-restored down` before starting the original. Run `npm run audit -- export-recovery` to exercise restoration and authorization on a disposable stack. [PostgreSQL restore](https://www.postgresql.org/docs/18/app-pgrestore.html)

## Verify the Phase 2 chamber and admission slice

Use the existing single-stack runner. The focused functional run exercises the Fractal Synapse operator profile, bundled Keycloak enrollment in the disposable mailbox, and the released chamber directory after test data is closed. The visual run compares Riverbend’s registry and settings with the approved wide and compact references. Run the released-data rehearsal independently so it can restart the stack from its baseline image. [Phase 2 visual matrix](split-phase-2-review.md#visual-references)

```sh
npm run audit -- sh -c 'node --test --test-concurrency=1 tests/acceptance/chambers.test.ts tests/acceptance/managed-admissions.test.ts && npm run test:acceptance:browser -- --workers=1 chambers.spec.ts'
npm run audit -- neutral-visual node tests/visual/scenarios/chamber-administration.mjs
npm run audit -- phase-1-upgrade
```
