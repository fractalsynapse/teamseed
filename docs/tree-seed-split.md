# TeamSeed as a TreeSeed extension

TeamSeed’s `cooperative` profile extends the packaged `publication` profile and selects its own product catalogs and presentation. TreeSeed resolves the selected services, builds the Astro output, applies the ordered migrations, validates the operation catalog, and serves HTTP, MCP, browser routes, and contributed CLI commands through `trsd`.

## Shared deployment kit with TreeSeed beta.34

TreeSeed owns the Compose generator, PostgreSQL initialization, Keycloak image and common forms, SDK consumer image recipe, and single-stack audit harness. TeamSeed contributes cooperative deployment values, its Keycloak overlay, governance migrations, and cooperative acceptance scenarios. Both applications apply their selected migrations through `trsd serve`. [Deployment values](../deployment.yml) · [Local and hosted audit commands](local-development.md#run-a-single-stack-audit)

TeamSeed pins the published `@fractalsynapse/treeseed@0.1.0-beta.34` package, and its npm lock records the verified integrity. TreeSeed's tagged CI verified the registry download and the public image pulled by digest. [TreeSeed release](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.34) · [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50924836337)

| Artifact | Verified value |
| --- | --- |
| TreeSeed release commit | `8d907a198114ca0f41ca60836479ffa5e9a0c078` |
| TreeSeed npm integrity | `sha512-x6QTiM6Q3otBJtBBYpOJglZ2s1ydmzCRRk0dvvP3Jwn8HCoPbCK8PBehjVDoSrKuhDFZjbHpMvBFPm7r8j0Xlw==` |
| TreeSeed published image | `ghcr.io/fractalsynapse/treeseed@sha256:fe04f5f48f7b3f1c7f57cfe53600c68a46fc18a9b86640ee7e03f79b6b8aaf59` |
| Registry-backed TeamSeed rehearsal image | `sha256:579754e4c0bfb9ce15cbe301c5458fadd44760ecb3dbc19d9660c7504ce38b2b` |
| Cooperative profile lock | `28ad9b752d3dcb7a30f94504978d6e005c99e441d88d86a9f1e503c2f87d3a3a` |

For a fresh local stack, run `npm ci`, `npm run deployment -- prepare`, and `docker compose up --build --wait`. PostgreSQL stores companion fixture bookkeeping in a disposable audit schema. The ledger preserves the previous cooperative migration checksum.

The registry-backed TeamSeed image matched 0.1.15 across 114 route outcomes, 110 route screenshots, four reader screenshots, ten Keycloak screenshots, and 268 seeded screenshots. Both builds reproduced 215 existing differences against the saved artwork in those seeded states. The approved browser, OpenAPI, and MCP catalogs remain byte-identical. The hosted HTTPS and companion website checks passed, including all eight website XML recovery captures. The full cooperative suite passed 30 HTTP and MCP checks, 106 browser checks, and 39 package integration tests. Eight protocol cases and 26 browser cases were skipped by fixture or viewport conditions. Platfolio remains on hold.

## Reader and layout ownership with TreeSeed beta.33

TreeSeed `0.1.0-beta.33` passed staging integration, main production checks, and tagged CI. Its published npm tarball matches the tested archive byte for byte. The tagged main commit is `7ab77f205bce13014a55f6facb5fa865542dbcff`, npm integrity is `sha512-Giouq6Jql6aRy3MZWBbEXXaCT7h9TRsdAjRhOhErmu+jIOg2hvpEH96aJOjduFXwcA2TPvZ0+8Zi5E/ItWgANg==`, and the verified GHCR image is `ghcr.io/fractalsynapse/treeseed@sha256:5a5f7dc4631011d51afedee918f1b92c932dd739897da74c6d6a387f5ccca287`. [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50867607894) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.33)

The registry-backed TeamSeed rehearsal image is `sha256:bee31df8b0a79fdecac9d0dfe7906004a786099342462997082ea23bf8ab6468`, with cooperative profile digest `c860aaf77aba9a7b896a7e7ceb899e99223c9d6f070006da95cd8afe41a920bd`. Its 635 installed SDK files match the published archive. The approved sitemap, OpenAPI, and MCP catalogs, 56 route bindings, 185 operation IDs, CLI registrations, and seven ordered migration checksums match released TeamSeed 0.1.14.

The image matched all 114 route outcomes and 376 desktop and mobile captures against TeamSeed 0.1.14, including 252 seeded captures and four Riverbend policy-editor captures. The first desktop Projects capture showed a one-pixel vertical shift of the native dropdown label. All nine focused pairings matched exactly. The saved-artwork comparisons reproduced 203 differences on both images.

The default live suite passed 30 HTTP/MCP checks, 106 browser checks, and 43 integration checks. It reported eight HTTP/MCP and 26 browser skips for fixture or viewport. Supplier onboarding adoption and withdrawal and the companion website XML audit passed. Live Platfolio deployment remains on hold.

## Shared workflow defaults with TreeSeed beta.32

TreeSeed `0.1.0-beta.32` passed staging, main, and tagged CI. Its registry tarball matches the CI-tested archive byte for byte. The main commit is `d2912999de9efc4c1ca8bad3e836c18ead28bf06`, the npm integrity is `sha512-EOV+jk4GMlGCoIr4T+Pc5PPHcLNOEsI6NA59nbHqIZ1oL120wbd4BBKeS2GFyQZxeZyaHXBRyH6n7ipD7D5H3A==`, and the verified image is `ghcr.io/fractalsynapse/treeseed@sha256:5272ce1c55b689bf6dcaa5628adc683c4193b98e1a1b59312543b1f92c26b6f9`. [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50747019940) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.32)

The registry-backed TeamSeed rehearsal image is `sha256:7c5fa1ace454c690a5f2653812e7302d91f1c514a1cbc6ceee8e97d41cac436e`, with cooperative profile digest `dd63c22cd40ad1764a664996bfa0e8506174a0b319fda7211eac153104225df7`. Its 627 installed SDK files match the published archive. The approved sitemap, OpenAPI, and MCP catalogs, 56 route bindings, 185 operation IDs, and seven ordered migration checksums match released TeamSeed 0.1.13. The comparison matched 114 route outcomes and 313 screenshots at zero pixel tolerance, including the eight seeded detail routes and Riverbend. The saved-artwork comparisons report 154 differences present on both images.

The default live suite passed 30 HTTP and MCP checks, 106 browser checks, and 43 integration checks. It skipped eight HTTP and MCP and 26 browser checks based on fixture or viewport. Supplier onboarding adoption and withdrawal, the companion website XML audit, Historical knowledge recovery and test-copy, and hosted HTTPS sign-in passed in disposable stacks. Live Platfolio deployment remains on hold.

## Shared workflows with TreeSeed beta.31

TreeSeed `0.1.0-beta.31` passed staging integration, main production checks, and tagged CI publication. The registry archive matches the CI artifact byte for byte. The main commit is `2956c212e25985002767ce22f8f0e2787780be67`, npm integrity is `sha512-Zs64gBet0vFfIn7RDBOen75SUGgdLcwAMocn5UdXddg+kdpNIlyr8BZmrF8CCA/ax1CUoZLu++yYAR236HGaCQ==`, and the published image is `ghcr.io/fractalsynapse/treeseed@sha256:7fbac5848bb1f8666f7125cc44b6bb528f15d8c9fe839078d19c00117d801f22`. [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50716216169) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.31)

The registry-backed TeamSeed rehearsal image is `sha256:3879c5791ada2626c767ecdf153f29067c76efc8e2ccda8e4d6fd00d4062eba4`, with cooperative profile digest `d3e940f07642295201ad980d8ee1bcd50f63de2003581d0f1942832675cbec5b`. All 602 installed SDK files match the published archive. The approved catalog bytes, 56 route bindings, 185 operation IDs, setup credential command, and ordered migration checksums match released TeamSeed `0.1.12`. [Cooperative lock](../profiles/cooperative/cordis.lock.yml) · [Plugin inventory](plugins.md)

All 114 route outcomes and 110 route screenshots matched the released control. The paired audits also matched 187 seeded captures, ten reader and editor captures, two returned receipt captures, six Riverbend captures, and 16 restore captures at zero pixel tolerance. All eight seeded detail routes used real records at desktop and mobile widths. Both images reproduced 150 differences against the saved artwork in the seeded suite and four in the Riverbend policy editor.

Supplier onboarding passed adoption through publication and withdrawal. Historical knowledge recovery and test-copy preserved the exact graph and saved bytes. The live HTTP, MCP, browser, and package integration suites passed. Hosted HTTPS sign-in, pre-build setup credential issuance, and the companion website audit on `63ad8d2` passed. The website matched all eight approved XML recovery captures. Platfolio hosting remains on hold.

## Core workflow assembly with TreeSeed beta.30

