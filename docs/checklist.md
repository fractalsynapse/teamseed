# Teamseed implementation checklist

Track implementation against the [phased plan](plan.md). Each task ID matches a plan item with its acceptance detail. Use the [design index](design-index.md) to find the workflow, pages, mockups, and bindings under test. Use the [contract lock](contract-lock.json) to identify the approved baseline for the work.

## Resume here

| Field | Current state |
| --- | --- |
| Next task | **P5.2** Verify locked argument posting, scoped reads, visibility moderation, and audit. After exact approval, implement the expanded argument reader, candidate history, anchors, votes, threads, revisions, and moderation. |
| Last verified implementation revision | `3f0e498` |
| Active branch or worktree | `codex/teamseed-p4-membership-and-authority` |
| Compose project and fixture | `teamseed-p5-verification` on ports 14331, 18101, and 18102 with the local Platfolio broker and proposal author, sponsor, and operator fixtures · [Supplier onboarding](../fixtures/supplier-onboarding.json) |
| Blocker or approval in progress | Human approval is pending on `3867572bdb90fe943ef9dd93790a160b88c0923a`. The current lock still permits the baseline argument operations. Production activity feeds and a binding membership-level mapping remain outside local evidence. The public Platfolio URL still has an external TLS verification issue. [P5 contract review](p5-deliberation-contract-review.md) · [Active lock](contract-lock.json) |

At the start of a session, read the latest handoff and confirm the branch, effective lock, and Compose project. Before pausing, update the next task, revision, environment, and blocker above. Link evidence in the log below. For unfinished work, include the exact next command or step and any retained containers or volumes needed to reproduce it. Keep credentials within the local secret configuration.

