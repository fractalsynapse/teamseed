# OGSM goal contract draft

> **Historical review record.** The OGSM proposal preceded the approved goal book contracts. Their lock was recorded in revision `e0903ff`. See the [current contract lock](contract-lock.json) for the operative version.

**For review.** Goals are already in the product design. The public library mockup has a Goals shelf, and the self-hosted deployments goal has a success criterion, a parent objective, and supporting strategies. The workspace mockups also show a goal reader and a Strategies shelf filtered by goal. The generic document routes already fit those screens. What the locked contracts lack is a first-class `goal` document type, a defined strategy-to-goal link, and the shelf filters and projections that make the hierarchy usable. [Public library and readers](mockups/README.md#round-2--projects-purpose-and-governance-library) · [Workspace mockups](mockups/README.md#round-12--workspace) · [Locked document types](openapi.yaml#L2816) · [Locked link schema](openapi.yaml#L2859)

## Record model

Use ordinary versioned governance books for objectives, goals, and strategies. A goal defines the result that would advance its objective. Its supporting strategies describe how to get there. Measures continue to track a strategy’s outcomes and retain the target applicable to each observation. Bylaws and purpose keep their existing roles. [Teamseed library design](design.md#governance-library-and-book-reader) · [OGSM model](https://www.ogsm.com/en/ogsm-model)

| Book | Authored in its edition | Shown in its reader |
| --- | --- | --- |
| **Objective** | The objective’s text and its existing purpose context | Supporting goals, derived from the goals’ links to this objective |
| **Goal** | One parent objective through `serves_objective`, plus a versioned `successCriterion` | Parent objective, success criterion, and supporting strategies derived from the strategies’ links to this goal |
| **Strategy** | One parent goal through `serves_goal`, with measurable outcomes owned by the strategy edition | Parent goal and the strategy’s measures |

Save the parent link on the child edition. Compute the reverse links from it. For the initial contract, require one primary objective per goal and one primary goal per strategy, with any number of children under either. A goal or strategy can be drafted before any supporting children exist. Reparenting is a new version of the child and follows its governance workflow. A goal’s success criterion lives in the saved edition. The reader and Markdown export render it as a section, while shelf cards show only the existing title and metadata with the parent link inside the card.

### Current and exact links

- **Writing.** In `VersionInput.links`, send the existing `TargetRef` with `type: document` and the parent document ID. Supply `versionId` to pin an authorized exact edition. If it is omitted, resolve and save the visible in-force parent edition when saving the candidate. To draft against a parent candidate, supply its exact version explicitly. Reject missing, duplicate, or wrong-type primary links with `422 invalid_input`. Hidden and unknown parent references receive the same generic `404`.
- **Taking effect.** For a new goal or strategy edition to take effect, its pinned parent edition must have been adopted and taken effect by the child’s effective instant. The parent may since have a newer edition in force. Review and validate the dependency again before applying the child’s adoption so a child linked to a rejected or future parent does not become effective. [Locked effectivity rules](openapi.yaml#L72)
- **Current view.** Use the active child edition in the reader’s audience. Resolve its parent by stable document identity to the edition in force in the workspace or the current publication on the public site. Derive the children from active child editions pointing at this document. The logical parent stays the same when that parent publishes a new edition.
- **Exact view.** Follow the selected child edition’s saved parent pin. For reverse links, show the newest visible qualifying edition per child that cites this exact parent edition. In the workspace a qualifying supporting edition has taken effect, including historical editions. On the public site it has an independently readable publication. These reverse links can reflect newly available evidence. The selected edition’s text, criterion, and authored parent pin stay fixed. If the exact linked edition is hidden or withdrawn, omit the relationship for that audience.
- **Visibility.** Apply authorization before rendering names, paths, versions, child lists, or filter options. Every hop used for a filter must be visible in that audience. A goal or strategy may remain visible when a link is withheld. Its public hierarchy uses public slugs and paths. Publishing a goal or strategy supplies no public visibility to its linked books. [Read and publication policies](openapi.yaml#L25) · [Public edition workflow](workflows.md#share-or-correct-what-the-public-can-see)

## Sitemap changes

Update the existing route notes and query bindings. Use the same book layout, edition history, citation controls, and proposal workflow as other governance documents.

| Existing route | Proposed behavior | Design references |
| --- | --- | --- |
| `public-record` · `/record` | Add the Goals shelf and use `type=goal`. Keep objective and goal filters in the URL as `objectiveSlug` and `goalSlug`. Load the dependent goal options with `type=goal` and the selected `objectiveSlug`. Card titles open the current book. A parent link inside a card opens the parent book. | [Public shelf](mockups/record/index.png) · [Filtered public strategies](mockups/record/filtered-strategies.png) |
| `public-edition` and `public-version` · `/record/{slug}` and `/record/{slug}/versions/{versionId}` | Use `getPublicRecord` to render the selected book and its authorized hierarchy. Show the goal’s success criterion in the book. Give exact editions exact citations and relationship paths where authorized. | [Public objective](mockups/record/individual-ownership/published.png) · [Public goal](mockups/record/pilot-self-hosted-deployments/index.png) · [Public strategy](mockups/record/guided-self-hosted-deployment/index.png) |
| `knowledge` · `/work/knowledge` | Use `types=goal` for the Goals shelf and `objectiveId` or `goalId` for the scoped lists. Use the existing pagination, keeping the filters and return position. | [Large workspace library](mockups/work/knowledge/large-library.png) · [Strategies by goal](mockups/work/knowledge/strategies-by-goal.png) |
| `document` and `document-version` · `/work/knowledge/{documentId}` and its `/versions/{versionId}` path | Show the parent and immediate children on the current or exact reader, including the versioned criterion on a goal. | [Workspace goal](mockups/work/knowledge/doc_improve_supplier_participation/index.png) · [Document edition](design-index.md#document-version) |
| `document-new`, `document-revision`, and `proposal-review` | Offer Goal in the type picker. Show one objective picker on a goal and one goal picker on a strategy. Use the shared document list to populate these fields. Present changes to the criterion or parent in the comparison so reviewers can see them before voting. Add `listDocuments` to the new document and revision route operations for the parent pickers. | [Knowledge and authoring](design-index.md#knowledge-and-authoring) · [Proposal review](design-index.md#proposal-review) |

## OpenAPI changes

### Types and edition content

- Extend `DocumentType` with `goal`. A goal has `RecordKind: document`, so the shared `DocumentInput`, summaries, public edition projections, and draft calls inherit the new type. Increase the `listDocuments.types` maximum to eight. [Type and record kind](openapi.yaml#L2816) · [Document input and summary](openapi.yaml#L3185) · [Document listing](openapi.yaml#L605)
- Extend `TypedLink.relation` with `serves_goal`. Use the existing `serves_objective` for the goal’s parent. Keep primary-parent validation in `createDocumentVersion`, where the server knows the child and parent document types and permissions. Keep historical links in their original form. [Typed links](openapi.yaml#L2859) · [Candidate write](openapi.yaml#L726)
- Add `successCriterion` using the existing `Explanation` schema to `VersionInput`, `DocumentVersion`, `PublicEdition`, and `ProspectiveEdition`. The server requires a nonblank value on goal candidates and accepts the field on goal editions only. Persist it with the candidate. Use the same field when rendering the reader, the public preview, the comparison and the export. By construction, the list summaries omit the criterion. Proposal comparison continues to return the base and candidate editions, which now carry the criterion and parent links. [Edition and comparison schemas](openapi.yaml#L3264) · [Public preview schema](openapi.yaml#L3778)

### Filters and projections

| Operation | Contract delta |
| --- | --- |
| `listDocuments` · `GET /api/v1/documents` | Add optional `objectiveId` and `goalId`, both `Id`. An objective matches its goals by one hop and strategies by two hops. A goal matches its supporting strategies. If both filters are present, apply both. Combine with existing team, type, edition, text, and cursor filters. |
| `listPublicRecords` · `GET /api/v1/public/records` | Add `objectiveSlug` and `goalSlug`, both `Slug`, with the same hierarchy semantics over current public editions. The single `type` parameter accepts `goal`. |
| `getDocument`, `getDocumentVersion`, and `getPublicRecord` | Include the applicable `ogsm` relationships so clients can show the parent and supporting books from a single authorized read. |
| `createDocument` and `createDocumentVersion` | Create a goal identity and save the criterion and parent pin in its immutable edition. Validate strategy-to-goal links through the same operation. |
| `createPublicationPreview`, `getPublicationPreview`, and `publishEdition` | Use the goal edition and the same public projection in preview and publication. Refresh public relationships and filter results when an eligible linked publication changes. |
| `createKnowledgeExport` and `getKnowledgeExport` | Include eligible goal editions via the existing document selection. The Markdown displays the criterion and authorized edition citations. Resolve the hierarchy at the pack’s cutoff from the included edition set and keep saved bytes fixed. |

Resolve filters and card projections in the same edition and visibility query, before paging. Current shelves use the current hierarchy. Workspace draft and history results use the matching edition’s pinned links. A missing or inaccessible explicit filter target uses the generic `404`. Valid filters whose intersection is empty return an empty page. A cursor binds to scope, order, and the complete filter set. Use the same resolved parent for filter membership and the card footer. [Existing pagination rules](openapi.yaml#L64) · [Public list](openapi.yaml#L128) · [Knowledge list](openapi.yaml#L605)

The public library can request `/api/v1/public/records?type=strategy&objectiveSlug=individual-ownership&goalSlug=pilot-self-hosted-deployments` to get the mockup’s filtered shelf. The equivalent workspace filter uses stable IDs, such as `/api/v1/documents?types=strategy&goalId=doc_improve_supplier_participation` for the supplier goal.

Proposed response shape additions use one shared read model. The workspace shape supplies structured IDs and an exact resource URI. The public shape supplies the slug, with the public path and version already available to that audience. `path` opens the appropriate current or exact reader. `versionId` identifies the edition behind the returned link, including when `path` is a current reader. Apply the public or workspace projection explicitly in the corresponding operation.

```yaml
components:
  schemas:
    OgsmBookLink:
      type: object
      additionalProperties: false
      properties:
        documentType: {type: string, enum: [objective, goal, strategy]}
        title: {$ref: '#/components/schemas/ShortText'}
        path: {$ref: '#/components/schemas/SitePath'}
        versionId: {$ref: '#/components/schemas/Id'}
        documentId: {$ref: '#/components/schemas/Id'}
        slug: {$ref: '#/components/schemas/Slug'}
        citationUri: {$ref: '#/components/schemas/ResourceUri'}
      required: [documentType, title, path, versionId]
      oneOf:
      - required: [documentId, citationUri]
        not: {required: [slug]}
      - required: [slug]
        properties: {documentId: false, citationUri: false}
    OgsmRelationships:
      type: object
      additionalProperties: false
      required: [parent, children]
      properties:
        parent:
          anyOf:
          - {$ref: '#/components/schemas/OgsmBookLink'}
          - {type: 'null'}
        children:
          type: array
          items: {$ref: '#/components/schemas/OgsmBookLink'}
```

Add optional `ogsmParent` to `DocumentSummary` and `PublicEditionSummary`. Omit it when there is no visible parent. Add optional `ogsm` to `DocumentDetail`, `DocumentVersion`, `PublicEdition`, and `ProspectiveEdition`. When included, `parent: null` and `children: []` convey the absence of a visible relationship. `DocumentDetail.ogsm` corresponds to the default current view or the requested version. `DocumentVersion.ogsm` always describes the exact edition. `PublicEdition.ogsm` follows the current or exact query. Sort children by title and then stable record identity. These are server-computed fields. Writes continue to use `VersionInput.links` for the authored direction.

## MCP changes

Extend the existing document tools and resource. Use the same operation and authorization as the HTTP path. Agents can discover goals, follow their relationships, and draft changes using the same document flow. Human review, voting, adoption, and publication stay under their existing authority. [MCP binding and approval rules](mcp.yaml#L32)

| Existing binding | Proposed change |
| --- | --- |
| `teamseed_search_knowledge` → `listDocuments` | Allow `types: [goal]`, `objectiveId`, and `goalId`. Accept a type or hierarchy filter without a text query. Return optional `ogsmParent` on permitted rows. |
| `teamseed_draft_document` → `createDocument` | Accept `type: goal` through `DocumentType`. |
| `teamseed_draft_version` → `createDocumentVersion` | Bind `successCriterion` to `body:successCriterion` using the `VersionInput` property schema. The existing `links` input accepts `serves_goal` through its shared schema. Draft validation agrees with HTTP for goal and strategy candidates. |
| `teamseed_get_document`, `teamseed_get_document_version`, and `teamseed://documents/{documentId}/versions/{versionId}` | Return the authorized hierarchy and goal criterion through the shared response schemas. The existing resource template already gives each goal edition an exact URI. |

Proposed changes to the `teamseed_search_knowledge` input replace its root `required: [query]`. Keep the other properties and argument bindings.

```yaml
inputSchema:
  anyOf:
  - required: [query]
  - required: [types]
  - required: [objectiveId]
  - required: [goalId]
  properties:
    types:
      type: array
      items: {$ref: openapi.yaml#/components/schemas/DocumentType}
      minItems: 1
      maxItems: 8
      uniqueItems: true
    objectiveId: {$ref: openapi.yaml#/components/schemas/Id}
    goalId: {$ref: openapi.yaml#/components/schemas/Id}
argumentBindings:
  objectiveId: 'query:objectiveId'
  goalId: 'query:goalId'
```

An authorized agent can call `teamseed_search_knowledge` with `types: [goal]` and the supplier participation objective’s ID to find **Improve supplier participation**. The returned goal ID can then filter `types: [strategy]` to find **Supplier onboarding**. The goal edition URI retrieves the criterion shown in the workspace mockup: at least 80% of complete supplier applications reviewed within the applicable target by March 31, 2027. It also supplies the objective and supporting strategy links visible to that caller. The 80% goal criterion belongs to the goal. The review-day target and its historical observations belong to the strategy. [Workspace goal fixture](mockups/work/knowledge/doc_improve_supplier_participation/index.png) · [Strategy progress fixture](mockups/archive/pre-project-integration/work/knowledge/doc_supplier_onboarding/progress/index.png)

## Review and acceptance

| Scenario | Expected result |
| --- | --- |
| Follow the public mockup from Individual ownership to its goal and strategy | The objective reader lists the published goal. The goal reader shows its parent, its supporting strategies, and the fixture criterion of 12 of 15 verified deployments by June 30, 2027. The strategy links back to that goal. The same public objective and goal filters yield those books in the library. |
| Browse by objective or goal in the workspace and via MCP | The same authorized edition set is returned by `listDocuments` and `teamseed_search_knowledge` for the same scope and filters. A goal or strategy card has its parent link and retains the list state after return. |
| Draft a revised criterion or a different parent | Browser, API, and MCP save the same edition and pinned links. The comparison shows the changed criterion or parent. The previous relationship and criterion stay effective until adoption takes effect. Exact reads still resolve the old pin. |
| Withdraw one published goal and reopen its objective or strategy | Public shelf, filter choices, and links omit the withdrawn edition. A strategy that remains independently public still opens. Authorized workspace history stays readable. A previously saved workspace export still identifies its original edition set subject to its normal access checks. |
| Test invalid authoring and existing records | Reject wrong-type and duplicate primary links. Treat hidden and nonexistent targets alike. Existing strategy-to-objective links remain readable and citable. Newly authored strategy editions need an explicit goal, including the next revision of an older strategy. |

The proposal keeps existing routes, operations, and MCP names. Updating enums and adding response fields can still affect clients that use closed schemas or exhaustive switches. Regenerate and check those clients together. Preserve existing IDs, links, and edition bytes. Do not infer goals or reparent historical strategies during migration. The goal Updates mockups also call for version-pinned reports. That write and reporting contract is a separate gap. [Progress reporting scope](design-index.md#progress-reporting-and-actions)

Review the document type, one-parent rule, exact-edition semantics, and client compatibility together. Any adoption of this draft requires approval of the exact revision of the three YAML contracts. [Contract approval policy](sitemap.yaml#L17)