TreeSeed `0.1.0-beta.30` passed staging integration, main production checks and tagged CI publication. The registry archive matches the CI artifact byte for byte. The main commit is `fb4f725658c181473623c8516c79d1cf32786292`, npm integrity is `sha512-y0bXKar+qnmvoLrmBY/KfSq9g4t6wQgiC3WQuzMuMgJEymrWPlkTJXGAk+9f63A+Sqg19M8EDq53YvP7ttuRBQ==`, and the published image is `ghcr.io/fractalsynapse/treeseed@sha256:5f53e4fd8cabc015fa7724b674659378b89e5b421a2c107d87bc5c8ce9e3dacb`. [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50665690830) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.30)

The registry-backed TeamSeed rehearsal image is `sha256:d52bb426fdb80bb53550b0d9ded8dacbad806ff7a4cee835620525f15bc542f5`, with cooperative profile digest `a0b1fd8a0ad33ca7fa1de1446fd1388745cb236a82d6486b9b7b8f99aa4b487d`. All 592 installed SDK files match the published archive. TeamSeed selects its catalog and cooperative editor through Cordis. The approved catalog bytes, 56 route bindings, 185 operation IDs, CLI command and ordered migration checksums match TeamSeed `0.1.11`. [Cooperative lock](../profiles/cooperative/cordis.lock.yml) · [Plugin inventory](plugins.md)

All 114 route outcomes and 110 entry captures matched TeamSeed `0.1.11`. The entry sweep includes eight unavailable-record states. Seeded readers, editor workflows, Riverbend sign-in and policy editor, and both XML restore modes matched the released control at zero pixel tolerance. The artwork gate reproduced eight editor and six restore reference differences on the control. Recovery and test-copy preserved the exact graph and retained bytes from the released XML backup.

The configured full live suite passed 30 HTTP and MCP checks, 106 browser checks and 43 integration tests. Eight HTTP and MCP and 26 browser checks were skipped by their fixture or viewport conditions. Hosted HTTPS sign-in, pre-build setup credential, Supplier onboarding through adoption and withdrawal, and the companion website XML recovery audit passed. The website check used staging `3ae28fb` with the local fixture change that provisions the broker through TreeSeed’s selected identity service. That fixture change remains local to the website checkout. Platfolio hosting remains on hold.

## Shared Cordis workflows with TreeSeed beta.29

TreeSeed `0.1.0-beta.29` completed staging integration, main production checks, and tagged CI publication. The npm archive matches the CI-tested archive byte for byte. The released commit is `447368481be8c0a3b39a1c20691cc9ad9b62dfdc`, the npm integrity is `sha512-3dQ6ge1aPzJL8QrWB3C6594zQIrQNMpGfObhO7jsNa4yVsnaG1eNZdG/ICnQ3VrCJ3MH0lrh8L36iEaXdWhIVw==`, and the published image is `ghcr.io/fractalsynapse/treeseed@sha256:0b17069b952eade5977e39a55f34a7dd7be2eb7aab487c759d4afdf3ab3d5d29`. [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50603821285) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.29)

The registry-backed TeamSeed candidate uses `sha256:9ee955a4ff694548593a26cd3cb2eeb9e8b31d966c1bc25c170b4cdeda6a0e0f` and cooperative profile digest `5dc2324fe16a6496eb5c1fdc8b9639734a79a3e5ebb4a0502afdbea219f7bed3`. The image contains all 589 files from the published SDK. Its catalog bytes, 56 route bindings, 185 operation IDs, CLI command, and ordered migration checksums match TeamSeed `0.1.10`. [Cooperative lock](../profiles/cooperative/cordis.lock.yml) · [Plugin inventory](plugins.md)

All 114 route outcomes and 110 paired route screenshots matched the released image. The comparison also matched 66 project captures, 13 dashboard and notice captures, ten reader captures, two Riverbend sign-in captures, and 16 XML recovery and test-copy captures. The route sweep includes eight unavailable-record states. Existing artwork differences reproduced on the released control. The corrected Riverbend fixture provisions a working group with a valid description so the project form exercises selection and validation.

The live audit passed 30 HTTP and MCP checks, 106 browser checks, and 43 integration tests. The default fixture skipped eight HTTP and MCP checks and 26 browser checks scoped to other fixtures or viewports. Hosted HTTPS sign-in, setup credential issuance before a build, Supplier onboarding through adoption and withdrawal, both XML recovery modes from a 0.1.10 backup, and the companion website XML audit on `3ae28fb` passed. Live Platfolio hosting remains on hold.

## Shared workflow ownership with TreeSeed beta.28

TreeSeed `0.1.0-beta.28` passed the full local standalone audit and the tagged CI release audit. The coverage includes account changes, linked editions, publication and withdrawal, XML transfers, backup, recovery, and test-copy. The registry archive matches the CI-tested archive byte for byte. The tagged main commit is `057cf601c62a90de84b90891a6419c9550dc3bfa`, the npm integrity is `sha512-QGVscfFir5Y46CrdJubFrTL2GKoNcpgtuczHZAIYESVtAaxZ+3/qaYCbYlxkolUuz0UUARlYqxTThU73c8DL1w==`, and the published image is `ghcr.io/fractalsynapse/treeseed@sha256:8289c3b79f248c60da190f52f4e73681be02d978325b3ce9ad9b95c58c70ec10`. [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50591373314) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.28)

TeamSeed pins the public registry version and uses the selected TreeSeed services for the working-group directory, document selection and search, public records, XML import, workspace identity and shared request context. The registry-backed rehearsal image is `sha256:3340447eb5c8ad8685a88ed4885b6acda84620728b78b69f5238ec71a54d7f41`, with cooperative profile digest `b8bb498d0d987450378a1a14db9853d30c69b1cab147e15ac5db636c17af0c97`. It contains all 587 files from the published SDK. The approved catalog bytes, 56 Astro bindings, 185 operation IDs, founding CLI command and ordered migration checksums match released TeamSeed `0.1.9`. [Cooperative lock](../profiles/cooperative/cordis.lock.yml) · [Plugin inventory](plugins.md)

All 114 route entry outcomes and 110 paired route screenshots matched the released image. Ten additional captures of seeded public and private readers, edition comparison and revision, two Riverbend sign-in captures, and 16 Historical knowledge recovery and test-copy captures matched exactly. The route pass includes eight unavailable-record states. Both XML restore modes recovered the reviewed graph and retained bytes from the `0.1.9` backup. Hosted HTTPS sign-in passed.

The live suite passed 30 HTTP and MCP checks, 106 browser checks and 43 integration tests. The default fixture skipped eight HTTP and MCP checks and 26 browser checks scoped to other fixtures or viewport conditions. The companion website fixture at `3ae28fb` passed the integrated audit, including eight XML recovery captures at zero pixel tolerance. Live Platfolio deployment remains on hold.

## Shared sign-in, restore, and invitation queue with TreeSeed beta.27

The local candidate uses TreeSeed’s `workspace-sign-in` plugin for provider redirects, callbacks, reauthentication, and linking. Its shared Historical knowledge service restores the archive in the import transaction. TreeSeed’s identity schema owns invitation delivery jobs and their transitions. TeamSeed contributes founding proof, invitation eligibility, cooperative account recovery, archive evidence, and admission outcomes through Cordis. [Plugin inventory](plugins.md)

This candidate follows the fresh-schema procedure. It moves the invitation queue from the TeamSeed baseline to TreeSeed’s identity migration set. To carry forward a `0.1.8` installation, export Historical knowledge from the released image and restore it into a fresh database. Keep the released image and its original database, realm, and artifacts together. Live Platfolio deployment remains on hold.

TreeSeed `0.1.0-beta.27` was promoted through staging and main, then published through tagged CI from `08fcc47ee2a6f6d46fccc5810ea82b4397686f79`. The public npm archive matches the CI-tested archive byte for byte. Its integrity is `sha512-c16L8MseKDrAlxxw0KY2SVT5hqaDiospr9y8Yd7/rPq7acjEYFoanLijBST9UrIpSE9VLkaxbxpzZQ2aZbjxbg==`. The published image is `ghcr.io/fractalsynapse/treeseed@sha256:c69d26fe21ecf2fbd34fbc2acb65d1d8527f3fb6c716ea006fde3e967f100cf6`. TeamSeed pins the public registry version in its npm lock and resolves the cooperative profile against that installation. [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50579025624) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.27)

The registry-backed TeamSeed rehearsal image `teamseed-local:beta27-registry` has local image ID `sha256:4dc1b41e0d02f78d7a30392082ce86f9c677041e1a9d4d321dd68954cf6f0e9c`. Its cooperative profile digest is `e47d280ec0c86bf155838ee84fa8da53b0aa97675ad328cbd93d829bcfd9ee19`. All 583 SDK files in the image match the published beta.27 archive.

Compared with the published `0.1.8` image, all 114 route outcomes, 110 route-entry screenshots, and two Riverbend sign-in screenshots matched exactly. The sitemap, OpenAPI and MCP files, 56 route bindings, 185 operation bindings, CLI command contribution, and 98 browser assets also matched. The route-entry pass includes eight unavailable-record states. The live suite passed 30 HTTP and MCP checks, 106 browser checks, and 43 package integration checks. Hosted HTTPS and the companion website audit passed, including eight exact XML outage and retry captures. Recovery and test-copy restored the same backup from `0.1.8`, preserving the reviewed graph and saved bytes. All 16 paired restore screenshots matched exactly.

