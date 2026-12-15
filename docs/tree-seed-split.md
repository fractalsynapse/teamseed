# TeamSeed runtime migration

TeamSeed and TreeSeed share staging baseline `889526b`. TeamSeed's product extension owns the existing browser routes, gateway catalogs, authorization rules, and governance services. TreeSeed supplies the runtime, operation dispatcher, contract compiler, Markdown renderer, edition comparison primitives, book heading, theme tokens, retained artifact adapter, PostgreSQL adapter, and stable content digest. The published TeamSeed 0.1.0 image installs the exact public npm version `@fractalsynapse/treeseed@0.1.0-beta.10`. The registry archive matches the checksum of the tested candidate, and TreeSeed's release workflow published it with signed GitHub Actions provenance. The build and launcher use the same reviewed profile lock. Deploy the lock, installed dependencies, and matching web build together. [TreeSeed release run](https://github.com/fractalsynapse/treeseed/actions/runs/49629049714)

## Shared publishing candidate

The next TeamSeed candidate pins TreeSeed `0.1.0-beta.11`. Its exact-edition comparison, publication review digest, and Markdown download headers come from the shared SDK. Its grants, visibility, effective dates, proposal handoff and adoption transactions continue through the retained TeamSeed adapter and product extension. The TeamSeed draft policy and exact public edition page now have explicit profile entries. The page retains the locked `public-version` ID and the existing Astro template, address, redirect and withdrawal behavior.

The rehearsal uses the reviewed npm archive and a registry-shaped TeamSeed lock. The Docker build seeds its npm cache with the local archive so that npm verifies the same integrity it will use after publication. The resulting application image embeds the SDK and matching profile and web digests. The temporary cache seed is absent from the final image. The public npm release and the refreshed TeamSeed image are pending CI release approval. Platfolio hosting is on hold.

The local candidate passed the Fractal Synapse upgrade and restored rollback against `889526b`. It retained its migration checksums, exact citations, and saved Markdown and XML bytes and created a new export. HTTPS sign-in, fresh Riverbend founding, the external website, and Supplier onboarding adoption, publication and withdrawal passed. All 34 approved public reader captures and 12 approved exact workspace edition captures matched pixel for pixel. Ten additional public and signed-in comparisons matched the pre-split browser captures exactly.

The default image audit passed 30 HTTP and MCP checks, 106 browser cases and 43 integration tests. The Riverbend image switch from the published TeamSeed 0.1.0 image preserved its saved organization name, built-in reader and migration ledger.

The public and workspace XML gates matched all 50 approved captures. The retained Fractal Synapse founding receipt and policy reader and the Riverbend exact policy reader passed their own profile checks.

The approved mockup gates still report 76 differences across Fractal Synapse Knowledge, document revision and publication preview, plus the Riverbend policy editor. The same fixtures and Chromium settings reproduced all 76 differences on the pre-split `889526b` image. Direct comparison matched all 88 captured states at zero pixel tolerance across those two profiles. The approved references remain open for maintainer review.

## Verify a deployment candidate

- Run `npm test` and `npm run build`. Review the exact TreeSeed tarball and both dependency locks.
- Validate the same archive in both products and follow the maintainer-approved TreeSeed release process. After publication, pin the exact version and integrity from npm, regenerate the TeamSeed profile lock, and rerun the production build and audits. [TreeSeed release process](https://github.com/fractalsynapse/treeseed/blob/main/docs/tree-seed-split.md#delivery-and-releases)
- Use `npm run audit -- treeseed-split-upgrade` to rehearse the upgrade on a disposable copy of the split baseline. It upgrades and restores the database, identity realm, and export volume and verifies the applied migration checksums, exact reader and API edition, and retained Markdown and XML bytes. It also creates and reads a new export after the upgrade.
- Use `npm run audit -- treeseed-split-adoption` to follow the Supplier onboarding revision through a binding decision, effective edition, public citations, and withdrawal in the disposable Fractal Synapse fixture.
- Run the [single-stack acceptance](local-development.md#run-a-single-stack-audit) for all affected TeamSeed profiles and the [visual gates](local-development.md#verify-mockup-parity) for the affected pages. The direct [composition capture script](../tests/visual/composition-parity.mts) compares baseline and candidate pixels under the same browser and fixture. Its results supplement the approved-reference gate.

## Cutover and rollback

Pin the last TeamSeed image and the candidate TreeSeed package before the rehearsal. Keep the existing application origin, Keycloak issuer and database, PostgreSQL database, and artifacts volume. The split has no new TeamSeed migrations. Quiesce writes and outbound delivery before capturing a coordinated PostgreSQL, Keycloak, and export snapshot. Start the candidate and check readiness, account sign-in, exact citations, scoped access, and one write before reopening traffic.

If acceptance fails, return to the prior image on the unchanged schema. Restore the coordinated snapshot when rehearsing data recovery, after accounting for writes since the snapshot. Keep release, deployment, and published package approval with the maintainer.

## Registry-backed cutover evidence

The `0.1.0-beta.10` pin passed the production build, locked contracts, 43 unit tests, and 12 visual-gate tests. The default disposable audit passed 30 HTTP and MCP checks, 106 browser cases, and 43 integration tests. The hosted rehearsal verified HTTPS sign-in through local ingress. The external website's public library and edition readers matched all 34 approved screenshots with zero differing pixels.

## Earlier candidate evidence

The `0.1.0-beta.9` candidate passed the production build, locked contracts, 42 unit tests, and 12 visual-gate tests. The default disposable audit passed 30 HTTP and MCP checks, 106 browser cases, and 43 package integration tests. Its browser checks use the approved navigation, recovery, and grant contracts. The bylaws scenario revokes its disposable grant before later grant checks run.

The Fractal Synapse rehearsal retained its migration ledger, exact citations, and saved Markdown and XML checksums. It created and downloaded a new Markdown export after the upgrade, then restored the coordinated snapshot with the pre-split image. The Riverbend image switch preserved the previously saved cooperative name, built-in reader, public profile, and migration ledger. Fresh founding and Supplier onboarding adoption, publication, and withdrawal passed on separate disposable installations.

The combined website audit preserved pinned links, sign-in aliases, exact records, withdrawal, and exports. The public library and edition readers matched all 34 approved captures. The public XML gate matched all 30 approved captures. Ten additional comparisons of public and signed-in reader and editor states against the pre-split build had zero differing pixels.

The `0.1.0-beta.8` TeamSeed build passed eight live HTTP and MCP checks and 24 browser checks. Its external website checks preserved the pinned bookmarks and sign-in aliases, exact public records, exports, inquiry retry, and authorized invitation bookmark. Direct Chromium comparisons with `889526b` found zero differing pixels across ten captures at 1440 and 390 pixels wide. The captures cover the public library and exact ownership edition, plus the signed-in Supplier onboarding edition, comparison, and revision editor.

The retained Fractal Synapse upgrade and rollback rehearsal passed on the same package. The migration files remained byte-identical. The Supplier onboarding adoption rehearsal published the adopted edition and decision, then verified that withdrawal removed access to the edition and its public decision link while leaving the stored decision available. Fresh Riverbend Keycloak verification and founding welcome passed.

The `0.1.0-beta.6` approved-reference run closed 12 workspace exact-edition states. The `0.1.0-beta.8` website audit closed all 20 current-edition and 10 exact-edition states. The publication preview scenario now verifies the address for the saved reader mode and checks both versions through the website. The separate website XML audit matched eight references. The fresh Riverbend audit matched all 30 captured XML and template references, including the 14 built-in public-library references.

The approved default and filtered website library references match `889526b` at both viewports. The current XML chooser and the filtered drawer pass their browser interactions. Six superseded Markdown browser images are archived, and the library audit checks the same Markdown export and withdrawal behavior at the HTTP endpoints. The [public XML gate](knowledge-xml-review.md#public-current-edition-and-full-visual-gate) verifies the separate built-in and website XML reference sets. The review packet under `.teamseed/split-composition/public-library-review.md` records the exact captures and prior references.

After the reference refresh, the website gate closed all 34 library and edition-reader captures. The first run recorded an isolated raster difference in the website footer wordmark. The rerun matched all approved pixels without a reference or tolerance change. The public XML gate matched all 30 built-in and website captures in a separate run. TeamSeed's registry-backed `0.1.0-beta.8` build passed the contract, unit, and visual-gate checks, the retained-installation upgrade and rollback rehearsal, and the Supplier onboarding adoption, publication, and withdrawal audit.
