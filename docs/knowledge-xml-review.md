# Knowledge XML export and import review

Status · The three XML workflows are implemented and all 102 approved visual references pass.

The approved Teamseed contract revision is `08f735435f15983c9e6ec7e1d821f2ee4dd8e6bc`. The approved website contract revision is `64617ca5d614d49bd633668d543bac167e159ff1`. Each repository records its revision in its own contract lock.

This packet defines three profiles of one XML format. **Current edition** follows documents in force and is for reading. **Historical knowledge** is a complete workspace inventory for recovery and isolated test copies. **Template** is a portable set of bylaws, chambers, and voting rules that starts an editable founding draft. Website visitors can fetch public Current edition XML and explicitly released templates.

- [Exact Teamseed contract patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/knowledge-xml-contract.patch)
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

Current edition XML is wired to the Teamseed workspace, public reader, API, and MCP. The website relays the public XML bytes. Cooperative templates have private revisions, explicit publication and withdrawal, and verified setup import into editable founding inputs. Historical knowledge queues private backups and restores the recorded workspace into a fresh installation in recovery or test-copy mode. Both modes require the founder to review the destination identity binding. The catalog checks and the full single-stack gate verify the approved references.

## Verification

- Both repositories passed contract-lock verification and their `npm test` suites. The catalog checks count 86 Teamseed images and 16 website images.
- The combined single-stack audit passed scoped API and MCP export reads, website byte and validator comparisons, public withdrawal, and desktop and mobile browser downloads for public XML and retained workspace Markdown.
- The fresh-installation audit verified template upload, staged review across a reload, remapped chamber and clause identifiers, founding approval on the new records, named clause edits on a private revision, and explicit public release and withdrawal. Artifact integration tests covered interrupted writes, immutable XML files, and independence from retained Markdown bytes.
- The `historical-xml` audit passed recovery and test-copy restores into fresh volumes. It checked a failed backup and retry, a create-only automation grant, retained Markdown and XML bytes, the original draft, project, withdrawal and template history, the destination session, and re-exported record digests. It also checked MCP after local reconnection and confirmed that a test copy keeps delivery paused after restart.

### Workspace Current edition visual review

