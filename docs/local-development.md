# Run Teamseed locally

The repository starts one Teamseed application, Keycloak, PostgreSQL 18, and a Mailpit inbox through the root `compose.yaml`. The Teamseed and Keycloak databases have separate owners. The database stays on the Compose network, while the browser-facing ports bind to loopback. [Local delivery plan](plan.md#local-delivery-and-architecture)

## Start and inspect the stack

From the repository root, run the following commands. The local defaults work without an `.env` file. Copy `.env.example` to `.env` to set a different free port or local credentials before first startup.

```sh
docker compose config --quiet
docker compose up --build --wait
docker compose ps --all
```

The Keycloak image builds the login theme from its TypeScript sources and packages the generated browser scripts. Rebuild with the same Compose command when the theme changes. [Keycloak image](../config/keycloak/Dockerfile)

The default Teamseed origin is `http://127.0.0.1:4321`. Its readiness endpoint is `/readyz`, the HTTP API runs under `/api/v1`, and the MCP endpoint is `/mcp`. The canonical provider issuer is `http://127.0.0.1:18081/realms/teamseed`. The app checks discovery over the Compose network and verifies that it advertises the canonical browser issuer.

The `migrate` service should exit with status zero. To inspect startup or a failed migration, run `docker compose logs migrate app identity postgres`. Stop with `docker compose down` to retain the database, export, and Mailpit volumes. Repeat startup to reopen the same realm, local records, and test inbox. Set credentials and addresses when creating the local project, since an installed PostgreSQL database and Keycloak realm retain their current settings.

Every service has a hard memory limit and a matching memory-plus-swap limit. The caps are 2 GiB for Keycloak, 768 MiB for the app, 512 MiB for PostgreSQL, 384 MiB for migrations, and 128 MiB for Mailpit. Keycloak uses at most half its limit for the JVM heap to leave room for native memory and startup. [Compose settings](../compose.yaml) · [Docker memory and swap limits](https://docs.docker.com/reference/compose-file/services/#memswap_limit) · [Keycloak JVM memory settings](https://www.keycloak.org/server/containers#_specifying_different_memory_settings)

The default stack reserves a workspace and starts its bundled Keycloak realm. On a fresh installation, the home and workspace URLs open `/setup`. The library, chamber registry, and membership directory start empty. Founding setup records the purpose and objectives, sectioned bylaws, chamber citations, and structured voting configuration supplied by the founder. Set `TEAMSEED_ORGANIZATION_NAME` before starting if you want a cooperative name on the initial sign-in screen.

1. In the local Keycloak administration console, create the founder’s account in the `teamseed` realm with a working email address and an initial password. The account can verify its email from setup. In the local stack, the verification message goes to Mailpit.
2. Run `docker compose exec app npm run setup:credential` from the installation checkout. Enter the credential on the verified setup screen within 30 minutes. Re-running the command replaces the previous unused credential.
3. Enter the cooperative name, chambers and admission rules, and the ratified text and source for the bylaws and voting policy. Review and confirm the exact saved draft. The receipt opens the two editions and the invitation form. To resume an interrupted draft, sign in with the same verified account.

The founding administrator can invite members and prepare regular binding ballots. To cast a vote, the founder needs a separately admitted membership. The built-in public reader starts enabled. **Administration → Organization settings** lets an authorized operator edit the name or select a separate public reader when `TEAMSEED_PUBLIC_READER_ORIGIN` is configured. [Founding workflow](workflows.md#establish-the-cooperative-and-invite-members)

The [website repository](../../fractalsynapse-website/README.md#run-with-teamseed-locally) owns the Fractal Synapse Compose override and optional demo fixtures. Keep demo settings and volumes in a dedicated Compose project. When starting a new cooperative after a demo, use a fresh project and omit the demo workspace, demo accounts, and demo realm settings. Preserve the retained project if it contains user-authored records. [Cutover procedure](split-phase-6-review.md#local-deployment-and-portal-origin)

Organization settings manages uploaded branding. Identity administrators set the sign-in heading, provider presentation, and order. A distinct public reader and any website links are configured at deployment. The optional `TEAMSEED_OIDC_BROKERS` JSON registry maps stable keys to the provisioned `issuer`, `clientId`, `credentialRef`, and `label`, plus an optional Keycloak `alias`. Store credentials in the provider deployment. Test and verify a connection before showing it at sign-in. [Branding and sign-in](branding-split-review.md)

## Local email

Open the [Teamseed Mailpit inbox](http://127.0.0.1:18084) for Keycloak verification and password recovery messages. Both realms in the combined Fractal Synapse demo send to this inbox over `mail:1025`. Search by the address used for the request. The separate [website inbox](http://127.0.0.1:18085) captures website inquiry email.

The Teamseed inbox stores messages in its Compose project's named `mail` volume. Restarting or recreating the container preserves those messages. A separate audit project gets an empty inbox, and audit teardown removes its disposable volume. Use a fresh Compose project to exercise changes to imported realm settings. Existing Keycloak databases keep the settings from their first import. [Mailpit storage](https://mailpit.axllent.org/docs/configuration/runtime-options/) · [Keycloak import behavior](https://www.keycloak.org/server/importExport)

Bundled accounts can edit their credentials under **Account → Sign-in methods → Manage sign-in details**. Teamseed sends the verification code to the new address and a confirmation notice to the previous address after saving. In the local stack, both messages go to Mailpit via `TEAMSEED_ACCOUNT_MAIL_ORIGIN`. Bundled realm setup enables username edits. Set a private `TEAMSEED_ACCOUNT_CODE_SECRET` to keep pending codes usable through app restarts. If the setting is absent, restarting the app requires fresh codes. [Account workflow](workflows.md#manage-your-cooperative-sign-in-details) · [Environment values](../.env.example)

Governance notices currently appear in **Account → Notices**. Email delivery for those notices and actions taken through email are future workflows. Mailpit can capture their outbound test messages when those workflows are added.

## Run a single-stack audit

Use Node 24 and Linux `flock`, provided by util-linux. Stop any running Teamseed stack before starting an audit. The runner holds one lock across this user's Teamseed checkouts, checks for existing Teamseed Compose containers, and starts a disposable project. It removes that project's containers and volumes on exit, including on a failed test or a handled interruption. Run diagnostic commands in the foreground so the lock covers their full lifetime. [Audit runner](../scripts/audit.sh)

```sh
npm ci
npx playwright install chromium
npm test
npm run audit
npm run audit -- integration
npm run audit -- lifecycle
npm run audit -- export-recovery
npm run audit -- neutral
npm run audit -- founding
npm run audit -- phase-1-upgrade
npm run audit -- phase-1-rollback
npm run audit -- phase-4-website
```

The default audit uses the Fractal Synapse fixtures for live HTTP and MCP, desktop and mobile Playwright, and package integration tests. The neutral audit starts a prepared Riverbend sandbox and provisions its operator inside the disposable test. The founding audit starts an unclaimed Riverbend installation. It provisions the provider identities, exercises setup, and uses the resulting ordinary browser session. For a focused check, pass a foreground command such as `npm run audit -- npx playwright test progress.spec.ts --workers=1`. Audit defaults use loopback ports `14324` for Teamseed, `18087` for Keycloak, and `18088` for Mailpit. Override these with `TEAMSEED_AUDIT_PORT`, `TEAMSEED_AUDIT_IDENTITY_PORT`, and `TEAMSEED_AUDIT_MAIL_PORT`. The runner sets the acceptance URLs and Compose project for the command.

To check bylaw amendment voting on a fresh installation, set `TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE` to the readable Draft 2 backup and run `TEAMSEED_FOUNDING_AMENDMENTS=1 npm run audit -- founding-visual`. This runs the strict setup comparison before saving the amendment configuration. It then checks caretaker history, casting and separate approval, and the authorized MCP decision and resource on the same disposable stack.

The lifecycle audit verifies volume retention through restart, then removes its working database before running the deliberately failing migration. The export recovery audit checks a pack over 2 MiB and brings down the source stack before starting the restore. Both run under the same host lock. [Implementation evidence](checklist.md#evidence-and-handoffs)

The Phase 1 upgrade audit builds the released tree at `c30e6c7`, saves an export, then starts the current build against the same disposable volumes. It compares the published records, the verified Platfolio holding, and the saved export across HTTP and MCP. [Phase 1 upgrade evidence](split-profile-migration.md#phase-1-implementation-evidence)

The Phase 1 rollback audit adds a pre-migration snapshot of the Teamseed and Keycloak databases and export volume. After the upgrade checks, it stops the source stack and restores that snapshot with the released image in a separate disposable project. It checks the released migration ledger, both identity providers, exact editions, saved exports, and export retry. A finalized ballot also exercises its pinned candidate and voting policy, the decision, and private receipt access through the upgrade and restore. [Rollback evidence](split-review.md#released-build-rollback)

The website audit adds the sibling Fractal Synapse website and its separate inquiry database and mail inbox to the same disposable project. It checks both approved shared sign-in references and the branding settings workflow. Install Node dependencies and Chromium in both checkouts. The audit uses website port `14325` and website mail port `18089` by default. Set `TEAMSEED_WEBSITE_CHECKOUT` for a different website checkout. Set `TEAMSEED_AUDIT_RESTORE_DIR` to rehearse an upgrade from a local backup containing `teamseed.dump`, `keycloak.dump`, `website.dump`, and `exports/`. Use the same origin ports as the backup for its saved identity issuer. The runner holds the same host lock and tears down both applications. [Website implementation](../../fractalsynapse-website/docs/website-split-review.md#local-implementation)

For the branding page gate, pass `node tests/visual/branding-split.mts fractal` to the website audit with a retained Fractal Synapse backup and its origin ports. Run Riverbend separately with `npm run audit -- neutral-visual node tests/visual/branding-split.mts riverbend`. The gate checks the live interactions and exact desktop and mobile PNGs. Use `--review` to collect evidence for approval while references are pending. The report records the path, role, fixture, viewport, interaction, and PNG comparison under `.teamseed/visual/`. [Branding page matrix](design-index.md#branding-and-sign-in-verification)

Use `npm run audit -- phase-5-website-upgrade` to rehearse the released Fractal Synapse upgrade in that combined project. The runner builds Teamseed at `c30e6c7`, creates governance and knowledge-export evidence on the released app, then starts the current Teamseed build against the same data. It checks the website’s exact citations and new inquiry receipt after selecting the external reader.

Run the Phase 1 visual profiles sequentially. Each command stops at the first page with an interaction or pixel difference. The scenario produces the fresh capture, diff, and per-viewport results in its disposable audit’s evidence directory. The Fractal Synapse Administration state runs in the regular gate.

```sh
env -u TEAMSEED_PUBLIC_READER_ORIGIN npm run audit -- neutral-visual node tests/visual/phase-1.mts
TEAMSEED_PUBLIC_READER_ORIGIN=http://127.0.0.1:14325 npm run audit -- neutral-visual node tests/visual/phase-1.mts
npm run audit -- visual administration
```

[Phase 1 states and reference sizes](split-review.md#phase-1-image-review)

To check only the **Profile** tab of Organization settings, run both Riverbend
commands above with `node tests/visual/scenarios/admin-organization.mts` in place
of `node tests/visual/phase-1.mts`. The built-in-only run checks the unavailable
external reader. The configured run checks the initial reader, saving the
external reader, a stale revision, and retrying a failed save. Pair both runs
with the separate branding gates when closing Organization settings.

## Verify mockup parity

Run `npm run mockups` to open the HTML review artwork through Vite. Its browser scripts are authored in TypeScript. The strict gate uses the approved PNGs and the live application.

For the Fractal Synapse fallback references, run `tests/acceptance/website-split.test.mts` before `tests/visual/phase-6-fallback.mts` in the same website audit. The acceptance test selects the external reader used by those references.

Run `npm run audit -- visual` from the repository root. The gate walks the [design index](design-index.md#page-catalog) in order. A failed scenario, missing reference, missing capture, unapproved difference, or failed check for an approved exception makes the command exit nonzero. A focused run such as `npm run audit -- visual document-new` checks the selected page and any pages needed to prepare its fixtures.

Run the People & memberships gate on a fresh Riverbend installation. It checks the approved references in both viewports and records the holder, role, captured image, and pixel difference under `.teamseed/visual/<audit-project>/people-memberships/`. The disposable clock pins the founding and first-admission records to the dates used in the artwork.

```sh
npm run audit -- founding node --test tests/acceptance/people-memberships.test.mts
```

Use `TEAMSEED_PEOPLE_VISUAL_PAGE` to collect a focused comparison for one indexed page, such as `workspace` or `admin-membership-subject`. The focused run verifies the same workflow and captures only the selected page. Rerun without the variable for all 22 references.

Run the founding editor gate on an unclaimed installation using the exact private bylaws fixture. It checks the 28 redesigned states and keeps the backup outside the repository. Reports are written to `.teamseed/visual/<audit-project>/founding-redesign/founding-setup/`.

```sh
TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE=/absolute/path/to/bylaws-draft-2-exact.md \
  npm run audit -- founding-visual
```

The completed founding receipt uses a separate retained Fractal Synapse fixture with the recorded Draft 4 bylaws and 21 links per chamber. Restore copies of the databases at their saved origins and run the six-reference gate as the recorded founder. The script changes only the disposable copy’s password and records the collapsed receipt, Customers with all articles collapsed, and Article II expanded under `.teamseed/visual/<audit-project>/founding-receipt/`.

```sh
TEAMSEED_AUDIT_RESTORE_DIR=/absolute/path/to/receipt-fixture \
  TEAMSEED_AUDIT_PORT=4321 TEAMSEED_AUDIT_IDENTITY_PORT=18081 \
  npm run audit -- founding-upgrade node tests/visual/founding-receipt.mts
```

Run the [voting policy reader checks](voting-policy-reader-review.md#strict-single-stack-checks) for the two retained Fractal Synapse consent states, the seeded weighted policy, and the Riverbend exact edition. Each profile compares the desktop and mobile capture with its approved PNG.

Run the retained native Keycloak verification references separately with `npm run audit -- founding-provider-visual`. [Current setup scenarios](founding-setup-redesign-review.md#image-references)

Rehearse a retained founding installation with `npm run audit -- founding-upgrade`. Set `TEAMSEED_AUDIT_RESTORE_DIR` to a backup directory with `teamseed.dump` and `keycloak.dump`, and set `TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE` to the exact saved Markdown. Use the saved Teamseed and Keycloak origins by setting `TEAMSEED_AUDIT_PORT` and `TEAMSEED_AUDIT_IDENTITY_PORT`. The runner restores the dumps into disposable volumes, signs in with the cloned founder account, and checks the original draft ID and bytes before continuing into the bylaw editor.

Run `npm run audit -- neutral-visual node tests/visual/project-integration.mts` for the 33 project integration states in both viewports. Append a page ID such as `project` to focus the run. The audit pins the Riverbend roles and reporting clock and records page captures, interaction failures, and exact comparison results. Run `npm run audit -- project-upgrade` to rehearse installing migration 056 over the preceding Teamseed release, restarting with retained data, and restoring a pre-migration snapshot. [Project image matrix](project-integration-review.md#all-image-states) · [Implementation plan](project-integration-plan.md)

Open the report in the fresh run directory printed by the command. Each capture records its role, fixture scenario, viewport, interaction, and linked mockup. The gate compares the full image dimensions and decoded pixels with the artwork. It saves the rendered image and highlights differences. Unvisited states stay open if the run stops early.

Each page report links to its acceptance command logs and records their exit statuses. Use those logs to verify behavior without a capture, including live MCP checks for approved external-client references.

Visual scenarios can set fictional display names and restrict a sandbox account's default teams in a temporary fixture. The existing identities and access checks still apply. A scenario that needs additional team authority grants it through the live API. The runner removes the fixture directory when it tears down the stack.

Each page starts from the seeded database or from the saved state of its declared prerequisite. Cases on the same page can share records as they move through a workflow. A different page inherits those records only through its declared prerequisite. This keeps temporary grants, draft records, and consumed edition numbers out of unrelated cases while using one Compose stack. The Playwright logs and captures stay in the run report. [Fixture plan](../tests/visual/plan.mts) · [Snapshot options](https://www.postgresql.org/docs/18/app-pgdump.html) · [Restore transaction](https://www.postgresql.org/docs/18/app-psql.html)

For focused neutral-profile reruns, group compatible scenarios in one audit and run them in sequence. Use `tests/visual/isolated-browser.mts` between independent fixtures to restore disposable Teamseed records, and give each scenario a separate evidence directory. Keycloak remains up between scenarios, so use distinct generated identities or split checks that need the same verified address. Keep existing evidence for states whose application code, shared layout, fixture, renderer, and reference are unchanged. The split integration rehearsal can run one Fractal Synapse website alongside one Teamseed installation. [Snapshot wrapper](../tests/visual/isolated-browser.mts)

Date-sensitive scenarios can use the reference instant mounted by the visual runner or store the approved dates in disposable fixture records. This lets the browser verify the dates supplied by the running application. Each scenario restores the previous clock setting before the runner moves to the next page.

The public editorial cases use full Chromium and follow the source mockups’ wide-to-compact render sequence. Cases whose artwork was rendered after another page first visit the public homepage in the same browser context so shared images rasterize consistently. The homepage gate checks the complete desktop and mobile images, including the approved Goals panel, and also checks the panel by itself. [Public page references](design-index.md#public-site-and-sign-in)

Proposal detail, Proposal review, Document revision, and Riverbend Membership review captures disable Chromium partial raster. The capture report records that setting with the browser version. [Chromium renderer switches](https://chromium.googlesource.com/chromium/src.git/+/refs/heads/main/third_party/blink/common/switches.cc)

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

The separate Fractal Synapse website owns Get involved, investor inquiries, receipts, and mail delivery. Teamseed still owns membership invitations and admission. Use the [website integration audit](../../fractalsynapse-website/README.md#verify) for browser intake and its isolated delivery test.

The [inquiry transfer and rollback procedure](../../fractalsynapse-website/docs/inquiry-cutover.md) covers moving historical receipt and delivery records. The cutover rehearsal requires an explicitly retained pre-retirement Teamseed image that still serves the old inquiry form and worker. This checkout starts Teamseed without those routes.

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

## Recover a workspace from Historical knowledge XML

The founding administrator has workspace-wide backup creation and read authority. **Export → Historical knowledge** queues an export and keeps the previous complete backup available if a later one fails. Keep the saved XML private. It contains the workspace’s private records and retained artifacts.

Use a fresh Compose installation with a verified local founding account. After claiming setup, choose **Restore Historical knowledge**, upload the file, and review the source, checksum, mode, and eligible administrators. **Recovery** reopens the cooperative on this installation. **Test copy** restores the same records inside an independent installation and records the mode on its restore receipt. Both pause outbound delivery and integrations. A validated Historical knowledge upload can be reviewed for 24 hours. The local staging limit is 64 MiB. The selected administrator signs in with the destination account. The previous provider identities remain in history.

Review the destination’s broker, SMTP, and service-client settings before setting `TEAMSEED_RESTORE_RESUME_INTEGRATIONS=1` in the destination Compose environment and recreating its app container. The backup carries no deployment credentials. For a dedicated automation client, set `TEAMSEED_KNOWLEDGE_BACKUP_CLIENTS` in the app environment to a JSON array of entries with `id`, `label`, `clientId`, `subject`, and `enabled`. The API audience and the separate `knowledge:backup_create` and `knowledge:backup_read` scopes determine its authority.

Run `npm run audit -- historical-xml` to rehearse the round trip. The runner creates a populated source, verifies a failed backup leaves the stable link intact, and tears down the source before restoring into fresh volumes in each mode. For visual evidence, point `TEAMSEED_XML_VISUAL_OUT` to a fresh directory and pass it to the historical and combined website runs. Run `node tests/visual/knowledge-xml-gate.mts` with the same directory to generate the exact comparison report. Missing captures and pixel differences fail the gate.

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

Use the existing single-stack runner. The focused functional run exercises the Fractal Synapse operator profile, bundled Keycloak enrollment in the disposable mailbox, and the released chamber directory after test data is closed. The Riverbend visual checks cover the registry, chamber settings, Administration, invitations, Account Membership, and Voting policy administration. The invitation checks use verified accounts for the intended recipient and a different account that cannot read the invitation. Run the released-data rehearsal independently so it can restart the stack from its baseline image. [Phase 2 visual matrix](split-phase-2-review.md#visual-references)

```sh
npm run audit -- sh -c 'node --test --test-concurrency=1 tests/acceptance/chambers.test.ts tests/acceptance/managed-admissions.test.ts && npm run test:acceptance:browser -- --workers=1 chambers.spec.ts'
npm run audit -- neutral-visual node tests/visual/scenarios/chamber-administration.mts
npm run audit -- neutral-visual node tests/visual/scenarios/administration.mts
npm run audit -- neutral-visual node tests/visual/scenarios/managed-invitations.mts
npm run audit -- neutral-visual node tests/visual/scenarios/managed-membership.mts
npm run audit -- neutral-visual node tests/visual/scenarios/managed-memberships-admin.mts
npm run audit -- neutral-visual node tests/visual/scenarios/managed-membership-review.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-admin-policies.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-policy-edition.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-policy-editor.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-ballot.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-vote-receipt.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-decision.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-proposal.mts
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-audit.mts
npm run audit -- visual administration
npm run audit -- visual invitations invitation
npm run audit -- visual membership-request
npm run audit -- visual admin-memberships
npm run audit -- visual admin-member
npm run audit -- visual admin-policies
npm run audit -- visual document-version
npm run audit -- visual document-revision
npm run audit -- visual ballot
npm run audit -- visual vote-receipt
npm run audit -- phase-1-upgrade
```

The invitation, Account Membership, membership administration, and policy administration routes have references for both profiles. The Fractal Synapse runs check the released references. Their reports list the Riverbend images as missing because the separate neutral runs check those images. Closing the routes requires evidence from both profiles. The neutral Membership review command covers administrator admission, affiliation, and representation. The governing-decision states remain recorded separately in the review packet. [Phase 2 visual results](split-phase-2-review.md#implementation-evidence)

The Riverbend ballot run schedules a ballot through the API, pins its opening with the audit clock, and reads the projected and frozen electorate. The disposable fixture promotes the scheduled sandbox ballot to binding for comparison with the approved binding artwork. The representative casts through the live page and reopens their exact receipt. Phase 3 covers creating a binding ballot through the normal founding workflow. [Ballot visual states](split-phase-2-review.md#visual-references)

The Riverbend decision run uses the live API to schedule and open a ballot, rename a chamber, and cast one vote as the representative. The fixture supplies votes for the other four chambers so finalization can record the adopted edition. A temporary MCP client and document-scoped grant in the disposable installation let the gate compare the exact decision resource and both decision tools with the browser and HTTP record. [Decision visual states](design-index.md#decision)

The Riverbend Proposal run posts an argument as a representative before renaming their chamber. The current composer and saved argument use their respective chamber labels. The moderator reviews the restriction in the exact dialog, can cancel it, and can record a reason. The fixture verifies the resulting access and frozen attribution over HTTP, MCP, and Audit. [Proposal visual states](design-index.md#proposal)

The Riverbend Audit run opens the recorded visibility change on the filtered Audit page and follows the exact argument revision. It checks the saved chamber name and operator label and exercises a member and an audit reader without moderation authority. Run the released Audit references separately with `npm run audit -- visual admin-audit`. [Audit visual states](design-index.md#admin-audit)

## Verify chamber admissions

The founding editor gate checks section links during **Chambers**. The [earlier final-step references](founding-chamber-admissions-review.md) document the superseded flow. The connected-system registration and reporting path remains a separate administration workflow.

### Connect a chamber admission system

Provision an OAuth service account in the bundled realm with `membership:sync` and the exact resource audience for the API or MCP gateway. In `TEAMSEED_ADMISSION_CONNECTIONS`, list the connection with `id`, `label`, `clientId`, `subject`, and `enabled`. The subject is the immutable service-account user ID. Keep the OAuth credential in the reporting system. Assign the provisioned connection in **Administration → Chambers → Chamber settings**, then verify its external holder mapping before the first report. [Admission review](founding-chamber-admissions-review.md)

## Verify founding document drafts and agent handoff

The founding editor gate uses the private Draft 2 fixture and checks verbatim Markdown storage, immutable history, sample voting, live MCP suggestions, and recording exact saved inputs with test approval evidence. To collect screenshots without closing the visual gate, run:

```sh
TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE=/absolute/path/to/bylaws-draft-2-exact.md \
  TEAMSEED_FOUNDING_REDESIGN_VISUAL=report npm run audit -- founding \
  node --test tests/acceptance/founding-redesign.test.mts
```

To authorize a local drafting client, provision a bundled Keycloak service account and its immutable subject. Configure the `setup:draft:suggest` OAuth scope and the exact `/api/v1` or `/mcp` audience on tokens for that gateway. Set `TEAMSEED_FOUNDING_DRAFT_AGENTS` to a JSON array of `id`, `label`, `clientId`, `subject`, and `enabled` records. Keep client credentials with the drafting client. The founder can select that agent after saving the chamber registry. [Keycloak audience mappers](https://www.keycloak.org/docs/latest/server_admin/#_audience)
