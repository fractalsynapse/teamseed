# Teamseed interface contract

[Design overview](README.md) · [Site map](site-map.md) · [Design language](design-language.md)

**Review draft.** HTTP and MCP expose the same records, visibility, and authorization rules. The tables specify the proposed first interfaces. Names and fields describe the contract for review. Deployment details and persistence design follow approval.

## Shared records and lifecycle

| Record | Fields the interfaces share |
| --- | --- |
| Document | `id`, `type` (purpose, objective, bylaw, strategy, policy, guide, report), `title`, `effectiveVersionId` (nullable), `visibility`. |
| Document version | `id`, `documentId`, `number`, `parentVersionId`, `title`, `bodyMarkdown`, `summary`, typed `links`, `authorId`, `createdAt`. Version IDs are immutable. |
| Link | `relation` (`serves_objective`, `governed_by`, `measured_by`, `implemented_by`) and a target `id` and `type`. Include `versionId` when the link cites a particular edition. Each read filters related records by the caller’s access. |
| Proposal | `id`, `documentId`, `baseVersionId` (nullable for a new document), `candidateVersionId`, `title`, `rationale`, `state` (`draft`, `deliberation`, `voting`, `decided`), `createdBy`, optional `ballotId` and `decisionId`. |
| Argument | `id`, `proposalId`, `candidateVersionId`, `position` (`support` or `oppose`), `title`, `bodyMarkdown`, `evidence` (authorized links), `authorId`, `createdAt`. |
| Ballot | `id`, `proposalId`, `candidateVersionId`, `policyVersionId`, `opensAt`, `closesAt`, `state` (`scheduled`, `open`, `closed`, `finalized`). Authorized human viewers receive their own eligibility, available choices, and a policy explanation. |
| Decision | `id`, `proposalId`, `ballotId`, `policyVersionId`, `outcome` (`adopted`, `rejected`, `no_quorum`), `decidedAt`, `effectiveAt`, `adoptedVersionId`. Return tallies only to the permitted audience. Unadopted candidates have neither an effective date nor an adopted version. |
| Publication | `slug`, `publishedAt`, the source (`documentId` and `versionId`, or `decisionId`), and the approved public rendering and links. Publication is a separate transition. |
| Measure and action | Each has an `id`, `title`, and strategy link. Measures carry target, unit, observed values, and observation dates. Actions carry an owner, state, due date, and evidence links. |

A draft can advance to deliberation, an open ballot, and a recorded decision. A candidate change creates a fresh version. During deliberation, arguments remain attached to the version they address. Opening a ballot locks the candidate, eligibility and weighting inputs, and policy version. A change after that requires a fresh ballot under the applicable procedure. Record a decision even when no revision is adopted, including when quorum fails. Apply an adopted revision at its effective time. The publish operation checks whether a revision is both eligible for publication and effective. Keep historical version citations stable within their visibility rules.

The ballot policy calculates voter weight within each eligible class and determines how class results combine. It also controls vote choices, quorum, multiple-class eligibility, tally visibility, and when an adopted version takes effect. The production values remain a governance decision. The first comparison and ballot screens use the sandbox fixture.

## HTTP API

The proposed Hono base path is `/api/v1`. The table omits this prefix. Use JSON request and response bodies. The public endpoints return publication views only. Workspace routes authorize the authenticated actor on every request. Search, related records, and history follow the same visibility rules.

### Identity and official knowledge

| Method and path | Inputs | Result |
| --- | --- | --- |
| `GET /me` | Current authenticated principal. | Account and membership state, visible chambers, and helpful next actions. |
| `GET /public/records` | Optional `q`, `type`, `cursor`. | Page of published summaries. |
| `GET /public/records/{slug}` | Optional `versionId` for a versioned document. | Current or specified public edition, or published decision, and public links. |
| `GET /documents` | Optional `q`, `type`, `cursor`. | Page of eligible document summaries, effective version references, and permalinks. |
| `POST /documents` | `type`, `title`. | New document identity for a record with no effective version yet. Authorized editors only. |
| `GET /documents/{id}` | Document ID. | Metadata, effective version or explicit empty state, visible links, and permitted actions. |
| `GET /documents/{id}/versions` | Optional `cursor`. | Page of versions visible to the actor. |
| `GET /documents/{id}/versions/{versionId}` | Both IDs. | Exact version, effective status, and available adoption reference. |
| `POST /documents/{id}/versions` | `baseVersionId` (nullable on first version), `title`, `bodyMarkdown`, `summary`, `links`. | New immutable candidate with author and permalink. |