The live invitation retry passed with a valid worker expiration while the captured screen retained its pinned date. The candidate and `0.1.8` matched all 12 desktop and mobile managed-invitation captures exactly. Both images reproduced the same differences against the older approved artwork. Both also passed the broker verification, disable, and re-enable scenario after its recovery assertion was aligned with the current disabled-broker page.

Both repositories passed `npm test`, and the independent packed consumer built and booted. TreeSeed’s full standalone publishing audit passed locally, in production CI, and against the released image pulled by digest. It covered credentials, linked publication and withdrawal, XML import and export, backup, recovery, and test-copy. The existing local TreeSeed containers were restarted and verified healthy after the disposable audit.

## Registry-backed ownership baseline

TreeSeed `0.1.0-beta.26` passed development, staging integration, main production, and tagged release CI. The release uses main commit `9f35139e9e1a3a3c396cbd807b4f602ce3bd5bec` and image `ghcr.io/fractalsynapse/treeseed@sha256:29578ee7750501603c9f34872c34adc4496d9bfb485652bbe092f7be337495a0`. Tagged CI verified the npm package from a clean derivative and the published image pulled by digest. [TreeSeed staging PR](https://github.com/fractalsynapse/treeseed/pull/32) · [TreeSeed main PR](https://github.com/fractalsynapse/treeseed/pull/33) · [Tagged release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50557584576) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.26)

TeamSeed pins `@fractalsynapse/treeseed@0.1.0-beta.26` with npm integrity `sha512-MU67aCaX1OQJAr+DC9cNRnZ/gYtJquDS8jXrC8ly3ivqWHuEPUIKBu2vYPOqJZmcn2V3VYsRDfcpSh71MjOcgA==`. The registry tarball matched the CI archive byte for byte. The standard TeamSeed Dockerfile built `teamseed-local:beta26-registry` at `sha256:d6394ba693856b6c71dc4b1d4ba3391d31d23e9e79ceed2f2d66392e4725007e`. Its cooperative profile digest is `82f4c34db2394329d0f80050e6b02488d2dab466daabfc8fbb1fcd8ebff26c56`. The local image contains all 574 files from the reviewed SDK. [Cooperative lock](../profiles/cooperative/cordis.lock.yml)

The registry-backed TeamSeed image matched the `8306e35` control byte for byte on the approved sitemap, OpenAPI, and MCP catalogs. All 114 route outcomes, 110 route screenshots, 10 reader and editor screenshots, and both Riverbend sign-in screenshots matched exactly. The full suite passed 30 HTTP and MCP cases, 106 browser cases, and 43 integration tests. Hosted HTTPS sign-in, both Historical knowledge restore modes, the pre-build setup credential command, and Supplier onboarding adoption through withdrawal passed. The website audit passed all eight XML recovery screenshot comparisons.

The populated workflow comparison matched all 187 screenshots. The strict artwork gate reproduced the control’s existing reference differences, missing scenarios, and returned-receipt assertion failure. Those references remain open for review.

The final integrated staging audit used website staging `3ae28fb` and TeamSeed staging `955e1ac`. The website fixture provisioned both working groups through TreeSeed with their expected IDs and order. The audit passed all eight desktop and mobile XML recovery comparisons at zero pixel tolerance. To reproduce it, set `TEAMSEED_AUDIT_FIXTURE=fractalsynapse`, point `TEAMSEED_WEBSITE_CHECKOUT` at the website revision, and run `npm run audit -- phase-4-website` with the TeamSeed image built from `955e1ac`. [Website fixture PR](https://github.com/fractalsynapse/website/pull/8)

## Fresh ownership baseline rehearsal

The controls for this rehearsal are TreeSeed `dd73c66`, TeamSeed `8306e35`, and the Fractal Synapse website `ecfa88c`. Use the earlier release tags and their schema ledgers to reproduce the controls. The candidate starts on an empty PostgreSQL database. To retain existing records, export XML with the previous image and restore it on a fresh installation with its own identity realm and artifact volume. Keep the previous image and its original database, realm, and export volume together for rollback.

TreeSeed owns workspace initialization, scoped working groups, participant and grant access, runtime transport, the shared sign-in routes, and the broker settings panel. Its publishing services own draft-task selection, public pagination and Markdown packs, import staging and verification, the backup job queue, archive artifacts, and template publication. TeamSeed supplies cooperative authority, founding and invitation handoffs, ballot and review priorities, OGSM relations, record graphs, and citation projections. Its `cooperative` profile selects the approved catalog and inherits TreeSeed’s gateway and working-group provider. The Fractal Synapse acceptance fixture seeds its groups from the website checkout through that provider. [Plugin inventory](plugins.md)

Both local candidate images contain the same 574 files from the TreeSeed SDK archive. The archive has SHA-256 `fee34c2dc219052916a0b900279731531b510c4838a41d8649e47b178514eba6` and integrity `sha512-EqVkyMZldhvf8CLwn//7X7Bl7JMtB40Uoq0T7b+Ib6EqyGsmmCFMRc5DvMqctx6bJusEspIQx7RTPsB/4sFf4w==`. The TeamSeed sitemap, OpenAPI, and MCP catalogs in the image match the pinned control byte for byte. The resolved route patterns, operation IDs, and plugin command requirements also match.

| Local artifact | Image ID | Profile digest |
| --- | --- | --- |
| `treeseed-ownership:completed` | `sha256:48ec028758196260650d807abdc6fa4e024850477b2cd460a1f3b24634461dea` | `34774e7bf02a870ce951f822f9b4dc06b8dde135839714785d21e0e5fc3e2b99` |
| `teamseed-ownership:ownership-complete` | `sha256:5e8852e5cb7b27d2bb55f82421401b6020845ac86d75c62139e54348128799e5` | `946427d9e242780cd71c477e0475a393eec27ca6b4647e43b73cae66e21dcd93` |

The cooperative migration lock lists `001_publishing_core.sql`, `007_shared_workspace.sql`, `008_shared_identity.sql`, `010_shared_xml.sql`, `009_oidc_handoffs.sql`, and `001_teamseed_governance.sql` in order. The publication lock adds its four standalone migrations after `001_publishing_core.sql`. Restarting `trsd serve` applies this ordered ledger before readiness. [Cooperative lock](../profiles/cooperative/cordis.lock.yml)

Use the following single-stack commands with an empty disposable PostgreSQL database, a separate realm, and temporary artifact storage. For the XML rehearsal, create a private local directory for each product, then set `TREESEED_TRANSFER_FIXTURES` or `TEAMSEED_HISTORICAL_AUDIT_DIR` to its path. Set the corresponding audit image to the control when generating the file and to the candidate when restoring it. Both restore suites exercise recovery and test copy.

| Product | Generate from the control | Restore with the candidate |
| --- | --- | --- |
| TreeSeed | `npm run audit:publishing -- backup-source` | `npm run audit:publishing -- backup-restore` |
| TeamSeed | `npm run audit -- historical-xml-source` | `npm run audit -- historical-xml-restore` |

The local archive used version `0.1.0-beta.25` during prerelease rehearsal. The local image IDs above identify those review builds. The registry-backed images are recorded in the preceding section.

The source checks and the independent packed consumer passed. The TeamSeed review build at `sha256:7fb3a18326e404ddc00bd3d43bd9f5e6f90f925b3d8fecdf176819d14e5c9c19` issued a setup credential before an Astro build. The final TeamSeed candidate passed Supplier onboarding through adoption, exact public reads, and withdrawal. The adoption audit forced an evidence write failure and verified that neither the decision nor the effective edition survived it. It restored the backup produced by TeamSeed `8306e35` into fresh databases in recovery and test-copy modes and verified the exact record graph and saved artifact bytes.

The final TreeSeed candidate passed its full publishing audit. It also restored XML produced by the `dd73c66` control in both recovery and test-copy modes. The cross-version checks verified exact edition XML, saved export bytes, membership scope, and public withdrawal. A simulated artifact promotion failure verified safe reuse of already-promoted bytes on retry.

A paired run seeded the invitation, proposal, review, ballot, vote receipt, decision, recovery and publication-preview detail routes. All 187 captures matched at zero pixel tolerance on the review build. The strict artwork gate reported the same 147 visual differences, 24 missing scenarios, and returned-receipt assertion failure on the control and review build. These references remain open for review.

The final TeamSeed candidate moves browser callback, logout, and session rotation into the TreeSeed identity service. It matched the pinned control on all 114 route outcomes, 110 route screenshots, 10 focused reader and editor screenshots, and both Riverbend sign-in screenshots. Its workspace and membership browser run passed 24 cases. Its full suite passed 30 HTTP and MCP cases, 106 browser cases, and 43 integration tests. The default fixture skipped eight HTTP and MCP cases and 26 browser cases. Hosted HTTPS sign-in, the fresh founding welcome, and bundled identity verification passed. All eight website XML recovery screenshots matched their references. Startup rejected both the obsolete and prior release ledgers. The lifecycle audit verified ordered readiness, forced migration rollback, and successful retry on the same disposable database.

The rollback rehearsal booted the TeamSeed control, created and checksummed a saved XML backup, and tried the final image against that database. The final image rejected the prior ledger. The control then returned to readiness on its original database, realm, and artifact volume with the same saved XML checksum.

| Concern | TreeSeed | TeamSeed |
| --- | --- | --- |
| Application | `trsd build`, `migrate`, `serve`, Cordis lifecycles, request routing, HTTP and MCP gateways | Catalogs, authorization and wire policy, origin and identity configuration, route contributions and governance controls |
| Books and releases | Common PostgreSQL documents, exact editions, effective-edition history, release timeline, preview digests, confirmed and withdrawn releases | Governance document kinds, scopes, review and effective-date policy, evidence and relationships from ballots, chambers and OGSM |
| Reading and sharing | Shared Astro frame and book reader, Markdown and section anchors, edition comparison, Markdown, XML and retained archive storage, export streaming and XML snapshots | Brand and reference labels, governance content and citations, cooperative XML templates and Historical knowledge record selection |
| Database | Publishing baseline and locked transactional migration runner | One fresh governance baseline referencing the core tables |

## Plugin layout

The cooperative profile inherits TreeSeed’s runtime and feature services. TeamSeed contributes 25 cooperative Astro pages and inherits 31 route bindings from TreeSeed. TreeSeed selects the account, notices, search, workspace and fallback templates for the cooperative catalog. The profile selects zero core provider replacements. The build checks page and schema ownership and exact agreement with the approved HTTP and MCP catalogs. The generated lock drives both Astro and startup. [Plugin inventory](plugins.md) · [Cooperative profile](../profiles/cooperative/cordis.yml) · [Ownership check](../scripts/check-platform-extension.ts)

| Cordis contribution | TeamSeed responsibility |
| --- | --- |
| Installation and product | Cooperative installation, approved catalogs, route bindings, request and principal policy, and governance migrations. The product selects the TeamSeed catalogs and transport policy. |
| Draft review, proposals, deliberation, voting, ballots and decisions | Scope, evidence and decision rules, including delegation to TreeSeed for document versions. |
| Membership and access | Chamber admission, invitations, membership, affiliation, representation, grant eligibility and cooperative identity recovery. |
| Progress | Measures, observations, progress updates, project scope and project-to-strategy links. |
| Founding | Cooperative onboarding and its submitted proof, including the `trsd setup credential` command. |
| Publishing and account bindings | TeamSeed supplies its public contracts, authority, identity and adoption evidence. TreeSeed registers and executes the shared operations against those contracts. |
| XML projections | Cooperative templates, the governed document graph and Historical knowledge record selection. TreeSeed owns current-series and public-snapshot lifecycle, pin checks, backup scheduling, archive assembly and artifact handling. |

The `teamseed-product` contribution selects the approved TeamSeed catalogs and request policy and binds the existing sign-in paths. TreeSeed registers the shared identity, workspace, grant, notice, search, document, publication, Markdown and XML operations. The resolver mounts the relevant route and operation providers and their storage dependencies from the inherited profile. TeamSeed supplies the cooperative authority, labels and record projections through typed services. [Product contribution](../packages/runtime/src/product-policy.ts) · [Cooperative profile](../profiles/cooperative/cordis.yml)

TeamSeed Cordis components declare `publishingDataAccess` where they use it. Plugins pass narrow parts of the selected service contract to their feature functions alongside the unmodified PostgreSQL pool or transaction. Cross-domain queries join through TreeSeed’s named read projections. Idempotent writes, edition adoption, and XML restore use the operation’s current transaction. TeamSeed’s build guard checks shared table ownership and rejects publishing dependencies attached to an executor. [Installation plugin](../packages/runtime/src/installation-plugin.ts) · [Ownership check](../scripts/check-platform-extension.ts)

TreeSeed owns browser handoff storage, OIDC exchange, session lifecycle, reauthentication, credential changes, and Keycloak realm presentation updates. TeamSeed binds those services to its verified participants, invitations, founding proof and identity-recovery dispositions. The `teamseed-historical-records` plugin provides the cooperative XML vocabulary, graph, workspace and backup authorization. The inherited [Historical knowledge plugin](https://github.com/fractalsynapse/treeseed/blob/main/packages/knowledge/src/xml/historical-plugin.ts) owns the backup service, worker lifecycle, start and status operations, and artifact promotion. Historical knowledge excludes live browser sessions. [Cooperative sign-in policy](../packages/access/src/cooperative-sign-in.ts) · [Cooperative account bindings](../packages/access/src/cooperative-account.ts)

### Shared workflow ownership rehearsal

The candidate moves 75 operation bindings from TeamSeed to TreeSeed. It uses the released TeamSeed 0.1.6 image at `sha256:9ac4c608a8f73702b8f70849d96c832c7d1878eb7eae0c1b7b04e9affe4a150f` as its control. The route IDs and patterns, operation IDs, CLI commands, and ordered migration checksums match. The sitemap, OpenAPI and MCP catalogs match byte for byte.

| Local image | Image ID | Profile digest |
| --- | --- | --- |
| `treeseed-local:ownership-final` | `sha256:70ed89e897ea0d9e545af77313500e10d664fe951fd1636362913749cc571597` | `819bf8f0cd0fd65ac45a5c36a1f1483d771a0df21ba712599195d0501a041c8c` |
| `teamseed-local:ownership-final` | `sha256:b3db3b6e97424ecc5ecffaed72ce9ae569d86838c4771bc64a129daf44dd8e30` | `f1c4026f88fd9aad713a093279237f187778a519ad500adc3cb40c7c828f60ee` |

The local SDK archive has SHA-256 `f07532ba65bc1fadf2d9eb2662c0bb80e12abbe66c8a659e30a64bd969ba1d21`. Both images contain the same 547 shipped runtime files. That rehearsal used a local SDK install. TeamSeed staging pins the published `@fractalsynapse/treeseed@0.1.0-beta.24` with npm integrity `sha512-MEGHq6280Qn6967YdIzL1i0AfAFRLJHjhD+lTVX1Ofq5Kgje1TDa3o7POVZrjLJym9HRx7US+5ZVu2XyehJEpg==`. The downloaded npm archive matches the separately packed beta.24 candidate. [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50418244310) Live Platfolio deployment remains on hold.

Both `npm test` runs and the clean packed consumer passed. TreeSeed's disposable audit exercised accounts, linked editions, publication and withdrawal, XML transfers, recovery and test-copy. TeamSeed matched all 114 route outcomes and 164 route and focused captures at zero pixel tolerance. Its default suite passed 30 HTTP and MCP checks, 106 browser cases, and 43 integration tests. It skipped eight HTTP and MCP cases and 26 browser cases in that fixture. Separate runs passed hosted HTTPS sign-in, Supplier onboarding through publication and withdrawal, Historical knowledge recovery and test-copy with the exact graph and retained bytes, and identical XML delivery through the companion website.

The populated cooperative routes contributed another 171 exact captures. Riverbend added ten exact captures, including the current sign-in and its redirect. In total, all 345 paired screenshots matched release 0.1.6. Both images reproduce the older artwork differences and the returned-receipt, Riverbend sign-in heading, and retired Markdown preview assertions. The current Riverbend sign-in and default private receipt workflows passed.

The scoped authority grant and revocation check and the notice pause and restart check passed. The opt-in broker test verified and disabled the broker on both images, then failed on the same recovery heading assertion. The control and candidate showed the bundled `Recover sign-in` page while the test expected `Recover access to a linked account`. The browser test reverified the broker in its cleanup.

### Feature inheritance rehearsal

Both candidate images use the same locally packed SDK. The TeamSeed control is release `0.1.6` at `sha256:9ac4c608a8f73702b8f70849d96c832c7d1878eb7eae0c1b7b04e9affe4a150f`. The images agree on all 56 Astro route IDs and patterns, 185 operation IDs, contributed CLI commands, and ordered migration checksums. The approved TeamSeed sitemap, OpenAPI, and MCP catalogs are byte-identical. All 114 desktop and mobile route entry outcomes matched, including their status codes and redirects. The 110 route captures and 54 focused reader, editor, account, and publication-preview captures matched at zero pixel tolerance.

The local TreeSeed image ID is `sha256:fbba77d0e54c43bfe6273c73e2969d2ec08659bb393bfca33b80b17a43cc65ed` and its publication profile digest is `26894b6396bead664529cc778807b63504c1571d39c88e7d88036efa464efb3e`. The local TeamSeed image ID is `sha256:dca5bd3e62c72cf19deceb379768b9d95d5af21f763b5e223ccebf1f554674d2` and its cooperative profile digest is `8482fb1c47f8e650e09717f644b0e140acca9a0ebbd571110419dd62a66f5340`. The packed SDK SHA-256 is `70141277d9d319d4b64080528cff6785cc757e4442b2cfc2729b452e36f5356a`.

Both source test suites and the packed consumer passed. The consumer inherited the publication profile, added an Astro page, HTTP operation, and MCP tool, and selected independent page and service replacements. Replacing the library and workspace pages preserved sign-in, downloads, and theme assets. TreeSeed’s full audit covered account changes, linked editions, release and withdrawal, XML import and export, and backup restore in recovery and test-copy modes.

The TeamSeed image passed 30 HTTP and MCP checks, 106 browser cases, and 43 integration tests. The default fixture skipped eight HTTP and MCP cases and 26 browser cases. The disposable hosted stack passed HTTPS sign-in. The adoption audit followed Supplier onboarding through publication and withdrawal. Historical knowledge recovery and test copy retained the exact graph and artifact bytes. The companion website streamed the same public XML bytes as TeamSeed.

Eight Riverbend captures matched release `0.1.6` exactly. The older artwork differs on both images for Organization settings, Account recovery, and the exact public edition. Both images reproduce the legacy sign-in heading assertion and the retired Markdown preview interaction failure in the public library gate. Two additional captures of the current Riverbend sign-in page matched exactly, and both images passed the neutral installation and bundled sign-in checks.

Paired workflow fixtures exercised the populated invitation, proposal, proposal review, ballot, vote receipt, decision, and identity recovery routes, with publication preview checked separately. All 171 detail captures matched exactly. The workflow suites reproduced the same older artwork differences and the same returned-receipt assertion in both images. The default live browser suite passed the private vote receipt workflow.

### Registry pin for beta.23

TeamSeed pins `@fractalsynapse/treeseed@0.1.0-beta.23` with npm integrity `sha512-PQzf8BnVZTYUjh04/1PijXQBvx8FDJTSzabmI4sbBnowsOktks6/2ExdqplmQDgUmxwc4nFVcHxiBPVthNFxdg==`. The public archive matched the CI-tested artifact byte for byte. The standard TeamSeed Docker build installed that pin through `npm ci`. Its local image is `teamseed-local:beta23-registry` at `sha256:9a76cdcba40ea27e9f09a831bd2e57068bc0a8bbdd915abad69911a43765f504`. Its cooperative profile digest is `426d4f7d0590904a726e8bdb688c5ec0e7b922b2a87ad302c6e5d460d9938b69`. [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50401716340)

TreeSeed’s tagged CI verified the published image at `ghcr.io/fractalsynapse/treeseed@sha256:0516058bc08f82b91d03b751a1cbe462b0276547ea8db8680addab97020940ed` and recorded the digest against main commit `63cc0071294d300e186bb9675cc497fcb1199d99`. [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.23)

The registry-backed TeamSeed image repeated the rehearsal against the same `0.1.6` control. All 114 route entry outcomes and 345 screenshot pairs matched exactly. The approved catalogs, 185 operation IDs, CLI commands, and ordered migration checksums matched. The older artwork and interaction failures reproduced on both images. The complete local live suite, hosted sign-in, adoption and withdrawal, Historical knowledge recovery and test copy, companion XML delivery, and current Riverbend sign-in passed with the published pin.

## Registry-backed YAML profile rehearsal for beta.18

This rehearsal pinned `@fractalsynapse/treeseed@0.1.0-beta.18` from the public npm registry. The downloaded package matched the artifact tested by tagged TreeSeed CI. The standard TeamSeed Dockerfile installs the exact pin with `npm ci`. The shared launcher applied the same migration files and ordered ledger as the previous release. [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/49975885331)

The npm integrity is `sha512-lR1K+gShVOrrK5H/MuGNO/Mh6BCGE1iK34HBIooPJHiCrGFLX8P381GDdnVq9wLzgvqXhsHPFyeyWxyfvfVjqw==`. The registry-backed local TeamSeed image is `teamseed-local:beta18-registry` at `sha256:4cbc57c392b6962cbb40866125a95a249f61895ba4e033d7701f3660f1144975`. Its cooperative profile digest is `9110b68e84a41069822714934e0f9951bca32ecde3531568a24004d298ec6bfe`. All 99 browser assets match TeamSeed `0.1.1` byte for byte, and the ordered plugin, route, operation, command, and migration rosters match the previous profile.

The registry-backed image passed the approved contract check, 39 unit tests, 12 visual-gate tests, and the production build. Its disposable stack passed 30 HTTP/MCP checks, 106 browser cases, and 43 integrations. It also passed HTTPS sign-in behind local ingress. The default suite skipped eight HTTP/MCP cases and 26 browser cases scoped to other fixtures or viewports.

### Earlier local archive rehearsal

The local image `teamseed-local:yaml-profiles` resolves to `sha256:087498044d9ae3fc5b4580cf20b813439ccb804f6eab6a9d8617e23dd951f42b`. Its cooperative profile digest is `6cd4ef3d18ba22cdd113d125a49eff12c44938d80685a9e37280152cc8bf108a`. All 99 browser assets match the published `0.1.1` image byte for byte. The selected routes, operations, CLI command, and migrations have the same IDs and order as the preceding profile.

The candidate passed 30 HTTP/MCP checks, 106 browser cases, and 43 integration tests. The default suite skipped eight HTTP/MCP cases and 26 browser cases scoped to other fixtures or viewports. The lifecycle audit proved readiness after a database restart, rejected a reversed ledger, and verified rollback and retry. The setup credential command ran before the Astro build. A disposable hosted stack passed HTTPS sign-in through local ingress. Ten desktop and mobile captures matched the archived `889526b` control at zero pixel tolerance across the public library, exact edition, and signed-in Supplier onboarding reader, comparison, and revision editor. The adoption audit kept Supplier onboarding’s exact records connected through publication and withdrawal. The companion website audit passed bookmark and sign-in redirects, exact reads, XML byte parity, and the current XML outage and retry flow.

## Fresh installation rehearsal

Use a separate PostgreSQL database, Keycloak realm and artifact storage for each installation. The candidate starts with fresh migration histories. The earlier releases and their data remain available in their own checkouts or Compose projects.

```sh
npm ci
npm test
npm run build
docker compose -p teamseed-candidate up --build --wait
docker compose -p teamseed-candidate exec app ./node_modules/.bin/trsd setup credential
```

For a release, install the approved exact npm version and regenerate `profiles/cooperative/cordis.lock.yml` after updating the npm lock.

```sh
npm ci
npm test
./node_modules/.bin/trsd plugin check
./node_modules/.bin/trsd build
```

Use a fresh PostgreSQL database for recovery. In TeamSeed setup, choose Historical knowledge recovery, upload the saved XML, review the identity proof and retained files, and commit the recovery. Test copy uses the same reviewed XML with its own disposable installation and identity realm. [Fresh recovery audit](local-development.md#run-a-single-stack-audit)

Use [the single-stack runner](local-development.md#run-a-single-stack-audit) for the disposable Fractal Synapse and Riverbend profiles. Run the adoption, hosted, lifecycle, historical XML, and external website cases against the candidate image. For visual acceptance compare the indexed states to the approved artwork and the paired baseline `889526b` at zero pixel tolerance. The [composition capture script](../tests/visual/composition-parity.mts) covers public and signed-in reader and editor states.

## Release and launch handoff

**Live Platfolio deployment is on hold.** Both current release images are published and verified for Linux amd64. TeamSeed `0.1.8` pins the published TreeSeed SDK `0.1.0-beta.26`.

| Launch candidate | Tagged source | GHCR image | Profile digest |
| --- | --- | --- | --- |
| [TreeSeed `0.1.0-beta.26`](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.26) | `9f35139e9e1a3a3c396cbd807b4f602ce3bd5bec` | `ghcr.io/fractalsynapse/treeseed@sha256:29578ee7750501603c9f34872c34adc4496d9bfb485652bbe092f7be337495a0` | `publication` `a2d76167e8f3c0a48f7cf6f5150abf06b47182d33a1a65cf5b22e8247a270b43` |
| [TeamSeed `0.1.8`](https://github.com/fractalsynapse/teamseed/releases/tag/0.1.8) | `32b8165bcb78ad150cf64d67ecf8e1ebb594558c` | `ghcr.io/fractalsynapse/teamseed@sha256:c8673872d49181d60df2bb41a16ef929de1a259aed7a8d92f62d70f2e0ed698f` | `cooperative` `84724880ac4d3e0e9e90757ff16b94a2a4701d62c8942fe4fd88c6e35d7d5ea8` |

Both GHCR tags match their GitHub release’s `component-release.json`. TreeSeed CI verified the npm package from a clean derivative and ran the publishing audit against the image pulled by digest. TeamSeed CI rehearsed hosted HTTPS before publication and again against the published image pulled by digest. [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/50557584576) · [TeamSeed promotion PR](https://github.com/fractalsynapse/teamseed/pull/58) · [TeamSeed release CI](https://github.com/fractalsynapse/teamseed/actions/runs/50570601724)

### Launch through Platfolio

Import each tag’s `compose.platfolio.yaml` and `.platfolio/hosting.yaml` and select the verified prebuilt `app` from its release metadata. The tagged definitions compiled locally for staging and production with Platfolio `ffc94daa`, fixture origins and named Vault inputs. The plans selected managed PostgreSQL with all five app mappings, HTTPS with `/readyz`, and a persistent export disk mounted at `/var/lib/treeseed/exports`. The shared `trsd serve` command applies migrations and preparation hooks during startup. The plans require no pre-deploy job. The target Platfolio workspace and provider remain unverified.

| Product | HTTPS container port | Identity and reader settings |
| --- | --- | --- |
| TreeSeed | `4322` | Set the origin, Keycloak issuer and `treeseed-web` callback at `/auth/callback`, initial admin email, account service client and email delivery. For the built-in reader, map `TREESEED_PUBLIC_READER_ORIGIN` to the same HTTPS origin as `TREESEED_ORIGIN`. The tagged Compose declares this input without a value, and the checked Platfolio planner requires one. TreeSeed serves the reader locally when the origins match. [TreeSeed hosting guide](https://github.com/fractalsynapse/treeseed/blob/0.1.0-beta.26/docs/platfolio.md) |
| TeamSeed | `4321` | Set the origin, Keycloak issuer, `/auth/oidc/callback`, realm theme, account service client and SMTP. Configure the companion website and external reader only for installations that use them. [TeamSeed hosting guide](platfolio.md) |

1. Confirm the workspace, Railway connection, staging and production HTTPS origins, and the target provider’s ability to pull both pinned images. Review each product and environment’s own PostgreSQL database, Keycloak realm and export disk. Map origins and public values and select the named Vault inputs for account and email credentials. Configure callback URLs and the appropriate Keycloak theme for each realm.
2. After deployment approval, launch staging with fresh databases. Confirm `/readyz` after startup migrations. Exercise HTTPS sign-in and email, a scoped write and exact reads and exports. In TreeSeed, publish and withdraw a linked collection. In TeamSeed, exercise founding, adoption, exact citations and Historical knowledge export or recovery. If using the companion website, verify its exact reader and XML delivery. Confirm export persistence across an app restart.
3. Before carrying data forward, rehearse XML restore into a fresh database using the source installation’s backup. TeamSeed `0.1.7` storage should be carried forward via Historical knowledge export and restore. Keep the previous image, database, identity realm and artifact storage together as the rollback point. Reconcile later writes before restoring a coordinated snapshot.
4. Review the staging evidence and plan before approving production. Record the exact image and profile digests and provider resource IDs. Repeat the readiness, identity and workflow checks before opening traffic or delivery.

The paired TeamSeed captures matched the control. The existing strict artwork differences, missing scenarios and returned-receipt assertion remain open for review. [Parity evidence](#registry-backed-ownership-baseline)

### Earlier startup-migration evidence

| Release | Tagged source | GHCR image |
| --- | --- | --- |
| [TreeSeed `0.1.0-beta.18`](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.18) | `69a0be396018c1ec654abd96dfcb6654904e42b3` | `ghcr.io/fractalsynapse/treeseed@sha256:395ed689a01f15f2e1e32a87afc85c00ee1d7e3dc6b643aeab62b2c027c52b99` |
| [TreeSeed `0.1.0-beta.17`](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.17) | `123ec49a64563e1dc81492083f6b67ea7c7e4aeb` | `ghcr.io/fractalsynapse/treeseed@sha256:7f7e0b20a336a31c2f1a15f4d241059c5d671480d07940b9388549f70c440645` |
| [TreeSeed `0.1.0-beta.16`](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.16) | `7b71bb5bc2fa950d717163bed93ce77d2ee9fe34` | `ghcr.io/fractalsynapse/treeseed@sha256:3355757bd96372068097ab4409e0e41adc5bba8a49b44d4c543a0ab9cd153481` |
| [TeamSeed `0.1.1`](https://github.com/fractalsynapse/teamseed/releases/tag/0.1.1) | `947d6c8b79f9623291f91aad973f13003f485b86` | `ghcr.io/fractalsynapse/teamseed@sha256:51d1a7b444d7a383b0473fe901de4db1ff01854d26a3b79903e7535e4e7ec5ae` |

TeamSeed `0.1.1` pins `@fractalsynapse/treeseed@0.1.0-beta.16`. Its `cooperative` profile digest is `fc65e5b32f14cac937ee54743267deddf06112080a887e72f1234a450e92c1ca`. TreeSeed’s `publication` profile digest is `0bacc03f5f8b06a0c932087b31f9bc9b25aefca6c1515e3372421f5cea9b4db8`. TeamSeed’s tagged CI passed its hosted HTTPS rehearsal before publishing and again against the exact GHCR image pulled by digest. Both images are available on GHCR for Linux amd64. [TeamSeed release CI](https://github.com/fractalsynapse/teamseed/actions/runs/49954209183) · [TreeSeed release CI](https://github.com/fractalsynapse/treeseed/actions/runs/49942893807)

The public `0.1.0-beta.17` archive matches the tested CI artifact byte for byte. Its npm integrity is `sha512-p48jrloW3oy2L/ycOnsy7v5jn25y3PUDhYhgxEimVVaZLpM0TnPMLTCavNUHbJrBrYJq8uXus+4KnwaMSljfNw==`. The `publication` profile digest is `04a1deda69b2a43ec6dbed7448e806abe3881b8723a848b2bfe0ead8a1317481`. The TeamSeed candidate’s `cooperative` profile digest is `b9a77a3f7c32c6b80c3ae363aa3b01bc8e02b34997627144bde61bdce1b983aa`. [TreeSeed beta.17 release CI](https://github.com/fractalsynapse/treeseed/actions/runs/49962890061)

The local `0.1.0-beta.17` candidate passed TreeSeed’s publishing audit and TeamSeed’s hosted HTTPS audit on fresh PostgreSQL databases. TeamSeed installed the packed candidate in a clean consumer and started through its ordinary image command with the separate migration service removed from the rehearsal. A forced migration failure rolled back the schema and blocked startup. The reviewed image then started successfully against that same database. Both images contain the same compiled TreeSeed runtime. All 99 TeamSeed browser assets match the published `0.1.1` image byte for byte. Platfolio’s compiler produced both environment plans locally with no pre-deploy command. Target staging remains unverified.

After TreeSeed published, a clean registry install rebuilt TeamSeed’s production image as `teamseed-local:beta17-registry` (`sha256:bd76c0606fefc18cdf59a8251ab8dc6fdc8ed93b3150a4fe113258d5b5b6d67d`). All 183 files from the published npm archive match both images, and all 99 TeamSeed browser assets again match `0.1.1`. TeamSeed passed its source checks, hosted HTTPS, setup credential before an Astro build, migration rollback and retry, 30 live HTTP and MCP cases, 106 browser cases, and 43 integration cases. The default suite skipped eight HTTP and MCP cases and 26 browser cases scoped to other profiles or environments.

## Published TreeSeed 0.1.0-beta.16

TreeSeed promoted through staging PR #12 and main PR #13. Tagged CI verified `7b71bb5`, published `@fractalsynapse/treeseed@0.1.0-beta.16` to npm’s `next` channel with provenance, and published `ghcr.io/fractalsynapse/treeseed@sha256:3355757bd96372068097ab4409e0e41adc5bba8a49b44d4c543a0ab9cd153481`. The public npm archive, the tested CI archive, and the local rehearsal archive match byte for byte. The official release metadata identifies that image and commit. [Staging PR](https://github.com/fractalsynapse/treeseed/pull/12) · [Main PR](https://github.com/fractalsynapse/treeseed/pull/13) · [Tagged CI](https://github.com/fractalsynapse/treeseed/actions/runs/49942893807) · [Release metadata](https://github.com/fractalsynapse/treeseed/releases/tag/0.1.0-beta.16)

TeamSeed installed the registry package with an empty npm cache and rebuilt with its standard Dockerfile. The image `teamseed-local:beta16-registry` has ID `sha256:9f9436d745e041297901a3ee66b10e9269884f8ae0d3c65185f7517d35aca792`. The npm lock preserves the reviewed package version and integrity. npm normalized the order of the command aliases in the lock, so the rebuilt web stamp records profile digest `313434a46e36f9cdb5311f0aaa879f12bf0adcad934f282f73b59cd024e6c517`. The image contains all 183 registry SDK files. All 99 browser assets match the local rehearsal byte for byte. The registry-built image passed 30 HTTP and MCP checks, 106 browser cases, 43 integration tests, hosted HTTPS sign-in, and the companion website XML recovery audit. Ten paired captures matched the pre-split control at zero pixel tolerance. The approved browser, OpenAPI, and MCP catalogs match `889526b` byte for byte. Live Platfolio deployment is on hold.

## Local beta.16 gateway composition rehearsal

TreeSeed Runtime composes the Web, API, and MCP Cordis providers. TeamSeed inherits the same providers. Both images contain the 183 reviewed SDK files and matching web build stamps. TeamSeed’s 99 browser assets match beta.15 byte for byte. The approved browser, HTTP, and MCP catalogs match `889526b`. Both migration baselines retain their beta.15 checksums.

| Artifact | Local verification |
| --- | --- |
| `@fractalsynapse/treeseed@0.1.0-beta.16` | `sha512-pLc7JMv2mJ9aH1EBzXUv3FRywJo/nBY1wrYMxSsf0cJmdSkWrYB7lvQZ2OrIDo2gn6uM9Id3ht0HVCxbyO7k0g==` |
| `treeseed-local:gateway-composition` | `sha256:129d6b2b50c0fde58967fa913ba165efb08ff519cf90c4fec62274f88f67cf4e` |
| `publication` profile | `0bacc03f5f8b06a0c932087b31f9bc9b25aefca6c1515e3372421f5cea9b4db8` |
| `teamseed-local:gateway-composition` | `sha256:a7e4c3fe23b04b4e429245f748c23eebbeb5b7fc0e0604e83c72be6daf3cadaa` |
| `cooperative` profile | `075d2b348f947894ec821db4e2c63394480c766d50eb13148ebeca22f093f06c` |

Both source suites passed. The independent packed consumer served a request through an independently selected API gateway and rejected an application profile missing its MCP gateway. The full standalone publishing audit passed. TeamSeed passed 30 live HTTP and MCP checks, 106 applicable browser cases, and 43 integration tests. Ten paired reader and editor captures matched the pre-split control at zero pixel tolerance. The disposable hosted stack passed HTTPS sign-in through ingress. The companion website passed its integrated checks, including XML retry and all eight outage screenshots. This rehearsal preceded tagged publication.

## Earlier SDK 2 beta.15 rehearsal

Both images contain the same 174 files from the reviewed TreeSeed archive. Each Astro build stamp matches the selected profile lock. The shared baseline owns browser session storage. TeamSeed plugins declare their Cordis dependencies and pass publishing contracts separately from their PostgreSQL transactions.

| Artifact | Local verification |
| --- | --- |
| `@fractalsynapse/treeseed@0.1.0-beta.15` | `sha512-GLaus6UUAOsdeOeKecLQWdJOkj5qnKywzpJCF9KglbEws6VquHIxBQ2hVBRm5eUOSySeVMtu6Cprr6yjEruDUg==` |
| `treeseed-local:session-services` | `sha256:d8e8bbf04140d115ded9063d3bda73e9185c8a4d333309665432439d9ff09dae` |
| `publication` profile | `de4417ae147f95b0805a8e8cb84a849158d80022cf696c7a9a2d4ae9e85a3383` |
| `teamseed-local:session-services` | `sha256:2c91d6476576cfdcb61f3a7a56502c93746f063aba409ccec47e16be53e2a287` |
| `cooperative` profile | `2e017a6ad05f6d096e56e4df8eb32c85b9845b56ed09d149baa7ce2bc8524c73` |

The source suites, clean packed consumer, and disposable TreeSeed publishing audit passed. TeamSeed’s sitemap, OpenAPI and MCP files match `889526b` byte for byte. The reviewed candidate uses fresh databases. Release and live Platfolio deployment remain on hold.

TeamSeed passed 30 HTTP and MCP checks, 105 browser cases in the full run, and all 43 integration tests. One proposal scenario timed out at its final scroll check and passed with the same 30-second limit in isolation. The hosted HTTPS, setup credential, and Historical knowledge recovery and test-copy checks passed. Ten paired desktop and mobile captures match the pre-split image at zero pixel tolerance. All 99 browser assets match beta.14 byte for byte. All 47 Account captures match the preceding Account rehearsal at zero pixel tolerance, including its existing differences against the approved artwork. The companion website passed the XML retry and all eight outage captures on its second run. One desktop footer wordmark differed on the first run.

## Earlier SDK 2 beta.14 rehearsal

Both images contain the same 171 files from the reviewed TreeSeed archive. Each image’s Astro stamp matches its own profile lock.

| Artifact | Local verification |
| --- | --- |
| `@fractalsynapse/treeseed@0.1.0-beta.14` | `sha512-sR8uDyZWCdSz5b1aWET3t36TIT1I824CF/GWd3LWM7VmgigpCM+tX5efZeiJNaSjl/07R3piolRHuxvOeXOxMw==` |
| `treeseed-local:ownership-final` | `sha256:77bccf88f47412b341c82b5834a1d4fe462977f98ad3ad770b9cc610313d6ffd` |
| `publication` profile | `46bf98ecc1c95167c719105dcbe513b21cb8c7e367a922a1b658e5ad9096e999` |
| `teamseed-local:ownership-final` | `sha256:aafe4b45651e1a4a7ae96d87e5f5e1d8c03c69d3a3863b72ef9f4252669de3bd` |
| `cooperative` profile | `ea4a1ff867d12f16e9c20c12294d0eb912bc116d20f40fcc2f82e09941e75ec4` |

The clean packed consumer exercised direct CLI commands and independent working-group and collection provider selection. The standalone publishing audit passed from a fresh database. Both source suites passed and the TeamSeed sitemap, OpenAPI and MCP catalogs match `889526b` byte for byte. The final TeamSeed image passed 30 live HTTP and MCP checks, 106 browser cases and 43 package integration cases. The default profile skipped eight HTTP and MCP cases and 26 browser cases scoped to other fixtures or viewports. Ten paired desktop and mobile captures matched the pre-split control at zero pixel tolerance. The contributed setup credential command ran with no Web build. Historical knowledge restored the exact record graph and retained bytes in both recovery and test-copy mode. The disposable hosted profile passed HTTPS sign-in behind ingress. The companion website audit passed exact reads, public XML byte matching, and the current XML outage and retry flow. npm, GHCR and Platfolio await their release and deployment approvals.

## Earlier SDK 2 beta.13 rehearsal

| Artifact | Verified value |
| --- | --- |
| `@fractalsynapse/treeseed@0.1.0-beta.13` | `sha512-f9yku2ZeLuuYpu5qA5FO9tx2/JTghCOUmxiqE5QqR589VnIiWiRzrTpAvZ+KbbyZI6kkXylvb9DeOB9gfpK/XA==` |
| `treeseed-local:sdk2-final` | `sha256:1ce28fc810d08a2550c64255a7308464477b807d6eb2b1129c7b496f171380a0` |
| TreeSeed profile digest | `9860e3b079e1849e9f75a68178e00361f6ea891356b74964d9f6b94ad00b3dc1` |
| `teamseed-local:sdk2-verified` | `sha256:9ee12d90c367c57db8e29fa8f2e86d105eb1fbfba054f00f188cb7520cc25972` |
| TeamSeed profile digest | `8bf33bccc0bde8e6e4f2951075b33a83582dba787bb101ed8fa831f3ec8dcfca` |

The 162 files in the packed SDK match both local images byte for byte. Both image stamps match the selected profile locks. TeamSeed’s production lock uses an exact registry version and integrity. The local image seeded npm’s cache from the candidate archive to verify the same lock before publication.

TreeSeed’s standalone publishing audit and clean packed consumer passed. TeamSeed’s approved sitemap, OpenAPI, and MCP catalogs match `889526b` byte for byte. The fresh database audits covered first-run setup, HTTPS sign-in, Supplier onboarding adoption and withdrawal, saved Markdown and XML bytes, Historical knowledge recovery and test copy, and the companion website’s current XML recovery flow. The adoption rehearsal forced an evidence write to fail after the decision and effective edition were written and verified rollback of both records. The lifecycle rehearsal rejected an obsolete ledger and a reversed ledger, rolled back a failing migration, and reapplied the reviewed profile successfully. The setup command issued a credential without an Astro build.

Both source suites passed. The final TeamSeed image passed 30 HTTP and MCP checks and all 43 package integration cases. Its full browser run passed 105 cases, with 26 profile and viewport skips. Playwright recorded `net::ERR_NETWORK_CHANGED` in the remaining case during the reviewer’s OIDC callback. That case passed on a fresh disposable stack using the same image. The fresh founding visual gate passed, including its two approved exceptions.

The 88 indexed Fractal Synapse and Riverbend publishing and knowledge captures matched the approved references at zero pixel tolerance. Ten paired reader and editor captures matched the pre-split control. The 185 workspace and administration captures, 66 Riverbend project captures, and 22 People & memberships captures matched the preceding rehearsal images at zero pixel tolerance. Their artwork reports still show the same differences against the saved references. Preserve those reports with the release review.

## TreeSeed 0.1.0-beta.12 publication

Tagged CI published the reviewed package to npm's `next` channel and pushed `ghcr.io/fractalsynapse/treeseed@sha256:e829090fcd5c43d9ec705bc4c8bcf81493cdab8968141c6e9c7198821da8a2cc`. The registry download has the CI archive's integrity listed below. The tagged run's post-publish verifier stopped before tests because its MCP test dependency was missing. The registry-installed derivative passed locally using the corrected verifier, which was promoted through staging and main. [TreeSeed release run](https://github.com/fractalsynapse/treeseed/actions/runs/49880100699) · [Verifier fix](https://github.com/fractalsynapse/treeseed/pull/11)

TeamSeed installed the exact version with an empty npm cache and built `teamseed-local:beta12-registry` through its standard Dockerfile. The local image ID is `sha256:0ecee6db64a4c7f1300b3f539412e217f703357281f1b153c6db343060517c58`. Each image matches all 122 npm package files and its selected profile digest. All 100 files in TeamSeed's browser output, including the profile stamp, match the preceding candidate byte for byte.

The registry-backed TeamSeed build passed `npm test` and the disposable audit with 30 live HTTP and MCP checks, 106 browser cases, and 43 package integration tests. Its approved sitemap, OpenAPI, and MCP catalogs match `889526b`.

## Earlier shared-data rehearsal artifacts

| Artifact | Digest |
| --- | --- |
| `@fractalsynapse/treeseed@0.1.0-beta.12` archive | `sha512-CI8pMWY6iwntjWtmUnxhhFrnwEBiBa6tOaQhw0N0dJMV/ucUa4lDmQZxeenMpIxFntDIpumXIgmTCRYtrYudtw==` |
| TreeSeed local image | `sha256:0f17e22566a0e34f4c4b88ece17b95e214b4e86942278c1c02c2ec95c059f37b` |
| TreeSeed profile | `aae759f1b6c785d565c53c048a5792fe9fd39a5a98fcb408553b7fe06f70e5ab` |
| TeamSeed local image | `sha256:e24c67dc138ab445e10ebef8994c2a4132202f71ada9873062c98c9ecac91007` |
| TeamSeed profile | `0dbf1093d0797931caf39ddc4f5c5ea631bb8ec8e4e0d2e43a4fb5f72706b26f` |

The two local candidate images contain the same 122 packaged files and their web stamps match the selected profiles. The TreeSeed profile applies `publishing-database/001_publishing.sql`. The TeamSeed profile applies that same migration, followed by `teamseed-installation/001_teamseed.sql`. The image digests identify the disposable rehearsal images. CI will record the registry image digests after release approval.

The earlier shared-data candidate passed both repositories’ `npm test` suites, the independent packed consumer, and the standalone publishing audit. TeamSeed passed Supplier onboarding through adoption, exact publication and withdrawal, plus 30 HTTP and MCP checks, 106 browser cases, and 43 integration tests. Historical knowledge restored the exact graph and retained bytes in both recovery and test-copy modes. The companion website audit passed. All 99 browser assets and both migration files match the preceding TeamSeed image byte for byte.

The candidate matched all 273 paired Fractal Synapse and Riverbend captures at zero pixel tolerance. Ten additional reader and editor captures matched the pre-split baseline. The saved artwork still records the same discrepancies on both images.

The entity-plugin candidate passed TeamSeed’s `npm test` and the disposable audit with 30 HTTP and MCP checks, 106 browser cases, and 43 integration tests. All 99 packaged browser assets match the preceding TeamSeed image bit for bit. The approved browser, OpenAPI and MCP catalogs have the same bytes as the pre-split baseline. The locked web profile stamp records the new composition.

All 185 Fractal Synapse captures, 66 Riverbend project captures, and 22 Riverbend People & memberships captures match the preceding TeamSeed image with zero differing pixels. Both images show the same differences against the saved artwork. The visual fixtures follow the existing setup-path choice, XML export menu, and End representation flow. The companion website audit passed exact reading, authorization, public XML and recovery. The Historical knowledge audit passed founding import and both recovery and test-copy restore modes.

The preceding feature-plugin candidate passed both repositories’ `npm test` suites, the independent packed-consumer check, and the standalone TreeSeed publishing audit. The migration lifecycle audit exercised readiness loss, failure rollback and safe retry. All ten paired reader and editor captures matched `889526b` at zero pixel tolerance. Supplier onboarding verified adoption, exact publication and withdrawal after ballot finalization began using the selected TreeSeed version service.

## Earlier cutover rehearsal

Earlier image pairs established the fixture and artwork coverage below. These results predate the SDK 2 candidate.

- Both repositories passed `npm test`. The independent packed consumer added a CLI command and a contracted operation, replaced a provider and page, and exercised the HTTP and MCP bindings against the reviewed archive.
- TreeSeed’s fresh stack passed Keycloak sign-in, working-group authorization, linked editing and comparison, ordered release confirmation, exact reads through browser, HTTP and MCP, Markdown export, and withdrawal.
- The TeamSeed candidate passed the Supplier onboarding adoption and publication rehearsal, local HTTPS ingress, fresh founding with the contributed setup command and the exact Draft 2 fixture, and Historical knowledge recovery and test-copy restores. The founding gate closed 40 references, including two existing approved rendering exceptions.
- The default TeamSeed audit passed 30 live HTTP and MCP tests, 106 browser tests, and 43 package integration tests. The default profile skipped 10 live tests scoped to other installation profiles or migration rehearsals and 26 browser cases scoped to different fixtures or viewports.
- The lifecycle audit verified persistent volumes, readiness after database loss, a complete rollback of a failing locked migration, and successful retry on the same database. A saved Markdown pack over 2 MiB kept its exact bytes through a later governing edition, restart, and restore.
- TeamSeed’s approved sitemap, OpenAPI, and MCP files match `889526b`. Ten paired composition captures matched that image at zero pixel tolerance. We refreshed 76 artwork references from the same pre-split image. All 84 Fractal Synapse and four Riverbend captures matched the approved artwork on the rerun. The Fractal Synapse report leaves the four Riverbend cases for the dedicated Riverbend run, which closed all four. The website’s 34 library and edition captures, both sign-in references, and 16 current XML captures also matched the approved artwork.

The companion website’s recovery gate uses the current XML preview and approved XML outage artwork. The scenario checks the 503, preserved Bylaws selection, and successful retry once TeamSeed is back. The companion catalog archives the retired Markdown outage references. The combined website audit passed. All eight recovery screenshots matched at zero pixel tolerance, and both XML retry checks passed.

## Evidence from earlier candidates

The reports below predate the fresh-schema extension. They keep the baseline evidence and the earlier published package history available for comparison.

The earlier application candidate matched `889526b` directly across 88 Fractal Synapse and Riverbend captures. The artwork gate reported 76 mismatches reproduced on the baseline with the same fixtures and Chromium. The prior artwork remains available in Git and the baseline audit records the original mismatches.

## Registry-backed cutover evidence

The `0.1.0-beta.10` pin passed the production build, locked contracts, 43 unit tests, and 12 visual-gate tests. The default disposable audit passed 30 HTTP and MCP checks, 106 browser cases, and 43 integration tests. The hosted rehearsal verified HTTPS sign-in through local ingress. The external website's public library and edition readers matched all 34 approved screenshots with zero differing pixels.

### Earlier candidate evidence

The `0.1.0-beta.9` candidate passed the production build, locked contracts, 42 unit tests, and 12 visual-gate tests. The default disposable audit passed 30 HTTP and MCP checks, 106 browser cases, and 43 package integration tests. Its browser checks use the approved navigation, recovery, and grant contracts. The bylaws scenario revokes its disposable grant before later grant checks run.

The Fractal Synapse rehearsal retained its migration ledger, exact citations, and saved Markdown and XML checksums. It created and downloaded a new Markdown export after the upgrade, then restored the coordinated snapshot with the pre-split image. The Riverbend image switch preserved the previously saved cooperative name, built-in reader, public profile, and migration ledger. Fresh founding and Supplier onboarding adoption, publication, and withdrawal passed on separate disposable installations.

The combined website audit preserved pinned links, sign-in aliases, exact records, withdrawal, and exports. The public library and edition readers matched all 34 approved captures. The public XML gate matched all 30 approved captures. Ten additional comparisons of public and signed-in reader and editor states against the pre-split build had zero differing pixels.

The `0.1.0-beta.8` TeamSeed build passed eight live HTTP and MCP checks and 24 browser checks. Its external website checks preserved the pinned bookmarks and sign-in aliases, exact public records, exports, inquiry retry, and authorized invitation bookmark. Direct Chromium comparisons with `889526b` found zero differing pixels across ten captures at 1440 and 390 pixels wide. The captures cover the public library and exact ownership edition, plus the signed-in Supplier onboarding edition, comparison, and revision editor.

The retained Fractal Synapse upgrade and rollback rehearsal passed on the same package. The migration files remained byte-identical. The Supplier onboarding adoption rehearsal published the adopted edition and decision, then verified that withdrawal removed access to the edition and its public decision link while leaving the stored decision available. Fresh Riverbend Keycloak verification and founding welcome passed.

The `0.1.0-beta.6` approved-reference run closed 12 workspace exact-edition states. The `0.1.0-beta.8` website audit closed all 20 current-edition and 10 exact-edition states. The publication preview scenario now verifies the address for the saved reader mode and checks both versions through the website. The separate website XML audit matched eight references. The fresh Riverbend audit matched all 30 captured XML and template references, including the 14 built-in public-library references.

The approved default and filtered website library references match `889526b` at both viewports. The current XML chooser and the filtered drawer pass their browser interactions. Six superseded Markdown browser images are archived, and the library audit checks the same Markdown export and withdrawal behavior at the HTTP endpoints. The [public XML gate](knowledge-xml-review.md#public-current-edition-and-full-visual-gate) verifies the separate built-in and website XML reference sets. The review packet under `.teamseed/split-composition/public-library-review.md` records the exact captures and prior references.

After the reference refresh, the website gate closed all 34 library and edition-reader captures. The first run recorded an isolated raster difference in the website footer wordmark. The rerun matched all approved pixels without a reference or tolerance change. The public XML gate matched all 30 built-in and website captures in a separate run. TeamSeed's registry-backed `0.1.0-beta.8` build passed the contract, unit, and visual-gate checks, the retained-installation upgrade and rollback rehearsal, and the Supplier onboarding adoption, publication, and withdrawal audit.
