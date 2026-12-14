# Knowledge XML export and import review

Status · Approved contracts and artwork. Implementation and visual acceptance are in progress.

The approved Teamseed contract revision is `08f735435f15983c9e6ec7e1d821f2ee4dd8e6bc`. The approved website contract revision is `64617ca5d614d49bd633668d543bac167e159ff1`. Each repository records its revision in its own contract lock.

This packet defines three profiles of one XML format. **Current edition** follows documents in force and is for reading. **Historical knowledge** is a complete workspace inventory for recovery and isolated test copies. **Template** is a portable set of bylaws, chambers, and voting rules that starts an editable founding draft. Website visitors can fetch public Current edition XML and explicitly released templates.

- [Exact Teamseed contract patch](knowledge-xml-contract.patch)
- [Exact website contract patch](../../fractalsynapse-website/docs/knowledge-xml-contract.patch)
- [Record coverage and archive rules](knowledge-xml-coverage.md)
- [Teamseed workflow](workflows.md#xml-knowledge-export-and-import)
- [Workspace, setup, and built-in public reader PNGs](design-index.md#knowledge-xml-acceptance)
- [Fractal Synapse public reader PNGs](../../fractalsynapse-website/docs/design-index.md#knowledge-xml-acceptance)

## Scope and entry points

**Export** stays in the signed-in header and opens Current edition, Historical knowledge, and Template choices. Use the existing approved-document search for Current edition, with all exportable documents selected by default. A selected set is bound to stable document IDs. The effective strategy reader can open the same flow with its strategy selected. Historical knowledge opens the backup administration view and Template opens reusable inputs. An unavailable entry explains the authority needed. Administration also links to backup and template management.

Reuse the existing Knowledge page, preview, reviewed confirmation, exact history, and public shelf patterns. The export preview makes **Copy XML link** the main action. Show scope, access, snapshot, cutoff, checksum, and aggregate counts such as documents, relationships, or chambers. The XML and record-level details live in the exported file. The copied URL is the stable feed. The default preview opens that same feed head. Download from a preview fetches the exact snapshot shown, even if the stable address has advanced since the preview opened. Earlier snapshots retain their own checksum and are reopened from history, where **Download this snapshot** and **Return to latest** distinguish the two actions.

## Stable link behavior

| Profile | What advances the stable link | What a fetch does |
| --- | --- | --- |
| Current edition | Change to the readable selection, exact editions in force, or other exported representation data. On a read, materialize a new head from one cutoff only when the canonical record content changed. | Return complete UTF-8 XML. An unchanged representation retains its cutoff, ID, hash, and validator. |
| Historical knowledge | An authorized operator or API client queues a backup. Each installation has one private backup series. Only a durable, completed backup advances it. | Serve the last completed backup, including while a newer request is pending or failed. If none exists, return generic unavailable. |
| Template | Save a private revision. A separate review and publish action moves the public head. | A private link follows the latest saved revision. A public link follows the published head until withdrawn. |

The creator's approved access defines a signed-in Current edition scope. Resolve current publisher and reader authority before opening the contents or answering a conditional GET. A link gives no access on its own. The preview identifies a fixed selection or all readable records and says whether sign-in is required. Use API-audience credentials for HTTP automation and MCP-audience credentials for MCP. Backup scopes require an explicitly provisioned API grant or workspace-wide human authority. Generic MCP grants only create or reopen an authorized Current edition XML export, and get the URL and snapshot metadata. [HTTP validators and conditional requests](https://www.rfc-editor.org/rfc/rfc9110.html#name-conditional-requests) · [MCP resource model](https://modelcontextprotocol.io/specification/2025-11-25/server/resources)

Built-in and external public readers retain their five shelf choices. Each uses the public projection, and newly computed snapshots omit withdrawn editions and edges. Exact snapshot reads recheck every included publication. A withdrawn publication revokes an earlier XML file that would expose it. The website forwards allowlisted shelf controls and conditional headers to the configured Teamseed upstream and relays bytes, validators, snapshot ID, cutoff and digest. A visitor copies a URL on the reader origin. Upstream credentials stay within their own service boundary. Keep legacy Markdown routes, receipts, tools, and retained bytes available while putting XML in the new browser workflow. [XML HTTP representation](https://www.rfc-editor.org/rfc/rfc7303.html#section-8.1)

## Import and publication

After the existing verified founding claim, offer **Start from scratch**, **Start from template**, and **Restore Historical knowledge**. Keep the existing setup path for a founder who has already saved inputs. The importer stages one selected XML file for 24 hours and shows its checksum, origin, cutoff and record counts. Validation errors keep the setup state intact. Confirm with the exact staged checksum and setup revision. Reject a claim change, a stale preview, an initialized workspace, or an import over saved founding inputs. A retry after a lost commit response opens the recorded receipt. Retain staged review through the same verified founder re-entry.

A template reviewer checks source pins, editable wording, reusable clauses, and chamber rules in **Review founding inputs**. The export preview and publication confirmation show aggregate counts and the pinned revision. The public file has portable names and local reference keys, with source-only identity, private source citations, and deployment URLs removed. The upload remaps portable keys to fresh founding IDs. Open the existing **Purpose & objectives** step with the locally editable founding inputs ready for review. The founder approves their own exact bylaws and voting rules through the usual Review journey.

Recovery and Test copy use the complete Historical knowledge profile. During review, the founder chooses which eligible backed-up administrative identity to bind to the verified destination account. The confirmed import preserves the source's logical IDs and recorded evidence. Finish the workspace and receipt together. Treat the source identity evidence as historical until explicit reconnection. Both modes pause outbound delivery and integration execution. A Test copy records its mode in the receipt so the operator can identify it. The composer for a backup never embeds passwords, connection secrets, sessions, or pending execution state.

## Implementation and acceptance sequence

1. Review the exact contracts and PNGs. Apply the approved Teamseed patch and present its commit SHA. Use that reviewed upstream contract revision to finalize the website pin and present the website candidate SHA. Update neither lock until its exact revision is approved. Preserve the account and founding work already in the Teamseed checkout. The patch only contains XML contract changes.
2. After lock verification, add the snapshot, staging, and content-addressing extensions through the existing Cordis feature packages. Define typed XML adapters with the packages that own each family. Share one writer and parser across profiles. Use transaction-consistent reads, immutable artifacts and a serialized backup worker whose head advances only after successful persistence. Keep portable import separate from deployment credential recovery.
3. Implement Current edition UI, HTTP, and MCP together. Implement backup and restore, then template authoring, publication, and setup. Reuse the same validation and exact snapshot read for the two importable profiles. Add the website proxy only after Teamseed's public contract is applied. Align the runtime catalogue, package specs, and docs when the interfaces are implemented.
4. Run unit and package integration tests for schema, graph closure, authorization, retries, interrupted streams, concurrent updates, private evidence, XML parser limits, and original artifact bytes. Run live API and MCP checks under permissioned operator, member, scoped agent, backed-up identity, and anonymous visitor roles. Use Playwright to verify the complete journeys, including conditional fetches, withdrawal and reconnecting the same exact reviewed artifact.
5. Rehearse restore to a clean installation under the single-stack runner. Stop the disposable source before launching the destination. Compare canonical IDs, relationships, visibility, version history, artifacts and equivalent exact API and MCP reads. Run a separate template setup with new purpose and objectives and confirm a first regular ballot pins the newly recorded policy. Preserve operational restore documentation for PostgreSQL, Keycloak and service credentials.
6. Activate visual cases after artwork approval. Compare full captures at zero tolerance and work through the state catalog one page at a time. Use separate installation profiles where required. The combined website audit runs one instance of each application. Release Teamseed's additive interfaces first and the website pinned to that release second. Record lock, upgrade, rollback and restore evidence. [Single-stack runner](local-development.md#run-a-single-stack-audit)

## Implementation status

Current edition XML is wired to the Teamseed workspace, public reader, API, and MCP. The website relays the public XML bytes. Cooperative templates have private revisions, explicit publication and withdrawal, and verified setup import into editable founding inputs. Historical knowledge queues private backups and restores the recorded workspace into a fresh installation in recovery or test-copy mode. Both modes require the founder to review the destination identity binding. The catalog checks verify which references apply. Strict screenshot comparison remains open.

## Verification

- Both repositories passed contract-lock verification and their `npm test` suites. The catalog checks count 86 Teamseed images and 16 website images.
- The combined single-stack audit passed scoped API and MCP export reads, website byte and validator comparisons, public withdrawal, and desktop and mobile browser downloads for public XML and retained workspace Markdown.
- The fresh-installation audit verified template upload, staged review across a reload, remapped chamber and clause identifiers, founding approval on the new records, named clause edits on a private revision, and explicit public release and withdrawal. Artifact integration tests covered interrupted writes, immutable XML files, and independence from retained Markdown bytes.
- The `historical-xml` audit passed recovery and test-copy restores into fresh volumes. It checked a failed backup and retry, a create-only automation grant, retained Markdown and XML bytes, the original draft, project, withdrawal and template history, the destination session, and re-exported record digests. It also checked MCP after local reconnection and confirmed that a test copy keeps delivery paused after restart. The strict visual comparison remains open. The published design references use numbered snapshot labels. The approved API returns only the stable opaque snapshot ID, which the current preview displays.