A checked task means its acceptance is verified against the recorded revision and environment. Seeded, simulated, and exercised outcomes each get their own evidence. Leave a blocked or partially verified task unchecked and record the outstanding evidence. Reopen a checked task if a later change invalidates its evidence. Apply the [slice delivery sequence](plan.md#how-to-deliver-a-slice) for each implementation increment.

## P0 · Compose and contract foundation

[Plan for P0](plan.md#p0--compose-and-contract-foundation)

- [x] **P0.1** Confirm the locked baseline, scaffolding, primary references, and role/version fixture manifest.
- [x] **P0.2** Verify default `compose.yaml` startup, PostgreSQL 18 and Keycloak readiness, fixture and migration retries, and retained data on restart.
- [x] **P0.3** Verify pinned dependencies and assembled Cordis, Astro React, Hono, and MCP routing, readiness, and disposal.
- [x] **P0.4** Establish package specs and shared contract checks, the acceptance harness, and real database and credential-boundary tests.

## P1 · Linked books and exact editions

[Plan for P1](plan.md#p1--linked-books-and-exact-editions)

- [x] **P1.1** Implement immutable editions, effective reads, and the shared workspace and book reader.
- [x] **P1.2** Verify large paged shelves, current and exact OGSM links, goal criteria, and audience-filtered traversal.
- [x] **P1.3** Verify new documents, revision, full text, comparison, version history, and shared target and citation behavior across browser, API, and MCP.

## P2 · Export approved workspace knowledge

[Plan for P2](plan.md#p2--export-approved-workspace-knowledge)

- [x] **P2.1** Verify header Export, eligible edition selection, and one immutable snapshot through the API and MCP.
- [x] **P2.2** Verify a large complete MCP read, streamed download, lifetime retention, restore, equivalent replay, revocation, and checksum parity.

## P3 · Public site, sign-in, and workspace navigation

[Plan for P3](plan.md#p3--public-site-sign-in-and-workspace-navigation)

- [x] **P3.1** Verify the reviewed corporate pages and public fallback, Platfolio links, benefit objectives, and public calls to action.
- [x] **P3.2** Verify themed native Keycloak screens, recovery, local broker login, signed-in home redirect, and authorized continuation.
- [x] **P3.3** Verify Work Home, team, search, account, and identity linking and unlinking with current visibility.

## P4 · Membership, representation, agent access, and inquiries

[Plan for P4](plan.md#p4--membership-representation-agent-access-and-inquiries)

- [x] **P4.1** Verify account membership, invitation and admission, administration, representation, authority, and identity-connection views.
- [x] **P4.2** Record approved membership and identity projections and verify them with local activity and provisioning fixtures. Record evidence from real upstream sources when available.
- [x] **P4.3** Verify scoped agent grants, credentials, brief links, and effective revocation.
- [x] **P4.4** Record approved inquiry contracts and verify contact, investor entry, downloadable prospectus, receipts, and local delivery and retry.

## P5 · Proposals, agent handoff, and deliberation

[Plan for P5](plan.md#p5--proposals-agent-handoff-and-deliberation)

- [x] **P5.1** Verify paged proposal views, exact agent-to-human handoff, document comparison and full view, revision, review, and submission.
- [ ] **P5.2** Record approved discussion additions and verify balanced argument browsing, the full reader, anchors, upvotes, threads, revisions, and moderation.

## P6 · Voting policy, ballots, and decisions

[Plan for P6](plan.md#p6--voting-policy-ballots-and-decisions)

- [ ] **P6.1** Verify chambers, paged governance views, the policy in force, and the approved path for policy amendments.
- [ ] **P6.2** Verify ballot lifecycle, frozen eligibility, weights, tally edge cases, concurrent casts, and private receipts.
- [ ] **P6.3** Verify decisions and exact citations, sandbox isolation, and the authorized supplier onboarding adoption and effective-time path.

## P7 · Publication and public distribution

[Plan for P7](plan.md#p7--publication-and-public-distribution)

- [ ] **P7.1** Verify operator preview, publish and withdraw transitions, exact projections, and stale and future-effective safeguards.
- [ ] **P7.2** Verify the public library, book and section citations, filters, OGSM traversal, and visibility after withdrawal.
- [ ] **P7.3** Record the approved public export contract and verify the public and workspace packs across adoption, effectiveness, publication, and withdrawal.

## P8 · Progress, return to work, and audit

[Plan for P8](plan.md#p8--progress-return-to-work-and-audit)

- [ ] **P8.1** Verify measure definitions, progress reads, historical target snapshots, late and exact observation reads, and proposal citations.
- [ ] **P8.2** Record the approved reporting authority and Actions disposition. Verify scoped measure registration and version-pinned strategy and goal updates.
- [ ] **P8.3** Verify notices and preferences, resumable work, durable projection retries, and authorized audit evidence.

## P9 · Local release and handoff

[Plan for P9](plan.md#p9--local-release-and-handoff)

- [ ] **P9.1** Run full clean-checkout Compose acceptance and the applicable browser, API, and MCP walkthroughs and recovery paths.
- [ ] **P9.2** Verify migration on populated data, restart, backup and restore of records and artifacts, dependency recovery, and the local run guide.
- [ ] **P9.3** Reconcile every workflow, mockup, and binding with the effective contract and recorded evidence. Verify the exact local release revision and record any authorized staging integration.

## Evidence and handoffs

Add a row for each verification run or handoff needed to resume. Include the task IDs, commit or diff, Compose project and fixture or other environment, actual command or walkthrough, and the result. Report passed, failed, skipped, unavailable, and inapplicable evidence distinctly. When blocked, link the decision or exact candidate revision and name the next action that depends on it.

| Date | Tasks and revision | Environment | Evidence and result | Remaining work or next action |
| --- | --- | --- | --- | --- |
| 2026-12-04 | P0.1 · `fc7cf6b` and fixture diff | Node 24.23.0, Docker Engine 29.9.1, Compose 5.6.0 | `npm run check:contracts` passed against `709936c`. Verified 10 distinct fixture actors, distinct seeded and exercised histories, and ordered adoption and publication instants for the 15-to-10-business-day revision. Existing tracked foundation consisted of Astro/Preact config, Node package metadata, and the contract check. Cordis `54cbf0f` and DSH `9c2670d3bc` were available locally. [Compose startup](https://docs.docker.com/compose/how-tos/startup-order/) · [Keycloak realm import](https://www.keycloak.org/server/importExport) · [Astro Node](https://docs.astro.build/en/guides/integrations-guide/node/) · [MCP SDK](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28) · [Playwright](https://playwright.dev/docs/test-cli) | Build P0.2 and exercise an isolated Compose project. |
| 2026-12-05 | P0.2 · `1b530a4` | `teamseed-acceptance-p0`, PostgreSQL 18.7, Keycloak 26.7.2 | `docker compose config --quiet` and `up --build --wait` passed. `TEAMSEED_ACCEPTANCE_PROJECT=teamseed-acceptance-p0 sh tests/acceptance/compose-lifecycle.sh` verified fixture replay and retained database and realm state. The isolated invalid migration rolled back and prevented app startup as expected. | Continue to the document slice. |
| 2026-12-05 | P0.3–P0.4 · `1b530a4` | Default Compose assembly, Chromium 159 desktop and mobile, MCP SDK 2.4.0 | `npm test` passed 6 package unit checks plus types, source limits, and the contract lock. `npm run test:acceptance:browser` passed 4 Playwright cases and `npm run test:acceptance:http` passed 5 live cases. `docker compose -p teamseed-acceptance-p0 run --rm -e TEAMSEED_ISOLATED_ACCEPTANCE=1 app npm run test:integration` passed 2 PostgreSQL and Keycloak integration tests. Verified MCP 2026-07-28 negotiation, unavailable-state rendering, native provider callback targeting, and credential separation. | P1 will exercise the Teamseed callback, scoped document operations, and exact resources. |
| 2026-12-05 | P1.1 · `47a7fc8` | `teamseed-acceptance-p0`, seeded supplier onboarding editions | The new exact-read tests initially reached unavailable routes. After implementation, 6 Playwright cases and 7 live HTTP/MCP cases passed. The browser exercised Keycloak sign-in and resumed the exact book on desktop and mobile. The API and MCP tool and resource returned the same v3. Three package integration tests verified PostgreSQL history, exact OGSM pins, and credential separation. Seven package unit checks passed with type, source, and contract checks. [PostgreSQL constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) · [OIDC code grant](https://github.com/panva/openid-client/blob/main/docs/functions/authorizationCodeGrant.md) | Build P1.2 shelves and visibility-bound pagination. |
| 2026-12-05 | P1.2–P1.3 · `0bed487` | `teamseed-acceptance-p0`, seeded library with 36 additional strategies and exercised drafts | `npm test` passed 10 unit tests plus types, source limits, and contract lock. Compose passed 4 package integration tests, 9 live HTTP/MCP tests, and 12 desktop/mobile Playwright tests. Verified paging before disclosure, hidden filters, exact parent pins across a newer parent edition, return to a filtered shelf, new goal criteria, and document history. MCP and browser revisions kept the 10-business-day candidate wording aligned with its stored target while v3 remained in force. Expected pre-implementation failures covered unavailable shelf and drafting operations. | Build P2 export artifacts and receipt parity. |
| 2026-12-05 | P2.1–P2.2 · `063c88b` | `teamseed-acceptance-p0` and disposable `teamseed-export-acceptance-*` | 14 Playwright cases, 11 live HTTP/MCP cases, 5 package integration tests, and 10 unit tests passed. `sh tests/acceptance/export-recovery.sh` passed 3 dedicated cases, including a complete MCP read over 2 MiB, full HTTP retry with the saved checksum, changed access and equivalent replay denial, retained volumes and pack restoration. The recovery test that the default suite skips ran in the disposable project. The v3-to-v4 transition was a fixture update. [Node file APIs](https://nodejs.org/docs/latest-v24.x/api/fs.html) · [Compose volumes](https://docs.docker.com/engine/storage/volumes/) | Verify the same history after exercised decisions and publication in P7 and again at P9. Start P3. |
| 2026-12-05 | P3.1 · `3668b17` | `teamseed-acceptance-p0`, seeded public objective editions | 18 Playwright and 12 live HTTP/MCP cases passed. The public path reached an exact objective from the homepage without sign-in. Verified corporate navigation, the timeline, membership entry, and both Platfolio link targets. The GitHub repository was reachable. `curl` could not verify the hostname on `https://platfolio.dev/`. | Operator publication remains P7. Public inquiries remain P4. Continue the local identity workflow. |
| 2026-12-05 | P3.2 · `b36ccce` | `teamseed-acceptance-auth`, Keycloak 26.7.2, representative local Platfolio realm, Mailpit 1.34.1 | `npm test` passed 11 unit tests plus types, source limits, and contract lock. Passed 24 Playwright cases, 13 live HTTP/MCP cases, and 6 package integration tests. Both representative Platfolio users resumed a protected page and returned to Work Home. Native Keycloak rendered the theme and credential error, delivered a password reset and required verification email, and withheld the session pending verification. The HTTP and database tests verified CSRF, browser binding, single use, and expiry. The default suite skipped the previously exercised dedicated export recovery case. [Keycloak required actions](https://www.keycloak.org/docs/26.7.2/server_admin/) | Implement workspace navigation and controlled identity linking in P3.3. Real Platfolio upstream remains outside the local proof. |
| 2026-12-05 | P3.3 · `2d5fef2` | `teamseed-acceptance-navigation`, Chromium desktop/mobile, private Operations guide and independently verified second sign-in fixture | `npm test` passed 12 unit tests, types, source limits, and contract lock. Passed 31 Playwright, 13 live HTTP/MCP, and 8 package integration cases. Verified draft resumption, team-scoped navigation, visibility before search and pagination, last-method protection, verified linking to the same participant, and revocation of a linked browser session. The full link/unlink exercised one dedicated secondary identity on desktop. Mobile covered account access, protection, and sign-out. The default live suite skipped the dedicated export recovery case. [Keycloak session logout](https://www.keycloak.org/docs/26.7.2/upgrading/) · [OIDC logout helper](https://github.com/panva/openid-client/blob/main/docs/functions/buildEndSessionUrl.md) | Start P4.1. Add later governance records to Home and Search in their owning phases. Resolve two-existing-participant recovery in P4.2. |
| 2026-12-05 | P4.1 · `869daaa` | `teamseed-acceptance-administration`, local applicant, organization holders, and broker fixtures | Passed 36 browser regression cases, 13 live HTTP/MCP cases, 10 package integration tests, and 12 unit tests. After sign-out changes, passed 13 focused authentication/workspace regressions and both dedicated desktop mutation tests. The invited person accepted before admission and could see the result. Direct requests proved recipient privacy, last-method protection, pending expiry and revocation, separate holder and representative records, authority revocation, and broker test, disable, and restore. The six default browser skips were separate mutation runs or duplicate mobile profiles with shared fixture identities. The default live suite skipped the dedicated export recovery case. [PostgreSQL partial constraints](https://www.postgresql.org/docs/18/indexes-partial.html) | Member-since and activity projections are P4.2. Ballot capacity and frozen snapshots are P6. The local broker test used the representative realm’s installed settings. |
| 2026-12-05 | P4.2 · projection candidate | Separate temporary contract copy based on `709936c` | The [exact patch](membership-projection-contract.patch) applies cleanly to the locked OpenAPI baseline. The candidate OpenAPI, existing sitemap, and existing MCP catalog load together. The candidate digest is recorded in the [review draft](membership-projection-contract-draft.md). | Await exact approval before applying the patch. Keep the source-mapping and duplicate-account decisions visible and continue the independent grant work. |
| 2026-12-05 | P4.3 · `1729234` | `teamseed-acceptance-grants`, real separate Keycloak audiences and representative upstream issuer | Passed 40 Playwright cases, 14 live HTTP/MCP cases, 11 package integration tests, and 13 unit tests plus types, source limits, and contract lock. Passed the isolated browser tests for sponsor authority loss and broker disable and restore. A scoped agent read one exact edition, drafted through MCP, and replayed through HTTP with the original key. The database retained its sponsor and grant after revocation. Live checks denied out-of-scope documents, mismatched audiences, an upstream-realm token, revoked grants, and an expired grant with a still-valid OAuth token. The default Playwright skips comprise the two dedicated administrative checks and shared fixture cases exercised on desktop. [Keycloak audience controls](https://www.keycloak.org/docs/26.7.5/server_admin/) · [MCP authorization support](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28) | The exact proposal review handoff remains P5. Agent credentials and membership integration here use only local fixtures. |
| 2026-12-05 | P4.2 and P4.4 · combined contract candidate | Temporary copies of all three contracts | The membership projection, recovery, and inquiry patches applied in order. The resulting sitemap, OpenAPI, and MCP catalog loaded together. Recovery payload tests require all four categories and reject an account merge. Public inquiry tests permit a name-and-email investor inquiry and require a nonblank message for general contact. [Recovery candidate](identity-recovery-contract-draft.md) · [Combined candidate and digests](public-inquiry-contract-draft.md) | The current locked files still match `709936c`. After exact approval, apply the reviewed revisions and verify Phase P4 before starting P5 implementation. |
| 2026-12-05 | P0.2 and P2.2 regression at `1729234` | `teamseed-acceptance-grants` and disposable migration-failure and export projects | `sh tests/acceptance/compose-lifecycle.sh` verified retained data, fixture replay, and a migration failure that rolled back and prevented startup. `sh tests/acceptance/export-recovery.sh` passed all 3 cases using the current app and a library over 2 MiB. Verified exact bytes across the live HTTP download, complete MCP response, restart, and artifact restore. | Repeat release migration and publication-linked export proofs in P7 and P9. |
| 2026-12-05 | P4.1 regression at `af3ffb8` | `teamseed-acceptance-grants` and fresh `teamseed-p4-invitation-regression` | Before the fix, revocation with the contracted revision returned `503`, and the former form payload returned `422`. Now the operator can resume the invitations tab after sign-in, copy the link returned by issuance, revoke using the locked revision input, and replay the same receipt. Passed 42 Playwright cases with 8 profile or isolated-mutation skips, 14 live HTTP/MCP cases with the dedicated export recovery case skipped, 13 unit tests, and 11 package integration tests. | Further P4 implementation depends on the exact pending contract approval. |
| 2026-12-05 | P4.2 · upstream source evidence | Read-only Platfolio reference checkout `91f2cac` | Checked the stable identity keys and team roles, owner-scoped commerce contracts, sandbox seller settlement test, and planned public contribution feed. [Source evidence](membership-projection-contract-draft.md#platfolio-source-evidence) | Confirm deployed issuer, authorized feed access, source mapping version, and employee provisioning during integration. Local acceptance can use deterministic fixtures once the contract is approved. |
| 2026-12-05 | P4.1 regression at `1bd1910` | Fresh `teamseed-p4-authority-regression` · desktop and mobile Chromium | Before the fix, an Authority link with `participantId` returned to Work Home after sign-in on both profiles. Now it preserves the selected participant and the operator can filter, clear the filter, and revoke the exact scoped grant. Passed 44 Playwright cases with 8 profile or isolated-mutation skips. The two dedicated desktop authority and broker checks passed separately. Passed 14 live HTTP/MCP cases with the dedicated export recovery case skipped, 13 unit tests, and 11 package integration tests. | Keep the supplemented desktop mutation case in the separate admin run. |
| 2026-12-05 | P4.2 and P4.4 · exact review commit `fc3e81d` | Isolated local review branch | The three patches plus the common version bump to `0.4.0-draft` are pinned in a commit changing only the contracts. Verified digests, existing route and authorization boundaries, MCP bindings, and inquiry and recovery payload checks. [Candidate and digests](public-inquiry-contract-draft.md#exact-revision) | The effective lock still points to `709936c`. Obtain exact approval for the candidate before updating the lock or implementing these additions. |
| 2026-12-05 | P4.2 and P4.4 · lock at `dda8dd9` | Local implementation branch | The maintainer approved `fc3e81da160f8b120dcb04e7c365942e08b18ce3`. The contract checker matched the three locked files against that exact Git revision. | Implement source projections and duplicate-account recovery before inquiry delivery. |
| 2026-12-05 | P4.2 · `f60d99e` | Fresh `teamseed-p4-acceptance` and `teamseed-p4-recovery` · desktop and mobile Chromium | Passed 47 Playwright cases and both dedicated authority and broker checks. Nine profile or isolated mutations were skipped in the standard run. Passed 14 live HTTP/MCP cases with the dedicated export recovery case skipped, 16 unit tests, and 13 package integration tests. The recovery proof exercised both providers with fresh authentication and preserved both participants after a recorded disposition. Fixture projection tests verified dated supplier totals after a delayed attempt, separate organization role evidence, and employee-source membership. [Broker freshness handling](https://github.com/keycloak/keycloak/blob/26.7.2/services/src/main/java/org/keycloak/broker/oidc/OIDCIdentityProvider.java) | Connect production source feeds and the binding level mapping when available. Recovery can inspect ballot record presence after P6 supplies the ballot data. Continue public inquiry delivery. |
| 2026-12-05 | P4.4 · `75dd0cf` | `teamseed-p4-inquiries` · desktop and mobile Chromium, PostgreSQL, Keycloak, and live Mailpit | Passed 51 browser cases with 9 profile or isolated-mutation skips, 16 live HTTP/MCP cases with 2 dedicated cases skipped, 17 unit tests, and 14 package integration tests. Browser tests downloaded a byte-identical prospectus and replayed one saved contact receipt after an interrupted response. The separate Mailpit outage run proved the API accepted the inquiry while mail was stopped and the worker delivered the same reference once mail came back. Browser proof, rate limiting, private cache directives, and MCP exclusion passed. [Inquiry verification](local-development.md#verify-public-inquiries) | Continue P5.1. Inquiry delivery uses local mailboxes, while investor invitations and admission use the checked P4.1 flow. |
| 2026-12-05 | P5.1 · `3f0e498` | Fresh `teamseed-p5-verification` · desktop and mobile Chromium, live HTTP and MCP, PostgreSQL and Keycloak | Passed 55 Playwright cases with 11 profile or dedicated-mutation skips, 16 live HTTP/MCP cases with 2 dedicated cases skipped, 17 unit tests, and 15 package integration tests. The tests showed one possible winner for concurrent candidate replacements, a stale-base conflict, a stable agent-to-sponsor review link, identical proposal data over HTTP and MCP, draft text hidden from an unrelated member, resubmission of a distinct exact edition, and a 14-record filtered proposal list spanning two pages. [Proposal workflows](design-index.md#proposal-and-deliberation) | Candidate history in the review UI, the comparison against returned wording, and a resumable explicit rebase are part of the proposed contract revision. P5.2 remains open. |
