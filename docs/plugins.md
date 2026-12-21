# TeamSeed Cordis plugins

TeamSeed’s `cooperative` profile extends TreeSeed’s `publication` profile. TeamSeed supplies cooperative governance operations, policy, record projections, branding and pages. TreeSeed assembles the application, starts shared workers, and runs the lifecycle, gateways and shared workflows. The resolved profile loads 49 TeamSeed plugins and 56 TreeSeed plugins, with 56 Astro route bindings and 185 operation bindings. TreeSeed owns 88 operation bindings and TeamSeed owns 97. The profile selects TeamSeed’s approved product catalog and its cooperative document-editor component. It inherits TreeSeed’s application assembly and shared services and contributes providers for its cooperative policies. TreeSeed supplies 32 of the 56 pages and binds the shared publishing, directory, identity and XML workflows. TeamSeed contributes 24 cooperative pages, its policies and governance records. TreeSeed builds the inherited transport using TeamSeed’s cooperative policy and mounts the shared sign-in and callback handlers. [Cooperative profile](../profiles/cooperative/cordis.yml) · [Resolved lock](../profiles/cooperative/cordis.lock.yml)

The original audit described TeamSeed `3a36151` with SDK `0.1.0-beta.23`. SDK `0.1.0-beta.24` moved 75 shared operation bindings into TreeSeed. The follow-up recorded here also moves grant, account, invitation and identity assembly into TreeSeed and makes the fallback route inherited. The listing follows the current plugin IDs. [Split handoff](tree-seed-split.md)

The local rehearsal compared the shared Web changes with TeamSeed 0.1.15. It matched 114 route outcomes, 110 route captures, 42 seeded admission, recovery and publication captures, and 50 pinned XML captures at zero pixel tolerance. The approved sitemap, OpenAPI and MCP catalogs matched byte for byte. Both images render the withdrawn-template unavailable screen with HTTP 200. Both XML download URLs return HTTP 404 after withdrawal.

## Installation, workspace, and publishing

| Plugin | Current responsibility | Required Cordis services |
| --- | --- | --- |
| [`teamseed-draft-policy`](../packages/governance/src/draft-policy-plugin.ts) | Authorizes cooperative draft review and describes the handoff from an exact candidate edition into a proposal. TreeSeed handles documents and editions. The cooperative document policy injects this service directly. | `publishingDataAccess` |
| [`teamseed-identity-policy`](../packages/runtime/src/identity-policy.ts) | Supplies the product’s configured realm, cookie and provider names, and optional realm credentials. TreeSeed owns discovery and presentation synchronization. | None |
| [`teamseed-installation`](../packages/runtime/src/installation-plugin.ts) | Contributes cooperative installation state and readiness, its governance migration and catalogs, and participant authority mapped onto the installed TreeSeed identity. | `teamseedConfig`, `publishingDatabase`, `publishingDataAccess`, `installedWorkspaceIdentity` |
| [`teamseed-invitation-delivery-policy`](../packages/access/src/membership/invitation-delivery.ts) | Provides eligible chamber invitations, return addresses and cooperative outcome hooks to the TreeSeed worker. | `teamseedConfig`, `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-historical-records`](../packages/knowledge/src/xml/historical-backups.ts) | Supplies the cooperative archive graph with typed record stores and evidence readers, XML format, backup permission and public template references. TreeSeed resolves workspace metadata and the restore lineage, captures the snapshot time, and owns backup jobs, recipes, graph traversal, shared row selection and artifact delivery. Its restore service writes the shared graph and promotes retained artifacts. | `teamseedConfig`, `teamseedInstallation`, `publishingDataAccess` |
| [`teamseed-account-projection`](../packages/workspace/src/workspace-session-plugin.ts) | Supplies cooperative participant labels, membership and affiliation details, recovery records and retained representation receipts. TreeSeed projects the base account and linked identities and reads the unread count through the same mounted notice feed that serves the Notices page. | `accountWorkflows`, `publishingDataAccess`, `workspaceNoticeFeed` |
| [`teamseed-work-home`](../packages/workspace/src/work-home-plugin.ts) | Supplies ballot and proposal review priorities, the approved draft scope and first admission link. TreeSeed selects and orders the actor’s ordinary drafts, merges the tasks, computes the resume link, and renders the shared workspace page. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-workspace-administration-policy`](../packages/workspace/src/organization.ts) | Adapts cooperative workspace labels, reader configuration, administrative authority and audit events. TreeSeed’s `workspace-administration` plugin owns the public profile, revisioned settings changes, and brand asset upload, read and removal. | `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-directory-policy`](../packages/workspace/src/teams.ts) | Supplies the cooperative visibility rule and team links. The shared list and detail operations and internal TeamSeed callers build the directory through the selected working-group provider exposed by `publishingDataAccess`. TreeSeed supplies scoped paging. TreeSeed stores scoped groups under stable IDs. The website-owned acceptance fixture seeds its records through the same service. | None |
| [`teamseed-workspace-search-policy`](../packages/workspace/src/workspace-search-plugin.ts) | Supplies the cooperative book relationships and proposal, decision and measure sources and their visibility rules. TreeSeed applies common team and edition filters, runs the selected sources, merges hits, and owns the shared search binding and signed paging. The extension contributes the objective and goal cursor fields. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-notice-policy`](../packages/workspace/src/notices-plugin.ts) | Supplies the cooperative event source, audience rules, topic labels, exact target links and delivery pause flag. TreeSeed owns the feed lifecycle, delivery polling, preference changes, cursor paging, unread counts and read marks. The cooperative policy queries its events and supplies typed batches. | `publishingDatabase`, `teamseedInstallation`, `publishingDataAccess` |

