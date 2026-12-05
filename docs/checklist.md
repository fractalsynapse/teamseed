# Teamseed implementation checklist

Track implementation against the [phased plan](plan.md). Each task ID matches a plan item with its acceptance detail. Use the [design index](design-index.md) to find the workflow, pages, mockups, and bindings under test. Use the [contract lock](contract-lock.json) to identify the approved baseline for the work.

## Resume here

| Field | Current state |
| --- | --- |
| Next task | **P0.1** when implementation begins |
| Last verified implementation revision | Pending |
| Active branch or worktree | Pending |
| Compose project and fixture | Pending |
| Blocker or approval in progress | None for P0. Later decisions are listed in the plan. |

At the start of a session, read the latest handoff and confirm the branch, effective lock, and Compose project. Before pausing, update the next task, revision, environment, and blocker above. Link evidence in the log below. For unfinished work, include the exact next command or step and any retained containers or volumes needed to reproduce it. Keep credentials within the local secret configuration.

A checked task means its acceptance is verified against the recorded revision and environment. Seeded, simulated, and exercised outcomes each get their own evidence. Leave a blocked or partially verified task unchecked and record the outstanding evidence. Reopen a checked task if a later change invalidates its evidence. Apply the [slice delivery sequence](plan.md#how-to-deliver-a-slice) for each implementation increment.

## P0 · Compose and contract foundation

[Plan for P0](plan.md#p0--compose-and-contract-foundation)

- [ ] **P0.1** Confirm the locked baseline, scaffolding, primary references, and role/version fixture manifest.
- [ ] **P0.2** Verify default `compose.yaml` startup, PostgreSQL 18 and Keycloak readiness, fixture and migration retries, and retained data on restart.
- [ ] **P0.3** Verify pinned dependencies and assembled Cordis, Astro React, Hono, and MCP routing, readiness, and disposal.
- [ ] **P0.4** Establish package specs and shared contract checks, the acceptance harness, and real database and credential-boundary tests.

## P1 · Linked books and exact editions

[Plan for P1](plan.md#p1--linked-books-and-exact-editions)

- [ ] **P1.1** Implement immutable editions, effective reads, and the shared workspace and book reader.
- [ ] **P1.2** Verify large paged shelves, current and exact OGSM links, goal criteria, and audience-filtered traversal.
- [ ] **P1.3** Verify new documents, revision, full text, comparison, version history, and shared target and citation behavior across browser, API, and MCP.

## P2 · Export approved workspace knowledge

[Plan for P2](plan.md#p2--export-approved-workspace-knowledge)

- [ ] **P2.1** Verify header Export, eligible edition selection, and one immutable snapshot through the API and MCP.
- [ ] **P2.2** Verify a large complete MCP read, streamed download, lifetime retention, restore, equivalent replay, revocation, and checksum parity.

## P3 · Public site, sign-in, and workspace navigation

[Plan for P3](plan.md#p3--public-site-sign-in-and-workspace-navigation)

- [ ] **P3.1** Verify the reviewed corporate pages and public fallback, Platfolio links, benefit objectives, and public calls to action.
- [ ] **P3.2** Verify themed native Keycloak screens, recovery, local broker login, signed-in home redirect, and authorized continuation.
- [ ] **P3.3** Verify Work Home, team, search, account, and identity linking and unlinking with current visibility.

## P4 · Membership, representation, agent access, and inquiries

[Plan for P4](plan.md#p4--membership-representation-agent-access-and-inquiries)

- [ ] **P4.1** Verify account membership, invitation and admission, administration, representation, authority, and identity-connection views.
- [ ] **P4.2** Record approved membership and identity projections and verify them with local activity and provisioning fixtures. Record evidence from real upstream sources when available.
- [ ] **P4.3** Verify scoped agent grants, credentials, brief links, and effective revocation.
- [ ] **P4.4** Record approved inquiry contracts and verify contact, investor entry, downloadable prospectus, receipts, and local delivery and retry.

## P5 · Proposals, agent handoff, and deliberation

[Plan for P5](plan.md#p5--proposals-agent-handoff-and-deliberation)

- [ ] **P5.1** Verify paged proposal views, exact agent-to-human handoff, document comparison and full view, revision, review, and submission.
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
