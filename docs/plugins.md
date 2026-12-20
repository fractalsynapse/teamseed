# TeamSeed Cordis plugins

TeamSeed’s `cooperative` profile extends TreeSeed’s `publication` profile. TeamSeed supplies cooperative governance operations, policy, record projections, branding and pages. TreeSeed assembles the application, starts shared workers, and runs the lifecycle, gateways and shared workflows. The resolved profile loads 48 TeamSeed plugins and 52 TreeSeed plugins, with 56 Astro route bindings and 185 operation bindings. TreeSeed owns 88 operation bindings and TeamSeed owns 97. The sole profile replacement selects the TeamSeed product catalog. TreeSeed supplies 31 of the 56 pages and binds the shared publishing, directory, identity and XML workflows. TeamSeed contributes 25 cooperative pages, its policies and governance records. TreeSeed builds the inherited transport using TeamSeed’s cooperative policy and mounts the shared sign-in and callback handlers. [Cooperative profile](../profiles/cooperative/cordis.yml) · [Resolved lock](../profiles/cooperative/cordis.lock.yml)

The original audit described TeamSeed `3a36151` with SDK `0.1.0-beta.23`. SDK `0.1.0-beta.24` moved 75 shared operation bindings into TreeSeed. The follow-up recorded here also moves session projection and invitation worker assembly into TreeSeed and makes the fallback route inherited. The listing follows the current plugin IDs. [Split handoff](tree-seed-split.md)

## Installation, workspace, and publishing

