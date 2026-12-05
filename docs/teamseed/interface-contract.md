# Teamseed interface overview

[OpenAPI](../openapi.yaml) · [MCP tool catalog](../mcp.yaml) · [Sitemap](../sitemap.yaml)

The three YAML drafts define the proposed contract. Human approval of their exact revision establishes the implementation baseline. The [design](../design.md) and [workflows](../workflows.md) describe the experience that the contracts support.

## Shared records and lifecycle

Documents have stable identities and immutable editions. Proposals point to a base and a candidate. Arguments cite the candidate they discuss. Ballots pin the candidate and policy. Decisions record the outcome and, when applicable, the binding edition and effective date. A public edition is a separately approved projection, with a durable public address.

Fractal Synapse has one voting policy document and one edition in force at a time. Ballot preparation displays that edition as read-only. On schedule or immediate open, the server verifies that the submitted `policyVersionId` matches the current edition before pinning it. If the edition changed during preparation, the operator reviews the current rule and confirms again. Finalization uses the ballot’s pinned edition. An amendment goes through a vote under the existing rule and governs new ballots from its effective time. [Voting policy mockups](../mockups/README.md#voting-policy)

Strategy editions define measure targets. The measure view resolves its current target from the effective edition. Each observation stores its original target and strategy edition based on when the value was observed.

Humans and agents can follow the same authorized relationships between objectives, bylaws, strategies, measures, and decisions. The HTTP and MCP contracts share schemas and operation IDs. Authentication identifies the participant. Current grants, membership, representation, and record policy determine authority.

## Proposed knowledge export contract

The default export is one UTF-8 Markdown file containing the full text of every approved edition in force in the caller’s export scope at a single server-chosen cutoff. Select one edition per document. Each entry includes its title, edition ID, effective date, exact citation, and related records permitted for that audience. Include strategy targets defined by the selected editions. A candidate or future-effective revision becomes eligible once it takes effect. Keep document ordering deterministic.

| Interface | Proposed behavior |
| --- | --- |
| Browser | **Export** in the signed-in header opens `/work/knowledge?view=export` with all approved documents selected. An effective strategy can open the same preview with its document selected. Show the cutoff, total count, and links to included editions. **Download Markdown** opens the exact previewed artifact. |
| API | `POST /api/v1/knowledge-exports` creates the snapshot and takes an `Idempotency-Key` header. An empty body object selects all documents in scope. Optional `documentIds` narrows the selection to the approved editions in force of those documents. The response includes `exportId`, `asOf`, `documentCount`, `filename`, `sha256`, and `downloadPath`. The client can page through `GET /api/v1/knowledge-exports/{exportId}/editions` for the exact source manifest. `GET /api/v1/knowledge-exports/{exportId}/file` returns the complete Markdown attachment. |
| MCP | `teamseed_export_knowledge` uses the same creation operation, with optional `documentIds` and the request’s `idempotencyKey`. It returns the snapshot metadata and a `teamseed://knowledge-exports/{exportId}` resource for the complete Markdown. The tool result stays compact even when the file is large. |

Require the proposed `knowledge:export` capability and apply document-level export policy to the caller’s scope. Reject a selected export if a requested document falls outside that scope. Check authorization again when listing or downloading snapshot contents. If access to any included record has been withdrawn, require a new snapshot within current permissions. A retry with the same idempotency key returns the same authorized snapshot. The public library uses the separately approved public editions available to anonymous readers.

In the Supplier onboarding example, the December 18 workspace export at 8:45 a.m. ET contains v3 and its 15-business-day target. At 9:15 a.m. the workspace export contains v4 and its 10-business-day target while the public export still includes v3. The publisher releases v4 at 10 a.m. In the withdrawal example, the book has no current public edition, so a new public export leaves it out while an authorized workspace export can still include v4. Retrying a download keeps the same cutoff and edition manifest. A new export can have a new server-chosen cutoff. [Publication and export mockups](../mockups/README.md#round-19--publication-and-export)

### Related scope change

Project issue trackers own work assignments. The contract revision for this proposal should remove the Actions list and detail, the Actions operations in Strategy progress, and the Action-specific API and MCP surfaces. Review their references in search, Home, notices, navigation, and agent grants as part of the same revision. Progress provides measures and observations for governance review. The export addition and this removal require approval of the revised sitemap, OpenAPI spec, and MCP catalog. [Contract lock](../contract-lock.json)

## Proposed progress reporting contract

The browser reads Progress, Measures, measure history, and Strategy progress. Goal updates appear on the existing document route. Grant connected systems explicit authority for the strategies, goals, and measures they report on. Use the same domain operations for API callers and MCP tools.

| Operation | HTTP | MCP |
| --- | --- | --- |
| Register or maintain a measure definition | `POST /api/v1/strategies/{strategyId}/measures` registers the title, unit, calculation and comparison direction. Proposed `PATCH /api/v1/measures/{measureId}` updates descriptive metadata with an expected revision. | Proposed `teamseed_register_measure` and `teamseed_update_measure_definition`. |
| Record an observation | `POST /api/v1/measures/{measureId}/observations` with the observed value, `observedAt`, and evidence. The server records the source and `recordedAt`. | `teamseed_record_observation` uses the same operation and effective-date rules. |
| Post or correct a progress update | Proposed `POST /api/v1/documents/{documentId}/progress-updates` accepts a goal or strategy, exact basis edition, reporting period, summary, and evidence. A correction cites the update it supersedes. | Proposed `teamseed_post_progress_update`. |
| Read reported updates | Proposed `GET /api/v1/documents/{documentId}/progress-updates` returns authorized, paged updates for one goal or strategy. A workspace feed uses the same scoped projection across documents. | Proposed `teamseed_list_progress_updates`. |

The authenticated reporting principal supplies attribution. An idempotency key protects each write from retries. Updates are evidence linked to an edition. Changes to governing wording or targets go through a strategy revision and its approval. Register a new measure identity when the unit or calculation meaning changes so historical observations remain interpretable. For a late observation, resolve the target from the edition in force on the observed date. In the example, a December 11 observation reported December 21 keeps v3’s 15-business-day target while v4 sets the current target at 10. [Progress mockups](../mockups/README.md#round-14--progress-and-reporting)

The contract candidate will update measure registration authority, add the reporting operations, and replace the retired Actions routes. Review the exact sitemap, OpenAPI, and MCP changes together before updating the lock. [Contract lock](../contract-lock.json)

## Consistency and errors

The HTTP contract defines typed bodies, opaque IDs and cursors, UTC timestamps, and sanitized problem responses. A hidden record and a missing record return the same unavailable response. Writes check the expected revision or candidate and accept one idempotency key per intent. Use the same key to reconcile an uncertain write. A stale draft remains available for comparison with the new governing version. [OpenAPI policy and schemas](../openapi.yaml)

## Proposed public inquiry handling

General inquiries submit a name, reply email, selected topic, and message. The public investor form submits a name, reply email, and optional message. The broker recovery link can preselect the account access topic through a URL parameter. Keep names, email addresses, and message text in the request body and present confirmation at the original form. Use a request key so a retry after an interrupted reply can confirm the same accepted inquiry. Validate fields server-side and confirm receipt after a durable intake record is available for routing. Preserve entries in the current form for corrected or retried submissions.

Route project questions, supplier inquiries, account access, and other correspondence to designated recipients. Route investor inquiries to the investor contact channel. Verify control of the account through the recovery process when handling an account access request. Investor follow-up may lead to a separately authorized invitation and admission. Review submission operations, delivery ownership, abuse controls, and retention when approving the contract revision. [Public inquiry mockups](../mockups/README.md#round-20--public-inquiries)

## MCP command language

An authorized agent can search, cite exact editions, prepare an attributed draft, record an observation, or use the proposed export command. Human participation, formal decisions, publishing, and grants have dedicated browser flows. Bindings in the catalog show how each tool maps to its API operation and UI route. The MCP endpoint authenticates the agent for its own resource and applies current Teamseed policy. [MCP tool catalog](../mcp.yaml)

### Supplier onboarding example

1. Call `teamseed_search_knowledge` with `{"query":"supplier onboarding","types":["strategy"]}`.
2. Call `teamseed_get_document` with the returned document ID. Cite the edition identified by `effectiveVersion`. To reopen an exact citation, read its resource URI or call `teamseed_get_document_version`.
3. Draft a candidate with `teamseed_draft_version`, passing the effective version as the base. Pass the candidate ID and an idempotency key to `teamseed_draft_proposal`.
4. Send the returned `reviewPath` to the sponsor. The handoff mockup includes the expected candidate in the browser link. On open, compare that candidate ID with the proposal’s current candidate and apply record access. If the proposal moved on, give the human an explicit choice to open the current review. [Handoff mockups](../mockups/README.md#hand-the-draft-to-a-person)
5. The sponsor sends the exact draft for review. An authorized reviewer opens deliberation. The agent reads the recorded decision and the edition in force before applying revised direction.

The locked proposal response identifies the creator and exact candidate. Audit supplies the actor and sponsor relationship for attributed writes. The handoff mockups assume the browser can resolve that relationship for an authorized reader. If the implementation needs to expose additional provenance to another client, review the contract before adding response fields. The knowledge snapshot example follows the separately proposed export contract.