### Proposals, votes, and publication

| Method and path | Inputs | Result |
| --- | --- | --- |
| `GET /proposals` | Optional `state`, `documentId`, `cursor`. | Page of authorized proposal summaries. |
| `POST /proposals` | `documentId`, `baseVersionId`, `candidateVersionId`, `title`, `rationale`. | Draft proposal and human review link. |
| `GET /proposals/{id}` | Proposal ID. | Proposal, candidate comparison, and visible ballot or decision reference. |
| `POST /proposals/{id}/candidate` | `expectedCandidateVersionId`, `candidateVersionId`, `rationale`. | Revised draft or deliberation candidate. Earlier versions and arguments remain citable. |
| `POST /proposals/{id}/deliberation` | `candidateVersionId` expected by the reviewer. | Authorized transition into deliberation. |
| `GET /proposals/{id}/arguments` | Optional `candidateVersionId`, `cursor`. | Page of visible arguments. Defaults to the current candidate. |
| `POST /proposals/{id}/arguments` | `candidateVersionId`, `position`, `title`, `bodyMarkdown`, `evidence`. | Attributed argument on the specified open candidate. |
| `GET /chambers` | Current actor. | Visible chamber summaries and the actor’s membership states. |
| `GET /chambers/{id}` | Chamber ID. | Chamber detail, visible activity, and roster where authorized. |
| `GET /ballots` | Optional `state`, `cursor`. | Page of ballots visible to the actor. |
| `POST /proposals/{id}/ballot` | `candidateVersionId`, `policyVersionId`, `opensAt`, `closesAt`. | Authorized ballot and frozen policy reference. |
| `GET /ballots/{id}` | Ballot ID. | Exact candidate, voting rule, and the human voter’s permitted participation slots. |
| `POST /ballots/{id}/cast` | `participationId`, `candidateVersionId`, `choice`. | Receipt for a valid human vote. The participation ID is issued for that ballot and voter. |
| `POST /ballots/{id}/finalize` | Ballot ID. | After close, evaluate the frozen inputs and create one decision. Authorized governance operator only. |
| `GET /decisions` | Optional `documentId`, `cursor`. | Page of visible outcomes. |
| `GET /decisions/{id}` | Decision ID. | Outcome, applicable policy, authorized tally, and adopted version when applicable. |
| `POST /documents/{id}/publications` | `versionId`, `slug`. | Approved public permalink for the effective version. Authorized publisher only. |
| `POST /decisions/{id}/publications` | `slug`. | Approved public outcome and permitted tally fields. Authorized publisher only. |

### Progress

| Method and path | Inputs | Result |
| --- | --- | --- |
| `GET /measures` and `GET /actions` | Optional `strategyId`, `cursor`. | Pages of visible measures and actions. |
| `GET /measures/{id}` and `GET /actions/{id}` | Record ID. | Detail with its governing strategy and visible evidence. |
| `POST /measures/{id}/observations` | `value`, `observedAt`, `evidence`. | Attributed observation in the measure’s defined unit. |
| `POST /actions/{id}/updates` | `state`, `note`, `evidence`. | Attributed progress update. |

Measure and action creation and administration are part of the progress increment. The endpoints above cover the public and participant workflows in the current design. Membership administration and policy editing contracts follow confirmation of who has those powers.

### Consistency and errors

Lists return `{ items, nextCursor }`. Use opaque string IDs and UTC timestamps on the wire. Workspace permalinks and version IDs may appear in any interface when the actor has access.

All write operations accept an `Idempotency-Key` header. Retrying the same command and input under the same actor returns the original result. Reusing a key with different input is a conflict. Server-side state transitions verify the expected base or candidate in the same operation that records the change. When creating a draft, the expected base is the effective version. Multiple candidates may branch from the same base. Review and ballot transitions check that the base is still current and the proposal points to the expected candidate. A cast checks the ballot’s frozen candidate and that participation slot’s voting state. Ballot finalization is unique per ballot. Applying a decision checks its expected predecessor to avoid replacing a newer effective version.

HTTP errors use `{ code, message, details? }`. The principal receives only details it is entitled to see. Return `401 unauthenticated`, `403 not_authorized` (visible record, prohibited action), `404 not_found` (missing or invisible record), `409 version_conflict`, `409 transition_conflict` (including a closed ballot), or `422 invalid_input` as appropriate. A stale base response directs the caller to read the new effective version and reconcile the edit. The application checks votes and publication authority independently of authentication.