## Membership and authority

| Plugin | Current responsibility | Required Cordis services |
| --- | --- | --- |
| [`teamseed-chamber-administration`](../packages/access/src/membership/chamber-administration-plugin.ts) | Creates and revises cooperative chambers, including their admission and participation rules, and projects the managed chamber list and detail. | `publishingDatabase`, `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-chamber-admissions`](../packages/access/src/membership/chamber-admissions-plugin.ts) | Accepts cooperative eligibility and holder mappings from approved admission connections and applies the chamber’s rules. | `publishingDatabase`, `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-invitations`](../packages/access/src/membership/invitations-plugin.ts) | Selects the chamber and intended holder, issues and revokes invitations, processes verified acceptance, and authorizes a retry of an exact cooperative invitation’s account setup. TreeSeed supplies delivery and the shared invitation views. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-membership`](../packages/access/src/membership/membership-plugin.ts) | Owns cooperative membership requests, admission evidence, review, decisions, and outcome access. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-membership-subjects`](../packages/access/src/membership/membership-subjects-plugin.ts) | Resolves people and organizations in their capacity as chamber membership holders and records authorized direct admission. | `publishingDatabase`, `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-membership-organizations`](../packages/access/src/membership/membership-organizations-plugin.ts) | Creates an organization as a cooperative membership holder during admission. Workspace administration uses TreeSeed’s shared settings workflow. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-organization-affiliations`](../packages/access/src/membership/organization-affiliations-plugin.ts) | Records verified affiliation with an organizational membership holder for cooperative participation and representation. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-representations`](../packages/access/src/membership/representations-plugin.ts) | Selects, appoints and revokes people who act for a membership holder. These records determine cooperative authority, ballot capacity and retained receipts. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-authority-policy`](../packages/access/src/membership/authority-grants-plugin.ts) | Supplies delegation scope, eligible recipients, participant labels, and cooperative audit events to TreeSeed’s grant operations. | `publishingDataAccess` |
| [`teamseed-identity-connection-policy`](../packages/access/src/membership/identity-connections-plugin.ts) | Supplies provisioned broker settings, cooperative authorization, and audit events. TreeSeed mounts one connection workflow for settings operations and sign-in checks and uses its selected connection store. | `teamseedConfig` |
| [`teamseed-sponsored-agent-policy`](../packages/access/src/membership/agent-grants-plugin.ts) | Supplies sponsor and scope policy, cooperative events, and retained proposal links to TreeSeed’s sponsored grant operations. | `publishingDataAccess` |

## Strategy, founding, and governance

| Plugin | Current responsibility | Required Cordis services |
| --- | --- | --- |
| [`teamseed-measures`](../packages/progress/src/measures-plugin.ts) | Defines measures against an adopted strategy and projects its effective targets using TreeSeed’s exact-edition records. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-observations`](../packages/progress/src/observations-plugin.ts) | Records observed values and evidence against the strategy edition and target in force at the observation time. TreeSeed acquires the shared document lock in the observation transaction, serializing the historical lookup with adoption. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-progress-updates`](../packages/progress/src/progress-updates-plugin.ts) | Records reports against effective strategy and goal editions and checks whether a report can cite a linked project. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-project-policy`](../packages/progress/src/projects-plugin.ts) | Supplies cooperative management authority, strategy relationships, link order, and report fields. TreeSeed reads the scoped project directory and details, applies title search and signed paging, and executes lifecycle commands with revision and replay checks. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-project-links`](../packages/progress/src/project-links-plugin.ts) | Owns the cooperative contribution and authority rules for links between projects and in-force strategies. It reads projects and editions through TreeSeed contracts. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-founding`](../packages/founding/src/plugin.ts) | Owns setup claims, founding and ratification, bylaws and initial voting rules, founding draft permissions, and `trsd setup credential`. Its XML import policy supplies founding proof, administrator eligibility, cooperative record transformations and the post-restore browser handoff. TreeSeed binds stage, read, commit and receipt, checks the destination, reviews and writes the shared graph, restores publication and snapshot links, binds the verified administrator, and promotes artifacts. | `teamseedConfig`, `publishingDatabase`, `teamseedInstallation`, `publishingExportStorage`, `teamseedBrowserSessions`, `publishingDataAccess`, `publishingWorkflows` |
| [`teamseed-proposals`](../packages/governance/src/proposals-plugin.ts) | Owns proposal sponsorship, candidate history, review, requested changes and the deliberation handoff. Each candidate references a TreeSeed edition. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-deliberation`](../packages/governance/src/deliberation-plugin.ts) | Owns proposal arguments, argument revisions, comments, moderation and cooperative audit records. Access depends on the participant’s role and frozen chamber attribution. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-chambers`](../packages/governance/src/chambers-plugin.ts) | Projects the participant-facing directory of cooperative chambers and the details for each chamber. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-voting-policy`](../packages/governance/src/voting-policy-plugin.ts) | Lists and evaluates cooperative voting rules and records the bylaw commencement and caretaker inputs used to select the effective rules. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-ballots`](../packages/governance/src/ballots-plugin.ts) | Owns election configuration, frozen electorates, casting, private receipts, cancellation and finalization. Adoption calls TreeSeed’s effective-edition service in the decision transaction. | `publishingDatabase`, `publishingDocumentVersions`, `publishingDataAccess` |
| [`teamseed-decisions`](../packages/governance/src/decisions-plugin.ts) | Lists and reads cooperative decisions and projects their ballot, outcome evidence and exact-edition references. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-caretaker`](../packages/governance/src/caretaker-plugin.ts) | Records overdue cooperative caretaker activations. It schedules this product-specific work through TreeSeed’s shared polling utility. | `publishingDatabase`, `teamseedInstallation`, `publishingDataAccess` |

## Pages, cooperative policies, and product wiring

| Plugin | Current responsibility | Required Cordis services |
| --- | --- | --- |
| [`teamseed-governance-pages`](../packages/governance/src/site/route-plugin.ts) | Registers 11 cooperative Astro pages for governance, proposals and their review, chambers, ballots, receipts, and decisions. | None |
| [`teamseed-ui-pages`](../packages/ui/src/site/route-plugin.ts) | Registers eight cooperative membership, chamber, and invitation pages and contributes branded layouts, admission styling, and governance panels. TreeSeed renders Account, Notices, Search, Work Home, and identity recovery review. TeamSeed supplies the review’s cooperative labels, related holdings, and disposition choices. | None |
| [`teamseed-publication-pages`](../packages/publication/src/site/route-plugin.ts) | Supplies the cooperative public frame and branding. TreeSeed owns the reader routes and public XML template browser. TeamSeed projects the template names, metadata labels, and public links and retains cooperative template authoring rules. | None |
| [`teamseed-knowledge-pages`](../packages/knowledge/src/site/route-plugin.ts) | Selects the cooperative document editor for TreeSeed’s document route. The component adds voting, targets, and proposal handoffs to TreeSeed’s shared draft fields, section editing, saving, and stale-base handling. It also contributes candidate history, edition comparison panels and Strategy Progress. | None |
| [`teamseed-progress-pages`](../packages/progress/src/site/route-plugin.ts) | Registers Progress, Measures and Measure pages and adds strategy reporting to shared project pages. | None |
| [`teamseed-access-pages`](../packages/access/src/site/route-plugin.ts) | Supplies the branded `authLayout` slot used by TreeSeed’s sign-in and recovery pages. | None |
| [`teamseed-founding-pages`](../packages/founding/src/site/route-plugin.ts) | Registers the cooperative founding setup page at `/setup`. | None |
| [`teamseed-account-policy`](../packages/access/src/cooperative-account.ts) | Supplies credential settings, cooperative account scope and projection, approved continuation targets and query rules, and recovery impacts and disposition choices. TreeSeed runs credential changes, sign-in settings, identity linking, and the recovery lifecycle. | `teamseedConfig`, `installedWorkspaceIdentity`, `publishingDatabase`, `accountWorkflows`, `publishingDataAccess` |
| [`teamseed-markdown-policy`](../packages/knowledge/src/cooperative-markdown.ts) | Supplies governing-edition scope, cooperative citations, targets, and links. TreeSeed selects and orders editions, rechecks saved pins, and owns snapshot storage, receipts and authorized delivery. | `teamseedContracts`, `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-document-policy`](../packages/knowledge/src/cooperative-documents.ts) | Supplies visibility, validation, link policy, cooperative evidence, and document projections. TreeSeed assembles the scoped edition snapshot, current and exact reads, list filters, paging, history, comparison, creation and revision. | `publishingDatabase`, `publishingDataAccess`, `teamseedDraftPolicy` |
| [`teamseed-publication-policy`](../packages/publication/src/cooperative-operations.ts) | Supplies cooperative authority, preview projections, adoption evidence and the event to write on release. TreeSeed mounts and runs the record review, publish, withdraw and history workflow. | `publishingDataAccess` |
| [`teamseed-public-record-policy`](../packages/publication/src/cooperative-public-catalog.ts) | Supplies cooperative shelves, facets, OGSM relationships and citation addresses. TreeSeed creates the public cursor, resolves current and exact releases, and generates the Markdown pack. | `publishingDataAccess`, `teamseedConfig`, `teamseedInstallation` |
| [`teamseed-knowledge-xml-policy`](../packages/knowledge/src/xml/cooperative-xml-catalog.ts) | Supplies cooperative XML graphs, template rules, audience policy, format, and public links. TreeSeed mounts the current, public and template workflows and owns snapshots, review, release and delivery. | `teamseedPrincipals`, `teamseedInstallation`, `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-product`](../packages/runtime/src/product-policy.ts) | Selects the approved TeamSeed catalogs and supplies cooperative authority, private receipt policy, presentation, and browser-context rules for founding and import operations. It contributes `workspaceSignInPolicy` with founding proof, chamber invitation, broker, and recovery callbacks. TreeSeed resolves cache policy from the selected operation catalog, assembles the common Web request context, and owns the sign-in handlers, provider redirects and callbacks, reauthentication, link completion and session rotation. | `teamseedConfig`, `teamseedInstallation`, `publishingDatabase`, `teamseedPrincipals`, `publishingDataAccess`, `teamseedBrowserSessions`, `workspaceRecovery`, `workspaceIdentityConnections`, `teamseedContracts` |

## Plugin IDs from the original audit

| Audited ID | Current contribution and shared owner |
| --- | --- |
| `teamseed-invitation-delivery` | `teamseed-invitation-delivery-policy` and TreeSeed’s `invitation-account-delivery`. |
| `teamseed-historical-xml` | `teamseed-historical-records` and TreeSeed’s `historical-knowledge`. |
| `teamseed-workspace-session` | `teamseed-account-projection` and TreeSeed’s `workspace-session-operations`. |
| `teamseed-workspace-profile` and `teamseed-workspace-brand` | `teamseed-workspace-administration-policy` and TreeSeed’s `workspace-administration`. |
| `teamseed-teams` | `teamseed-directory-policy` and TreeSeed’s `workspace-directory` and `working-groups`. |
| `teamseed-workspace-search` | `teamseed-workspace-search-policy` and TreeSeed’s `workspace-search-operations`. |
| `teamseed-notices` | `teamseed-notice-policy` and TreeSeed’s `workspace-notice-operations`. |
| `teamseed-authority-grants` | `teamseed-authority-policy` and TreeSeed’s `capability-grant-operations`. |
| `teamseed-identity-connections` | `teamseed-identity-connection-policy` and TreeSeed’s `identity-connection-operations`. |
| `teamseed-agent-grants` | `teamseed-sponsored-agent-policy` and TreeSeed’s `sponsored-grant-operations`. |
| `teamseed-projects` | `teamseed-project-policy` and TreeSeed’s `workspace-project-operations`. |

## Inherited standalone providers

The publication profile declares these five TreeSeed adapters. Its standalone catalog activates their services and migrations. The cooperative catalog selects the shared workflows and its cooperative policies. These five standalone-only adapters stay inactive by dependency and catalog selection. Both transfer paths use TreeSeed’s archive review and restore pipeline.

| TreeSeed plugin | Standalone responsibility and cooperative seam |
| --- | --- |
| `publishing-transfers` | Serves the standalone import, export and backup paths for books and collections. The cooperative catalog uses TreeSeed’s shared Markdown, XML and Historical knowledge workflows with its own cooperative record and founding policies. |
| `publishing-accounts` | Supplies the standalone publishing account scope and account storage. TeamSeed contributes its verified participant scope and cooperative account fields to TreeSeed’s shared account workflows. |
| `publishing-branding` | Serves standalone workspace branding. The cooperative catalog selects TreeSeed’s shared workspace administration workflow with cooperative authorization and audit events. |
| `publishing-search` | Searches standalone books and collections under publishing group roles. The cooperative catalog selects TreeSeed’s workspace search with the proposal, decision and measure sources supplied by TeamSeed. |
| `publishing-notices` | Projects standalone publication notices. The cooperative catalog selects TreeSeed’s workspace notice workflow with the cooperative event source and topic and visibility policy. |

## Fixture identity

The retained-installation audits derive an image that selects the `cooperative-audit` profile. Its test-only plugin contributes the fixture participant directory and sandbox agent authority. The production `cooperative` profile uses its persisted identities and grants. [Test profile](../tests/fixtures/cordis.yml) · [Cooperative audit suite](../tests/audit/cooperative.sh)

## Verification

### Registry-backed verification for beta.29

The cooperative profile pins `@fractalsynapse/treeseed@0.1.0-beta.29`. The registry-backed image matched TeamSeed `0.1.10` across the approved catalogs, route and migration inventories, and the route, dashboard, notices, projects, readers, and XML recovery comparisons. The full live and companion website audits passed. [Artifact identities and parity evidence](tree-seed-split.md#shared-cordis-workflows-with-treeseed-beta29)

### Registry-backed verification for beta.28

The cooperative profile pins `@fractalsynapse/treeseed@0.1.0-beta.28`. The registry-backed TeamSeed image matched released `0.1.9` across the approved catalogs, route and migration inventories, and the route, reader, Riverbend sign-in and restore comparisons. The full live audit and companion website XML recovery passed. [Artifact identities and parity evidence](tree-seed-split.md#shared-workflow-ownership-with-treeseed-beta28)

### Local shared-workflow candidate

The preceding rehearsal used a locally packed TreeSeed SDK. The package SHA-256 is `4cfaeaa290d954d0964e4517b11fc8fc0cf029b2d42b097cb3b9bc8c8a15fe1b`. The TeamSeed image compared against released `0.1.9` is `sha256:5a9a330845fa7f7af93dfdc792934b36a2811499034d7a2e570e584cca1efed4`.

Both source suites and a clean TreeSeed consumer build passed. The TeamSeed image and release agree on approved catalog bytes, all 56 Astro bindings, all 185 operation IDs, the CLI command and the ordered migration checksums. All 114 route outcomes and 110 route screenshots matched exactly. Eight detail states used unavailable-record fixtures. Riverbend sign-in matched at both viewport widths. Ten additional desktop and mobile captures of the seeded public library, exact public edition, and Supplier onboarding reader, comparison and revision matched at zero pixel tolerance. Recovery and test copy from the release’s XML reproduced the exact records and retained bytes, and all 16 restore screenshots matched. Hosted HTTPS sign-in passed.

The live TeamSeed audit passed 30 HTTP and MCP checks, 106 browser checks, and 43 integration checks. The default fixture skipped eight HTTP and MCP checks and 26 browser checks for other fixture or viewport conditions. The companion website audit passed XML export and retry, with eight recovery captures matching their approved references at zero pixel tolerance.

### Earlier local verification

Both images use the same 549 packaged TreeSeed runtime files. The SDK archive used for the local rehearsal has SHA-256 `a9356fa2640195312a4c211978db64493ef8be1a13d4aeae544338331b799c9c`. Both source suites, the clean packed consumer, and TreeSeed’s standalone publishing and restore audit passed.

The TeamSeed image matched release 0.1.6 on all 114 route entry outcomes and 357 paired browser captures. The catalogs and ordered migration checksums match. The founding CLI issued a setup credential before a web build. TeamSeed passed 30 HTTP and MCP checks, 106 browser cases and 43 integration tests, plus hosted HTTPS sign-in, adoption through withdrawal, Historical XML recovery and test-copy, and companion-site XML delivery. The default fixture skipped eight HTTP and MCP tests and 26 browser cases.

The twelve dedicated fallback captures match release 0.1.6 across Riverbend and Fractal Synapse. The strict comparison to the older 404 artwork reports the same branding and text differences on both images. The older Riverbend sign-in, retired Markdown interaction and returned-receipt assertions also reproduce on the release image. The current Riverbend sign-in and live private receipt workflows passed.

### Registry-backed verification for beta.27

The cooperative profile extends `@fractalsynapse/treeseed@0.1.0-beta.27`. The registry archive, image digests, profile lock, and parity evidence are recorded in the [shared workflow handoff](tree-seed-split.md#shared-sign-in-restore-and-invitation-queue-with-treeseed-beta27).

### Earlier registry-backed verification for beta.26

The `0.1.8` release extends `@fractalsynapse/treeseed@0.1.0-beta.26`. Its archive and parity evidence are recorded in the [ownership handoff](tree-seed-split.md#registry-backed-ownership-baseline).

### Earlier registry-backed verification for beta.25

The earlier TeamSeed staging rehearsal pinned `@fractalsynapse/treeseed@0.1.0-beta.25` with npm integrity `sha512-R4Dkq78/c6VQIvj+5XIUG5zQQArFx+lM/kv3TUWKKZqybPu8yAZ0CWplneNrH7eHsfb6aRkiHWQwpdBx5iGEyQ==`. The clean npm download matched the separately packed release candidate. TeamSeed’s standard Dockerfile built image `sha256:9670adea17930d7c38e4ee5f265a4fd4006eeac8ead4f32b49c6ac8dba7dae17` from that pin. [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50432886184)

The registry-backed image repeated the 114 route outcomes and all 357 pixel-identical comparisons against TeamSeed 0.1.6. The source suites, live HTTP and MCP, browser and integration tests, hosted sign-in, Supplier adoption and withdrawal, Historical XML transfer and restore, companion website, and founding CLI checks passed. The released control and registry-backed candidate reproduce the older reference discrepancies above.
