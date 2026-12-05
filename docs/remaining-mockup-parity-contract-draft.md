# Remaining mockup parity contract review

**Approved and locked.** Revision `3c87a26ba9cfb5ef4f5cad2245c5dddfe40196f4`
applies the patch to the sitemap, OpenAPI, and MCP contracts. The approval
record pins their shared version `0.12.0-draft`.
[Exact patch](remaining-mockup-parity-contract.patch) · [Contract lock](contract-lock.json)

| Mockup | Approved behavior |
| --- | --- |
| [Publication list and withdrawal](design-index.md#admin-publications) | Add `publicSeriesState` to list rows with `current`, `earlier`, or `withdrawn`. Resolve it across the complete series before pagination. Removing the current edition leaves the current address unavailable. Independently readable earlier editions retain their exact addresses. Include the recorded withdrawal instant on the receipt and withdrawn list rows. |
| [Publication preview and recovery](design-index.md#publication-preview) | Include authorized exact source, effective date, and adoption decision metadata on preview reads. A valid preview can reopen its still-published record. A still-authorized owner of an expired preview receives a private `410` with the reviewed source, slug, title, edition, address, and deadline. The client opens a fresh preview of that source. Unknown or inaccessible previews use generic `404`. A publish conflict can provide a structured reason for changed projection, expiration, or fresh review. |
| [Identity settings](design-index.md#admin-identity) | Add the browser-only `GET /api/v1/admin/identity-connections/{connectionId}/options` operation for identity administrators. Return provisioned combinations with an issuer URL, client identifier, opaque credential reference, and display labels. Saving checks the selected combination and revision. Keep the response private and exclude secrets. |
| [Account](design-index.md#account), [Knowledge](design-index.md#knowledge), and [Decision detail](design-index.md#decision) | Bind existing authorized reads for the eligible ballot priority, team scope filter, and exact governing edition. Record existing supporting reads in the sitemap so each page’s data dependencies are explicit. |
| [Platfolio membership check](design-index.md#membership-request) | Return `current` with the recorded check time when a verified account-level sync completes with no qualifying holdings. A connected account awaiting its first verified check still returns `syncing`. The nested membership records keep their own source activity and dates. |
| [Measure detail](design-index.md#measure) | Add read-only `registeredVia` to the shared measure result. Persist `api` or `mcp` on the first committed registration and retain it on replay. Use null for legacy records without provenance and omit the badge in that case. Observation channel labels continue to come from each observation. |
| [Interrupted download](mockups/work/knowledge/download-interrupted.png) | Approve the browser-managed variant. The export page confirms the download request and offers **Retry download** using the same saved address. The browser reports completion or interruption. This preserves streaming for large packs. [HTML download behavior](https://html.spec.whatwg.org/multipage/links.html#downloading-resources) |

## Compatibility and implementation review

- Publish keeps its existing success shape. Withdrawal receipts, publication list rows, and unexpired preview responses gain required fields. Clients validating the previous closed schemas need the updated schemas at the same release.
- The `410` body omits the visitor projection and publication digest. A creator whose access to the exact source has changed receives the existing generic unavailable response. Publishing an expired preview remains a conflict.
- Measure registration gains one persisted nullable field. The shared HTTP and MCP measure results both include it. The approval retains the existing tool and resource-template catalog.
- Verify current/earlier labels across pages and after withdrawal. Exercise scoped preview recovery, an unavailable source, a changed public projection, stale configuration, API/MCP equivalent measure replay, and the absence of credentials from either browser or MCP payloads.
- The patch applies cleanly to an isolated copy of the locked bytes. The candidate compiled all 111 OpenAPI operations, 27 MCP tools, and five resource templates, including schema checks for expiry, identity options, and publication state.

## Current implementation

Publication recovery and withdrawal show the exact source and public address.
The publication list retains the recorded withdrawal time and exact links for
earlier available editions. Returning to a valid preview restores its confirmed
publication from the API. Identity editing lists settings provisioned by the
deployment, and the bundled HTTP realm has no editable HTTPS choice.

The local Platfolio fixture supplies a completed account check with zero holdings.
Production checks depend on the Platfolio activity adapter. Decision detail links
the authorized edition in force when an adoption is pending or the result did
not adopt a governing edition. Download retry uses the saved streamed file.