| Plugin | Current responsibility | Required Cordis services |
| --- | --- | --- |
| [`teamseed-draft-policy`](../packages/governance/src/draft-policy-plugin.ts) | Authorizes cooperative draft review and describes the handoff from an exact candidate edition into a proposal. TreeSeed handles documents and editions. The cooperative document policy injects this service directly. | `publishingDataAccess` |
| [`teamseed-installation`](../packages/runtime/src/installation-plugin.ts) | Contributes the governance migration and preparation, cooperative installation state and readiness, product configuration, participant authority mapping, and the product’s session cookie and provider settings. TreeSeed initializes the workspace and cursor and composes issuer discovery, bearer verification and browser sessions through `workspaceIdentity`. | `publishingDatabase`, `publishingDataAccess`, `workspaceIdentity` |
| [`teamseed-invitation-delivery-policy`](../packages/access/src/membership/invitation-delivery.ts) | Selects eligible chamber invitations, records the enrolled identity and delivery outcome against the exact invitation, and supplies the continuation and pause policy. TreeSeed owns queue storage, enqueue, retry, reservation, stale attempts, completion, polling, provider enrollment, sending, and shutdown. | `teamseedConfig`, `publishingDatabase`, `identityAccounts`, `publishingDataAccess` |
| [`teamseed-historical-records`](../packages/knowledge/src/xml/historical-backups.ts) | Supplies the cooperative archive graph, XML format, backup permission and public template references. TreeSeed resolves workspace metadata and the restore lineage, captures the snapshot time, and owns backup jobs, recipes, graph traversal, shared row selection and artifact delivery. Its restore service writes the shared graph and promotes retained artifacts. | `teamseedConfig`, `teamseedInstallation`, `publishingDataAccess` |
| [`teamseed-account-projection`](../packages/workspace/src/workspace-session-plugin.ts) | Supplies cooperative participant labels, membership and affiliation details, recovery records, notice scope and retained representation receipts. TreeSeed projects the base account and linked identities, marks the active identity, and reads the assembled session in one read-only snapshot. | `accountWorkflows`, `publishingDataAccess` |
| [`teamseed-work-home`](../packages/workspace/src/work-home-plugin.ts) | Supplies ballot and proposal review priorities, the approved draft scope and first admission link. TreeSeed selects and orders the actor’s ordinary drafts, merges the tasks, computes the resume link, and renders the shared workspace page. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-workspace-administration-policy`](../packages/workspace/src/organization.ts) | Adapts cooperative workspace labels, reader configuration, administrative authority and audit events. TreeSeed’s `workspace-administration` plugin owns the public profile, revisioned settings changes, and brand asset upload, read and removal. | `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-directory-policy`](../packages/workspace/src/teams.ts) | Supplies the cooperative visibility rule and team links. The shared list and detail operations and internal TeamSeed callers build the directory through the selected working-group provider exposed by `publishingDataAccess`. TreeSeed supplies scoped paging. TreeSeed stores scoped groups under stable IDs. The website-owned acceptance fixture seeds its records through the same service. | None |
| [`teamseed-workspace-search-policy`](../packages/workspace/src/workspace-search-plugin.ts) | Supplies the cooperative book relationships and proposal, decision and measure sources and their visibility rules. TreeSeed applies common team and edition filters, runs the selected sources, merges hits, and owns the shared search binding and signed paging. The extension contributes the objective and goal cursor fields. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-notice-policy`](../packages/workspace/src/notices-plugin.ts) | Supplies the cooperative event source, audience rules, topic labels, exact target links and delivery pause flag. TreeSeed builds the feed query and owns delivery, preference changes, cursor paging, unread counts and read marks. | `publishingDatabase`, `teamseedInstallation`, `publishingDataAccess` |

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
| [`teamseed-authority-policy`](../packages/access/src/membership/authority-grants-plugin.ts) | Determines who may delegate particular cooperative powers in a given scope and supplies participant choices and cooperative audit events. TreeSeed registers and executes the shared grant list, issue and revoke commands. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-identity-connection-policy`](../packages/access/src/membership/identity-connections-plugin.ts) | Supplies provisioned broker settings, cooperative authorization, and audit events. TreeSeed owns the connection list, configure, exact-revision test, verification and disable workflow. | `publishingDatabase`, `teamseedConfig`, `publishingDataAccess` |
| [`teamseed-sponsored-agent-policy`](../packages/access/src/membership/agent-grants-plugin.ts) | Selects eligible sponsors, registered cooperative agents, delegated scopes, and retained proposal review links. TreeSeed owns shared grant storage, issued scope normalization, expiry, and the list, issue and revoke commands. | `publishingDatabase`, `publishingDataAccess` |

## Strategy, founding, and governance

| Plugin | Current responsibility | Required Cordis services |
| --- | --- | --- |
| [`teamseed-measures`](../packages/progress/src/measures-plugin.ts) | Defines measures against an adopted strategy and projects its effective targets using TreeSeed’s exact-edition records. | `publishingDatabase`, `publishingDataAccess` |
| [`teamseed-observations`](../packages/progress/src/observations-plugin.ts) | Records observed values and evidence against the strategy edition and measure target in force at the observation time. | `publishingDatabase`, `publishingDataAccess` |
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
| [`teamseed-ui-pages`](../packages/ui/src/site/route-plugin.ts) | Registers nine cooperative membership, chamber, invitation, and recovery administration pages and contributes layouts, navigation, and panels. TreeSeed selects and binds Account, Notices, Search, Work Home and the fallback page. | None |
| [`teamseed-publication-pages`](../packages/publication/src/site/route-plugin.ts) | Supplies the cooperative public frame, branding and public XML template panel. TreeSeed owns reader routes and their common page frame. | None |
| [`teamseed-knowledge-pages`](../packages/knowledge/src/site/route-plugin.ts) | Supplies cooperative editor, draft handoff, candidate history, and edition comparison panels to TreeSeed document pages. It registers Strategy Progress. | None |
| [`teamseed-progress-pages`](../packages/progress/src/site/route-plugin.ts) | Registers Progress, Measures and Measure pages and adds strategy reporting to shared project pages. | None |
| [`teamseed-access-pages`](../packages/access/src/site/route-plugin.ts) | Supplies the branded `authLayout` slot used by TreeSeed’s sign-in and recovery pages. | None |
| [`teamseed-founding-pages`](../packages/founding/src/site/route-plugin.ts) | Registers the cooperative founding setup page at `/setup`. | None |
| [`teamseed-account-policy`](../packages/access/src/cooperative-account.ts) | Supplies the verified account scope, identity provider and mail configuration, authorized continuations, and cooperative recovery cases and dispositions. TreeSeed selects credential-change storage and owns credential changes, identity linking, session revocation and the shared operation bindings. | `teamseedConfig`, `publishingDatabase`, `browserSessionStorage`, `identityAccounts`, `accountWorkflows`, `publishingDataAccess` |
| [`teamseed-markdown-policy`](../packages/knowledge/src/cooperative-markdown.ts) | Supplies eligible governing editions, exact cooperative citations, strategy targets, and related books to TreeSeed’s Markdown workflow. TreeSeed selects the requested effective editions and owns snapshots, receipts, download authorization and delivery over HTTP and MCP. TeamSeed projects the exact cooperative citations and strategy details. | `teamseedContracts`, `publishingDatabase`, `teamseedConfig`, `publishingDataAccess`, `publishingExportStorage`, `publishingWorkflows` |
| [`teamseed-document-policy`](../packages/knowledge/src/cooperative-documents.ts) | Supplies governance kinds, scopes, editable rules, proposal handoffs and approved edition projections. TreeSeed registers the document operations and owns storage, scoped selection, signed paging and current or exact edition selection. | `publishingDatabase`, `publishingDataAccess`, `publishingDocumentVersions`, `teamseedDraftPolicy`, `publishingWorkflows` |
| [`teamseed-publication-policy`](../packages/publication/src/cooperative-operations.ts) | Supplies cooperative publication eligibility, authorized preview inputs, and edition and adoption evidence to TreeSeed’s record publication operations. | `publishingDataAccess`, `publishingDatabase`, `publishingReleaseService`, `publishingWorkflows` |
| [`teamseed-public-record-policy`](../packages/publication/src/cooperative-public-catalog.ts) | Supplies cooperative shelves, OGSM relationships and citation addresses. TreeSeed resolves eligible releases, filters and pages public results, and builds the public Markdown pack. | `publishingDataAccess`, `teamseedConfig`, `publishingDatabase`, `teamseedInstallation` |
| [`teamseed-knowledge-xml-policy`](../packages/knowledge/src/xml/cooperative-xml-catalog.ts) | Supplies the cooperative XML record graph, template and snapshot rules, audience policy and format. TreeSeed owns the XML operation bindings, template review and release lifecycle, and shared XML storage. | `publishingDatabase`, `teamseedPrincipals`, `teamseedInstallation`, `teamseedConfig`, `publishingDataAccess`, `publishingExportStorage`, `publishingWorkflows` |
| [`teamseed-product`](../packages/runtime/src/product-policy.ts) | Selects the approved TeamSeed catalogs and supplies cooperative authority, private receipt policy, presentation, and browser-context rules for founding and import operations. It contributes `workspaceSignInPolicy` with founding proof, chamber invitation, broker, and recovery callbacks. TreeSeed resolves cache policy from the selected operation catalog, assembles the common Web request context, and owns the sign-in handlers, provider redirects and callbacks, reauthentication, link completion and session rotation. | `teamseedConfig`, `teamseedInstallation`, `publishingDatabase`, `teamseedPrincipals`, `publishingDataAccess`, `teamseedBrowserSessions`, `identityRealmPresentation`, `teamseedContracts` |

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
