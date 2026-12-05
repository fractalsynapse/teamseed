# UI parity contract changes for review

**For maintainer approval** · Candidate `0.9.0-draft` · Based on approved revision `35dc118369dfb5dc8523ef17db26fbe666d21088`

The draft covers the Measures strategy picker, reporting sources and target results, the workspace unread count, and named lookups in governance and administration. It changes the contracts for existing pages. [Design index and mockup links](design-index.md#measures-strategy-picker-and-status) · [Current lock](contract-lock.json)

## Sitemap, API and MCP bindings

All new HTTP operations are read-only and use the existing `/api/v1` prefix.

| Site surface | Proposed HTTP change | Proposed MCP change |
| --- | --- | --- |
| [Measures](design-index.md#measures) | `GET /api/v1/progress/strategy-options` · `listMeasureStrategyOptions` · Returns strategy IDs and titles under `progress:read`. `listMeasures` supplies the same title with each row and applies `strategyId` before paging. | `teamseed_list_measure_strategies` binds the new read with the same scope, options, and result. |
| [Measure detail](design-index.md#measure), [Strategy progress](design-index.md#strategy-progress), and [Propose revision](design-index.md#document-revision) | `createMeasure` accepts an optional reporting source label. `createDocumentVersion` accepts a comparison on each structured measure target. The `Measure` and `Observation` schemas project current and historical data through their existing operations. | `teamseed_create_measure` and `teamseed_draft_version` use the same write fields. Existing measure, progress, and observation reads use the updated schemas, including exact edition and observation resources. |
| [Workspace header and Notices](design-index.md#workspace-notice-count) | `GET /api/v1/me` · `getSession` · Requires `unreadNoticeCount` on its signed-in success response. | Browser session only. |
| [Proposals](design-index.md#proposals) | `GET /api/v1/proposals/document-options` · `listProposalDocumentOptions` · `proposals:read`. | Browser session only. |
| [Decisions](design-index.md#decisions) | `GET /api/v1/decisions/document-options` · `listDecisionDocumentOptions` · `decisions:read`. | Browser session only. |
| [Authority](design-index.md#admin-authority) | `GET /api/v1/admin/authority-grants/participant-options` · `listAuthorityParticipantOptions` · `authority:admin` with required `purpose=filter\|grant`. | Browser session only. |
| [Membership detail](design-index.md#admin-member) | `GET /api/v1/admin/memberships/{membershipId}/representative-options` · `listRepresentativeOptions` · `membership:admin` within the selected membership. | Browser session only. |

The patch adds five HTTP operations and one MCP tool. It keeps the existing browser paths and exact resource URIs, including `teamseed://measures/{measureId}/observations/{observationId}`. [Sitemap bindings](sitemap.yaml) · [HTTP contract](openapi.yaml) · [MCP catalog](mcp.yaml)

## Measures picker and named lookups

The Measures picker starts at **All strategies** and has a separate, paged choice list. Every authorized strategy is eligible, including a strategy with no measures. The page can resolve a selected title directly by ID even when the strategy is outside the current choices page. Selecting a strategy sets `strategyId` and clears the measure cursor. **Clear filter** restores all measures.

Every lookup returns `{items, nextCursor}`. Document and strategy items contain `id` and `title`. Participant items contain `id` and `displayName`. Search matches a case-insensitive substring of the visible name. Results are ordered by normalized name and then ID. Page size defaults to 30 and can be set from 1 to 100. Exact ID mode returns one item and a null cursor. Combining it with search or paging returns `400 invalid_request`. Hidden and unknown exact IDs share a generic `404`.

- **Proposals and Decisions** show distinct documents with visible records across all pages and applicable stages. An exact lookup can also resolve an authorized document in a direct link whose results are empty. The selected document ID goes to the existing list operation.
- **Authority** in filter mode lists people with visible current or revoked grants. Grant mode lists eligible active people. Creating a grant rechecks recipient eligibility and the operator’s current authority to delegate the requested scope and capabilities.
- **Membership detail** lists people with a current verified role from the membership’s designated organization source and excludes people with an active representation. An inactive or individual membership has an empty options list. An unavailable verification source returns `503`. The write rechecks eligibility. A visible stale choice returns `409 transition_conflict`.

## Reporting sources and target comparisons

`createMeasure` and `teamseed_create_measure` accept optional `reportingSourceLabel`, for example “Operations reporting.” The label is trimmed and stored on the measure registration. It is immutable and describes the designated system. The authenticated recording principal supplies each observation’s `actorId` through the existing authority checks. Observation submission accepts the reported value, observed time, and evidence. The server captures the label for historical reads.

The strategy edition owns the target amount and its comparison together. The browser and `teamseed_draft_version` send the same field on each `measureTargetChanges` entry. For example, this entry sets an inclusive maximum of 10 in the measure’s registered unit.

```yaml
measureTargetChanges:
  - measureId: measure_supplier_review_duration
    target: "10"
    comparison: at_most
```

| `comparison` | Meets the target when | Result otherwise |
| --- | --- | --- |
| `at_most` | Value ≤ target | `above_target` |
| `at_least` | Value ≥ target | `below_target` |
| `equal_to` | Value = target | `outside_target` |

A result that meets its comparison is `within_target`. Use exact decimal arithmetic in the registered unit. An amount-only change inherits the base comparison when available. A new or changed amount without an explicit or inherited comparison returns `422 invalid_input`. An unchanged legacy target can carry forward without a comparison. A comparison-only edit is a reviewable candidate change. Readers, review comparisons, and new workspace exports show the structured fact. Authors reconcile any directional wording in the same candidate.

- **Current** · `Measure` adds `strategyTitle`, `reportingSourceLabel`, `targetComparison`, and `comparisonStatus`. Compare the latest visible observation against the strategy edition in force at read time. The fallback order is `awaiting_target`, `awaiting_observation`, then `comparison_unavailable` for a missing comparator or incompatible unit.
- **Historical** · `Observation` adds `targetComparisonAtObservation`, `targetResultAtObservation`, and `reportingSourceLabelAtObservation`. They are saved along with the target and strategy edition that governed at `observedAt`. Exact reads and equivalent retries return that evidence. Legacy fields with no saved value are null.

For supplier onboarding, suppose v3 sets **at most 15 days** and a 12-day observation is recorded against it. It remains **within target** in that observation’s exact record. When v4 takes effect with **at most 10 days**, the Measures page shows **above target** for the same latest observation against v4. A late report observed before v4 took effect uses v3 even when it is recorded after v4. A report observed at the effective instant uses v4. [Reporting workflow](workflows.md#report-measures-and-updates-from-connected-systems) · [Late observation mockup](mockups/work/progress/measures/measure_supplier_review_duration/late-observation.png)

## Workspace unread count

The session response requires `unreadNoticeCount` as a nonnegative integer. Count all distinct delivered, unread notices the participant can currently see in the workspace, with the same enabled-topic and target access rules as the notices list. Count before paging. An empty inbox or a disabled notices feature returns zero. An unavailable count returns `503`. A positive count appears beside **Notices** and in its accessible name. The header refreshes after a successful mark-read or preference save and on subsequent session reads.

## Compatibility and approval

The retained record IDs, observation evidence, exact editions, and saved export bytes carry forward. Legacy reporting-source or comparison values that were never recorded stay unknown. The proposed registration label is descriptive, and changing it later would need a separate write contract.

The expanded response objects can fail strict 0.8 client validation. The conditional comparator requirement can also reject an older authoring request for a new or changed target. This draft proposes a coordinated update of the bundled local web, API, MCP, and clients on one revision. If an independently released 0.8 client needs support, review a versioned endpoint or explicit legacy alias with a migration window before rollout. Rehearse local rollback with a pre-upgrade data snapshot before treating the upgrade as ready. [Contract compatibility policy](sitemap.yaml#L21)

Approval of this patch is the decision to prepare the three-file candidate. The effective lock requires maintainer approval of the exact Git revision that contains it.

## Exact revision and validation

[Exact three-file patch](ui-parity-contract.patch) · SHA-256 `51788e27f92ed4fa222e531c90855d06ec2007c57ec8dcfbb15eee4688560266`

| Contract | Candidate SHA-256 |
| --- | --- |
| `docs/sitemap.yaml` | `ced1c7f4a86b5765beac1b5af85a1b6fcab60a5edf37f3426be51aa9d06255db` |
| `docs/openapi.yaml` | `a46aaf922e7698ef0b8708b48c3b6b0da692df21b6fdd2f2366e89f96b5352a2` |
| `docs/mcp.yaml` | `d699b31514615e1a8627882b49d96b863d9402cb706423b8e4e1cdf9bc624c2f` |

The patch passes Git’s applicability check against the locked files. The repository contract loader and validators compiled 197 OpenAPI component schemas, 110 HTTP operations, 27 MCP tool input and output pairs, and five MCP resource schemas in an isolated copy. Sample payloads exercised the new fields, browser-only bindings, historical results, and rejected inputs. Live acceptance belongs to the implementation revision. [OpenAPI 3.1.1](https://spec.openapis.org/oas/v3.1.1.html) · [MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) · [MCP resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources)