The approved revision replaces the 20 workspace images for the Export selector and nine Current edition states at 1440 × 900 and 390 × 844. The references use the authorized Knowledge navigation, separate addresses for all and selected documents, exact snapshot IDs, and the generic newer-snapshot message. [Workspace page and states](design-index.md#knowledge-xml) · [Reference renderer](knowledge-xml-mockups/render-workspace.mts)

The Riverbend browser run signs in as Taylor Reed with workspace knowledge export and no administrative grant. It uses five readable editions and pins the December 9, 13, and 14 cutoffs and visible IDs in the disposable stack. It checks the selector from the keyboard, the independent scope address, the clipboard, the exact history, advance of the stable link, retry of the same bytes after an interrupted transfer, and access denial after a saved strategy is restricted.

Run the browser checks and strict comparison with a fresh evidence directory.

```sh
mkdir -p .teamseed/visual
export TEAMSEED_XML_VISUAL_OUT="$(mktemp -d "$PWD/.teamseed/visual/workspace-xml.XXXXXX")"
npm run audit -- neutral-visual node --test tests/acceptance/knowledge-xml-riverbend.test.mts
node tests/visual/knowledge-xml-gate.mts --workspace
```

The December 14 Riverbend audit matched all 20 approved images pixel for pixel and passed the workspace export interactions. The preview uses the shared variable fonts for the approved wrapping and weights. The comparison uses the exact approved PNGs and requires zero differing pixels.

### Historical knowledge visual review

The Historical knowledge gate compares seven backup administration states and eight setup and restore states in both widths. Use the Riverbend source workspace with Taylor Reed, a separate backup read and create grant, and an ordinary exporter for the denied state. Restore into a fresh claimed installation after tearing down the source. Run the setup captures from the Test copy destination and verify the Recovery destination separately.

```sh
mkdir -p .teamseed/visual
export TEAMSEED_XML_VISUAL_OUT="$(mktemp -d "$PWD/.teamseed/visual/historical-xml.XXXXXX")"
npm run audit -- historical-xml
node tests/visual/knowledge-xml-gate.mts --historical
```

The active backup artwork uses the authorized shared workspace navigation, the stable series URL and exact snapshot IDs. The restore review shows the file checksum, source, cutoff, counts and eligible administrator names. The receipt shows the recorded completion time and file checksum. The approved PNGs can be reproduced with `node docs/knowledge-xml-mockups/render-historical.mts /absolute/output/directory`.

The audit seeds the Riverbend backup series and rekeys the two generated archives in its disposable store. It preserves the underlying records and embedded files, rewrites the fixture header, and recomputes the recipe and checksums together. The starting head and restore use the December 13 cutoff at 10:30 a.m. ET, and the Test copy receipt records December 14 at 8 a.m. ET under the audit clock. The browser checks the stable and exact downloads, both restore modes, and recovery after restart. The browser comparison uses the default audit origin at port 14324, Chromium in light mode, and the Eastern time zone. For Creating, the gate uses Chromium frame control to capture the first frame of the native progress animation at each viewport.

The final December 14 audit matched all 30 approved images exactly. Recovery and Test copy both preserved the graph and retained files, and the browser verified the backup lifecycle, authorized download, interrupted restore review, and exact receipt.

### Cooperative template visual review

The template gate covers eight private administration states, three public reader states on each site, and six setup states. It captures at 1440 × 900 and 390 × 844 in Chromium with light mode, English locale, and Eastern time. Riverbend uses a workspace administrator named Taylor Reed, three registered chambers, and separate clauses governing their admissions. The website uses its Fractal Synapse deployment profile and proxies the public Teamseed release. The destination setup uses a new verified founder account and fresh volumes.

The source scenario verifies a browser-authored edit to clause 2.2, confirmation and publication of Revision 2, exact public and private URLs, and the retention of the public bytes after another private change. Withdrawal blocks the stable public address and the exact published snapshot. The fresh destination rejects a Current edition file, resumes the staged template review after reload, and checks the receipt after an interrupted commit response. It verifies that the imported clause and chamber IDs belong to the destination and that the founder still supplies their own purpose and approval. The website checks that the copied URL uses the website origin and that its downloaded bytes and digest match Teamseed.

Use one export handoff directory and one evidence directory for the single-stack runs.

```sh
mkdir -p .teamseed/visual
export TEAMSEED_XML_VISUAL_OUT="$(mktemp -d "$PWD/.teamseed/visual/templates.XXXXXX")"
export TEAMSEED_TEMPLATE_AUDIT_DIR="$(mktemp -d)"
npm run audit -- founding node --test tests/acceptance/founding-knowledge-xml.test.mts
npm run audit -- founding node --test tests/acceptance/template-setup.test.mts
npm run audit -- phase-4-website node --test --test-name-pattern="the website serves an approved template" tests/acceptance/knowledge-xml.test.ts
node tests/visual/knowledge-xml-gate.mts --templates
```

The audit-generated snapshot IDs are pinned in disposable volumes. The fixture rewrites each generated XML envelope and updates its digest and release references together. The audit subsequently reads through the normal HTTP paths. The fixture gives the three source chambers stable keys so the released file keeps the approved setup order. The administration summary uses the chamber names for its display order.

The December 14 rerun matched all 40 approved references pixel for pixel after the maintainer approved 32 replacements. The publication, withdrawal, website relay, and fresh import interactions passed. Both contract locks verified against their approved revisions.

### Upgrade and rollback rehearsal

The December 14 rehearsal used the previous remote Teamseed `main` revision `eafbe9e5c7cfbd3b29ff5e5a1a6fae584c4a058e`. It started the old build with disposable data, created and read a legacy Markdown pack, and took a PostgreSQL, Keycloak, and artifact snapshot. The candidate applied migrations `066_knowledge_xml.sql` and `067_historical_knowledge.sql` to the retained installation. The previously published record and exact Markdown pack remained readable through HTTP and MCP, and a new public XML snapshot remained readable with its original checksum after restart. Restoring the pre-upgrade snapshot into fresh volumes brought back the old migration ledger and the same records and Markdown bytes on the old build.

```sh
TEAMSEED_XML_RELEASE_BASELINE=eafbe9e5c7cfbd3b29ff5e5a1a6fae584c4a058e npm run audit -- knowledge-xml-upgrade
```

For deployment rollback, take the pre-upgrade snapshot before switching Teamseed. If rollback is required, restore the database and artifact snapshot into a separate installation using the previous Teamseed build, verify its records and saved pack checksums, then switch traffic. Keep the previous website release available to switch back if needed. [Installation recovery procedure](local-development.md#back-up-and-restore-a-local-installation)

### Public Current edition and full visual gate

Use a shared evidence directory across the Riverbend workspace run, Historical knowledge round trip, template creation and fresh setup, and the combined website run. Capture the template lifecycle after the historical fixture so its named template and public reader states are the final evidence for those pages. For the combined website run, exercise “current XML publishes,” “public XML advances,” and “the website serves an approved template” from `tests/acceptance/knowledge-xml.test.ts` under `npm run audit -- phase-4-website`. The workflow uses one disposable project at a time. The full comparison reads both design indexes with `node tests/visual/knowledge-xml-gate.mts`.

For the public-library cutover, use a fresh evidence directory for the Riverbend and website public captures.

```sh
mkdir -p .teamseed/visual
export TEAMSEED_XML_VISUAL_OUT="$(mktemp -d "$PWD/.teamseed/visual/public-xml.XXXXXX")"
export TEAMSEED_TEMPLATE_AUDIT_DIR="$(mktemp -d)"
npm run audit -- founding node --test tests/acceptance/founding-knowledge-xml.test.mts
npm run audit -- phase-4-website node --test --test-name-pattern='public XML advances|the website serves an approved template' tests/acceptance/knowledge-xml.test.ts
node tests/visual/knowledge-xml-gate.mts --public
```

The public XML report checks all 14 Riverbend public-library references and the 16 website references. Run the general website gate separately for the library layout and edition readers with `npm run audit -- phase-4-website node tests/visual/run.mts public-version`. That run also checks Markdown preview and download through HTTP before and after withdrawal.

The December 14 full single-stack rerun matched all 102 approved references pixel for pixel after the maintainer approved the 18 public Current edition replacements. The live checks verified the copied addresses, that a withdrawn publication disappears from the stable feed, that its old exact file becomes unavailable, and that retry preserves the shelf choice. Both contract locks verified against their approved revisions.

Promote Teamseed before the website after the full visual gate passes. Pin the website README’s executable build and the checked-in route table to the verified Teamseed release. The route table generator uses the approved Teamseed sitemap and verifies coverage of previously released bookmarks.

The first regular ballot passed in the fresh Meadow Workshop Cooperative founded from the published template. The founder recorded new purpose and objectives and independently approved the imported bylaws and voting configuration. The first ordinary purpose revision pinned the new cooperative's policy Edition 1, received an approving vote from each eligible chamber, reopened an exact vote receipt, and recorded an adopted decision. Test evidence records decision `decision_eaa6d468-75d0-47ac-bc82-a79144e837aa` and destination policy version `ver_78fa7112-2b3d-4359-b7b6-d19036b34a8e`.
