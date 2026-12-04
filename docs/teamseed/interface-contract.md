# Teamseed interface overview

[OpenAPI](../openapi.yaml) · [MCP tool catalog](../mcp.yaml) · [Sitemap](../sitemap.yaml)

The three YAML drafts define the proposed contract. Human approval of their exact revision establishes the implementation baseline. The [design](../design.md) and [workflows](../workflows.md) describe the experience that the contracts support.

## Shared records and lifecycle

Documents have stable identities and immutable editions. Proposals point to a base and a candidate. Arguments cite the candidate they discuss. Ballots pin the candidate and policy. Decisions record the outcome and, when applicable, the binding edition and effective date. A public edition is a separately approved projection, with a durable public address.

Strategy editions define measure targets. The measure view resolves its current target from the effective edition. Each observation stores its original target and strategy edition based on when the value was observed.

Humans and agents can follow the same authorized relationships between objectives, bylaws, strategies, measures, and actions. The HTTP and MCP contracts share schemas and operation IDs. Authentication identifies the participant. Current grants, membership, representation, and record policy determine authority.

## Consistency and errors

The HTTP contract defines typed bodies, opaque IDs and cursors, UTC timestamps, and sanitized problem responses. A hidden record and a missing record return the same unavailable response. Writes check the expected revision or candidate and accept one idempotency key per intent. Use the same key to reconcile an uncertain write. A stale draft remains available for comparison with the new governing version. [OpenAPI policy and schemas](../openapi.yaml)

## MCP command language

An authorized agent can search, cite exact editions, prepare an attributed draft or progress update, and give a human the review link. Human participation, formal decisions, publishing, and grants have dedicated browser flows. Bindings in the catalog show how each tool maps to its API operation and UI route. The MCP endpoint authenticates the agent for its own resource and applies current Teamseed policy. [MCP tool catalog](../mcp.yaml)

### Supplier onboarding example

1. Call `teamseed_search_knowledge` with `{"query":"supplier onboarding","types":["strategy"]}`.
2. Call `teamseed_get_document` with the returned document ID. Cite the edition identified by `effectiveVersion`. To reopen an exact citation, read its resource URI or call `teamseed_get_document_version`.
3. Draft a candidate with `teamseed_draft_version`, passing the effective version as the base. Pass the candidate ID and an idempotency key to `teamseed_draft_proposal`.
4. Send the returned `reviewPath` to an authorized human. Later, read the recorded decision and the current effective version before applying revised direction.
