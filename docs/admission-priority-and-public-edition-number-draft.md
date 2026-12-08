# Admission priority and public edition number

> **Historical review record.** The admission and public edition proposal was approved in revision `697f9a849d05492d5f83a91e9a04a4f668352c36`. See the [current contract lock](contract-lock.json) for the operative version.

**Candidate `0.11.0-draft`** · Based on approved revision `83a55ec8effabe1a16093c062c7607b185c6dad5`. [Active lock](contract-lock.json) · [Exact patch](admission-priority-and-public-edition-number.patch)

## Pending investor admission

An operator with `membership:admin` sees **Investor admission to review** above the administrative destinations when the workspace has a pending investor admission. The card identifies the holder and links **Review membership** to the exact membership record. The page requests `GET /api/v1/admin/memberships?class=investor&state=pending&order=oldest_pending&limit=1`. The oldest known pending date comes first, followed by undated records. Stable membership ID breaks ties. This adds the existing operation to the Administration page binding. Empty results, unavailable results, and operators without the capability leave the destination grid available. [Administration mockup](mockups/archive/combined-release/work/admin/index.png) · [Membership workflow](workflows.md#find-administrative-work)

The mockup says **Authorized decision on file**. This candidate uses **Pending admission** because the membership record establishes a request awaiting review. The existing admission action remains on the membership record. A separate proof of an admission decision would need its own source and approval.

The filter combination is required for the new ordering, with HTTP 400 for other combinations. Existing callers keep their order. Cursors are bound to the order and filters. The authorized list adds a required `holderDisplayName` to each item. It uses the organization name for an organization or the registered name for an individual, with the existing holder identifier as a fallback. The page exposes no extra applicant fields. The operation remains browser-only.

## Public edition number

The public book cards, current reader, exact reader, and publication preview display **Edition N** using `editionNumber` from the matching source document version. Exact citations display the same ordinal and keep their existing exact addresses. The field is a required positive integer or null in `PublicEdition`, `PublicEditionSummary`, and `ProspectiveEdition`. Decisions use null. Older documents with an irrecoverable source ordinal also use null and omit the visible label. Publishing v4 leaves v3's ordinal and citation intact. A withdrawal changes visibility under the existing rules. [Exact reader mockup](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-edition-v3.png) · [Publication preview](design-index.md#publication-preview)

The approved public projection supplies the number in the preview and subsequent public reads. Retained legacy rows can backfill by their exact stored source version under the existing publication visibility rules. Publication metadata remains independent of the number, including the publication timestamp and slug. The workspace document version and existing MCP document resources already expose `number`. No tool or resource template changes shape.

## Review cases

| Scenario | Expected result |
| --- | --- |
| Two pending investor holdings have different dates or share a date. | The oldest dated holding appears first, with the stable ID tie-breaker and the exact membership link. |
| An operator lacks membership authority, or the queue is empty or unavailable. | The authorized destinations remain available. No pending holder name appears. |
| A pending investor holding moves to active, declined, or revoked. | It leaves the priority queue. The admission transition continues through the existing membership review. |
| Supplier onboarding v4 is published while v3 remains public. | Current reads show Edition 4. The v3 exact link and citation show Edition 3. |
| A decision is previewed or published independently. | The response has a null edition number and the reader omits the label. |
| Readers reopen an earlier edition after the current publication is withdrawn. | Each link follows its existing visibility rule and any still-public edition keeps its number. |

## Exact patch and approval

[Three-file patch](admission-priority-and-public-edition-number.patch) · SHA-256 `861a7684fd17343e474d37711e120ad64a2cc121cbd1ae5a1107df0cf4972b1f`

| Contract | Candidate SHA-256 |
| --- | --- |
| `docs/sitemap.yaml` | `0ce8d7df91cf54db445e9c58efd344a2a2ee224ed6b118793f370a8e02fa9f70` |
| `docs/openapi.yaml` | `1736da53ae6f591dc8f515f51a9899a12ccc6050c7b607b46a60f6130d83c31d` |
| `docs/mcp.yaml` | `3009fd79630a9d8ce806f317396e9b2fefacbc61b41e37b5e1df7dcf9a8ef0db` |

The patch applies cleanly to the locked files. The candidate loader compiled 110 HTTP operations, 27 MCP tools, and five resource templates. Schema checks covered required holder names, accepted edition ordinals, rejected zero and string values, and the null decision shape.

The new response fields expand closed JSON schemas. Update the bundled local clients and gateways together. If older clients need a supported overlap period, review a versioned response before release. Backfill recoverable public metadata without changing archived document bytes or saved exports. For a local rollback, retain a pre-upgrade data snapshot and restore the prior contract and application together.

Approval of this patch prepares a candidate commit for exact-revision approval under the contract lock process. The active lock remains on the baseline.