## MCP command language

The proposed endpoint is `/mcp` over Streamable HTTP. Use named tools with JSON Schema inputs and structured results. Use resources for direct citations to specific versions and decisions. Documents and arguments are context for an agent to read. Tool authorization comes from the configured grant and Teamseed policy. [MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) · [Resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources)

| Tool | Arguments | Structured result and grant |
| --- | --- | --- |
| `teamseed_search_knowledge` | `query`, optional `types`, `cursor`. | Matching document summaries, citation links, and cursor. Read grant. |
| `teamseed_get_document` | `documentId`, optional `versionId`. | Effective or exact version, citation URI, and visible typed links. Read grant. |
| `teamseed_list_proposals` | Optional `state`, `documentId`, `cursor`. | Authorized proposal summaries and related candidate links. Read grant. |
| `teamseed_get_proposal` | `proposalId`. | Candidate, comparison, state, and authorized ballot or decision link. Read grant. |
| `teamseed_list_arguments` | `proposalId`, optional `candidateVersionId`, `cursor`. | Candidate-specific support and opposition. Read grant. |
| `teamseed_get_decision` | `decisionId`. | Authorized outcome, adopted version where applicable, and citation link. Read grant. |
| `teamseed_draft_document` | `type`, `title`, `idempotencyKey`. | Document ID without an effective version. Delegated draft grant. |
| `teamseed_draft_version` | `documentId`, `baseVersionId`, `title`, `bodyMarkdown`, `summary`, `links`, `idempotencyKey`. | Candidate ID, draft status, permalink. Delegated draft grant. |
| `teamseed_draft_proposal` | `documentId`, `baseVersionId`, `candidateVersionId`, `title`, `rationale`, `idempotencyKey`. | Proposal ID, draft status, and human review link. Delegated draft grant. |
| `teamseed_revise_draft_proposal` | `proposalId`, `expectedCandidateVersionId`, `candidateVersionId`, `rationale`, `idempotencyKey`. | Updated candidate on an authorized draft and human review link. Delegated draft grant. |
| `teamseed_get_progress` | `strategyId`, optional `cursor`. | Visible measures, actions, and strategy citation. Read grant in the progress increment. |
| `teamseed_record_observation` | `measureId`, `value`, `observedAt`, `evidence`, `idempotencyKey`. | Attributed observation with its measure and strategy reference. Scoped progress grant in the progress increment. |
| `teamseed_update_action` | `actionId`, `state`, `note`, `evidence`, `idempotencyKey`. | Attributed progress update on an authorized action. Scoped progress grant in the progress increment. |

Each tool uses a JSON object for its input and output. Use strings for IDs and idempotency keys. Types, states, and positions use the declared enum values in the shared records. For example, the read command's discovery entry would include:

```json
{
  "name": "teamseed_get_document",
  "description": "Get the effective or specified version of an authorized Teamseed document.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "documentId": { "type": "string" },
      "versionId": { "type": "string" }
    },
    "required": ["documentId"],
    "additionalProperties": false
  }
}
```

Expose resource templates `teamseed://documents/{documentId}/versions/{versionId}` and `teamseed://decisions/{decisionId}` with the same access checks as their HTTP counterparts. The result of each write identifies its draft status. The audit trail attributes the agent and its approving or delegating principal where applicable. Agents hand off debate submission, ballots, finalization, and publication to authorized humans through workspace links. Use the same domain error codes in MCP tool error results. A read grant conveys access only to its configured scope. An HTTP MCP token must be issued for the intended resource and validated at the MCP boundary. The matching discovery flow and representative target clients still need integration verification. [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

### Example interaction

1. Call `teamseed_search_knowledge` with `{"query":"supplier onboarding","types":["strategy"]}`.
2. Call `teamseed_get_document` with `{"documentId":"doc_supplier_onboarding"}`. The fixture yields effective version `ver_supplier_onboarding_3` and its citation URI.
3. For a proposed change, call `teamseed_draft_version` with that version as the base. Pass the returned candidate ID to `teamseed_draft_proposal`. These are draft operations.
4. Open the returned workspace link, `/work/governance/proposals/pr_supplier_onboarding` in the fixture, for human review and participation.
5. After the vote, retrieve the decision and check the effective version before applying the revised strategy to a task. A future effective date means the current version still governs.
