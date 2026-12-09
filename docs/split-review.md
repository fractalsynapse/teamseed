# Teamseed and Fractal Synapse split review

Use the released tree at `c30e6c759860bc5a48fae444aeb08d3510f62d31` as the comparison baseline. The original Teamseed checkout is on `b071da8`, which has the same tree. The website and its ignored reference checkout start at `c30e6c7`. Both repositories retain the shared history.

This packet records the Phase 0 ownership review and the approved Phase 1 profile and reader changes. [Phase 1 design](design.md#phase-1-organization-profile-design-proposal) · [Service workflows](workflows.md#repository-split-workflows-for-review) · [Current contract lock](contract-lock.json) · [Implementation evidence](split-profile-migration.md#phase-1-implementation-evidence)

## Ownership map

| Existing material | Destination and compatibility requirement |
| --- | --- |
| Corporate routes `/`, `/what-we-do`, `/purpose`, `/cooperative`, `/cooperative/membership`, `/get-involved`, and `/cooperative/membership/investors` | Website owns corporate copy, layouts, navigation, and public assets. Reuse the current desktop, compact, and workflow artwork. Preserve redirects and anchors for existing links. Generic Teamseed uses its own sign-in and workspace entry. |
| Prospectus page and PDF, contact and investor inquiry forms, receipt and mail worker | Website owns the downloadable PDF, submission, receipt, and delivery after cutover. Retain topic selection, same-intent replay, and one delivery. Transfer existing inquiry records and pending delivery to the website before switching workers if an installation has them. Teamseed retains investor invitations and admission. |
| Public routes `/record`, `/record/{slug}`, `/record/{slug}/versions/{versionId}`, and public fallback | Teamseed owns the reusable reader and public publication projections. Website renders the Fractal Synapse reader with the same paths and section anchors. Keep approved filters, edition cues, citations, and withdrawal behavior. Each project owns its public 404 artwork. |
| Public site, reader, inquiry, and prospectus operations in OpenAPI | Retain the Fractal Synapse content and inquiry operations during extraction. Teamseed owns public record list and read, pack preview, and streamed pack download. Website owns intake and prospectus after the approved cutover contract. Keep record relationships and edition data sourced from Teamseed. |
| `apps/web/src/pages/sign-in/`, native callbacks, Keycloak theme and fixtures | Stay with Teamseed. Source brand and provider choice from the configured cooperative. Move Fractal Synapse wordmark and company copy to the website. Preserve verified Platfolio sign-in and recovery when configured. Keep a neutral sign-in reference for the bundled provider. |
| `apps/web/src/pages/work/` and the work UI | Stay with Teamseed. Replace baked-in organization labels in the shell and feature flows. Keep document, proposal, ballot, receipt, decision, progress, publication, and membership paths and scope. Website deep links enter Teamseed with its existing allowlisted continuation. |
| Mixed public presentation in `packages/ui/src/public/`, `packages/publication/src/corporate.ts`, and `packages/publication/src/public-records.ts` | Website takes corporate headers, project and participation copy, and brand assets. Reuse generic reader patterns on both public surfaces. Move the inline approved purpose and objective projections into durable records on the Fractal Synapse installation. Keep their source editions, public slugs, timestamps, and approved relationships. |
| Workspace fixture manifest, Keycloak import, and supplier-onboarding data | Preserve the approved IDs for a Fractal Synapse upgrade. Keep fixture activation explicit in test and demo configurations. Give a second cooperative distinct identity and records, and keep Fractal Synapse installation data and Platfolio settings in its separately configured deployment. |
| Public and workflow acceptance and visual cases | Website owns its editorial, public reader, inquiry, and prospectus cases. Teamseed retains workspace, Keycloak, public projection, governance history, and protocol cases. Verify the portal and publication handoffs in the single-stack integration audit. |
| Compose, local development, and current delivery evidence | Each repo builds independently. The website integration profile starts both apps with the same existing single-stack lock. Preserve the released combined tree as a rollback baseline and the final parity evidence as historical acceptance. |

## Phase 1 contract review

[Exact patch against the three locked contracts](organization-profile-contract.patch)

The patch proposes version `0.17.0-draft` and three additive HTTP operations.

| Surface | Proposed binding |
| --- | --- |
| Public workspace profile | `GET /api/v1/public/workspace`, `getPublicWorkspaceProfile`. Return the organization name, app origin, reader mode, and canonical public record origin. |
| Organization settings | `GET /api/v1/admin/organization`, `getOrganizationSettings`, and `PUT /api/v1/admin/organization`, `saveOrganizationSettings`. Require a verified browser session and workspace-wide `authority:admin`. A write supplies the expected revision, idempotency key, and CSRF proof. Name and reader mode are editable. Origins are deployment settings. |
| Administration entry | Add `/work/admin/organization` and link it from Administration for authorized operators. Cover saved, unavailable external configuration, and stale revision states. |
| Workspace and sign-in | Use the configured public organization name throughout the shared shell and Keycloak presentation. Show the bundled sign-in flow for the generic fixture. Legacy Fractal Synapse routes and the sign-in artwork remain available with its explicitly enabled compatibility profile. |
| Publication and citations | Keep public response paths and record IDs unchanged. In built-in mode, readers use the Teamseed origin. In external mode, available reader paths redirect to the configured public site, with the exact path and supported query retained. Public API calls and download remain on Teamseed. Review, copy, and export use the canonical public record origin. Hidden and withdrawn editions preserve 404 behavior. |
| MCP | Document the new public operation and browser-only administration operations. Keep the same tool names, schemas, resource URI templates, agent scope, and saved pack bytes. |

The first compatibility change adds an organization profile while retaining existing Fractal Synapse routes. The website extraction, new admission model, first-run setup, and final retirement of corporate routes each require their own reviewed contract slice.

### Phase 1 candidate revision

The maintainer approved the review packet and exact patch on December 8, 2026. The local contract-only candidate is `43471f2a355bed5d5fdc08328a8b1c7e69c48ba4` on `codex/teamseed-phase-1-contract`. Replaying the approved patch on the candidate’s parent produces the same tree. The contract loader validated 54 routes, 118 HTTP operations, 27 MCP tools, and five resource templates. Schema checks passed for valid settings and rejected caller-supplied origins, an unknown reader mode, and a missing expected revision. Existing route paths, operation policies, and MCP tool and resource definitions matched the baseline.

The maintainer approved the exact candidate on December 8, 2026. Lock commit `4995b16` records the approved version and all three digests. [Effective lock](contract-lock.json)

## Phase 1 image review

The maintainer approved these references on December 8, 2026. Capture at the width and height recorded beside each reference, with device scale factor 1. Pin the Teamseed origin to `http://127.0.0.1:14324` and the external reader to `http://127.0.0.1:14325`. Keep the generic and Fractal Synapse installations isolated and run them in sequence under the single-stack lock.

| Page and state | Viewports | Gate page and fixture | Role and verification |
| --- | --- | --- | --- |
| Administration entry | [Desktop](split-mockups/work/admin/index.png) 1440×868 · [Mobile](split-mockups/work/admin/mobile.png) 390×968 | `administration` · Riverbend operator, built-in reader, no investor review pending | An operator with workspace-wide authority can open Organization settings. A team-scoped or unauthorized operator receives only their own authorized destinations. |
| Administration with Fractal Synapse compatibility | [Desktop](split-mockups/work/admin/fractal-synapse.png) 1440×868 · [Mobile](split-mockups/work/admin/fractal-synapse-mobile.png) 390×1121 | `administration` · Fractal Synapse operator with the released pending-investor fixture | Preserve this Phase 1 state for migration review. The [active Phase 2 pair](design-index.md#administration) retains the investor priority and includes Chambers. |
| Organization settings, built-in | [Desktop](split-mockups/work/admin/organization/index.png) 1440×868 · [Mobile](split-mockups/work/admin/organization/mobile.png) 390×958 | `admin-organization` · Riverbend with both origins configured and built-in selected | Read the verified organization name and origin. Open its library. |
| Organization settings, saved external reader | [Desktop](split-mockups/work/admin/organization/external.png) 1440×868 · [Mobile](split-mockups/work/admin/organization/external-mobile.png) 390×1052 | `admin-organization` · Same install, external save confirmed | Save the external reader when a distinct origin is configured and open the saved destination. |
| Organization settings, no external origin | [Desktop](split-mockups/work/admin/organization/unavailable.png) 1440×868 · [Mobile](split-mockups/work/admin/organization/unavailable-mobile.png) 390×976 | `admin-organization` · Riverbend with no external origin configured | Operator can save organization name changes. External reader is unavailable until the deployment configures its origin. |
| Organization settings, stale revision | [Desktop](split-mockups/work/admin/organization/conflict.png) 1440×879 · [Mobile](split-mockups/work/admin/organization/conflict-mobile.png) 390×1119 | `admin-organization` · Same configuration as built-in, two independent operator sessions | A second operator saves while the first has pending edits. Preserve the first operator’s input and offer the current settings before retrying. |
| Organization settings, retryable save failure | [Desktop](split-mockups/work/admin/organization/save-error.png) 1440×868 · [Mobile](split-mockups/work/admin/organization/save-error-mobile.png) 390×1052 | `admin-organization` · Same configuration as built-in, one unavailable settings response | Keep the proposed edit, current saved destination, and Save settings action available after a transient API failure. |
| Teamseed sign-in | [Desktop](split-mockups/sign-in/index.png) 1280×750 · [Mobile](split-mockups/sign-in/mobile.png) 390×750 | `sign-in` · Signed-out Riverbend member with bundled provider only | Signed-out generic installation uses the workspace name and bundled account. Preserve the intended Teamseed continuation. |
| Teamseed recovery | [Desktop](split-mockups/sign-in/recovery/index.png) 1280×750 · [Mobile](split-mockups/sign-in/recovery/mobile.png) 390×750 | `account-recovery` · Same profile, no linked login | Route password recovery to the bundled provider. Keep linked-account recovery for an installation with eligible linked methods. |
| Bundled provider sign-in | [Desktop](split-mockups/sign-in/provider/index.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/mobile.png) 390×750 | `provider-teamseed-login` · Bundled sign-in reached from Riverbend | Keycloak uses the cooperative name and keeps the native password visibility control, password reset link, and return to sign-in options. Teamseed owns the callback. |
| Bundled provider, invalid credentials | [Desktop](split-mockups/sign-in/provider/invalid-credentials.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/invalid-credentials-mobile.png) 390×750 | `provider-invalid-credentials` · Riverbend, rejected password for the pinned fixture email | Submit incorrect credentials as a signed-out member. Keep the entered username and give the same error and reset path for invalid credentials. |
| Bundled provider, password reset request | [Desktop](split-mockups/sign-in/provider/password-reset.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/password-reset-mobile.png) 390×750 | `provider-reset-credentials` · Riverbend, reset request form | Follow Forgot password, enter an email address, and request a link in Keycloak. Keep the return path to Teamseed. |
| Bundled provider, check email | [Desktop](split-mockups/sign-in/provider/check-email.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/check-email-mobile.png) 390×750 | `provider-reset-credentials` · Riverbend, reset request submitted | Capture the same confirmation after a matching or unknown address. Test the return and fresh-request links. |
| Bundled provider, expired reset link | [Desktop](split-mockups/sign-in/provider/reset-expired.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/reset-expired-mobile.png) 390×750 | `provider-expired-token` · Riverbend, expired Keycloak action link from local mail | Open the expired local test link and confirm Request a new link starts a fresh reset. |
| Bundled provider, first password | [Desktop](split-mockups/sign-in/provider/first-password.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/first-password-mobile.png) 390×750 | `provider-required-action` · Riverbend fixture user with a required first password | A provisioned member sets and confirms a first password. Keycloak returns through the original authorized continuation. |
| Bundled provider, replacement password | [Desktop](split-mockups/sign-in/provider/update-password.png) 1280×750 · [Mobile](split-mockups/sign-in/provider/update-password-mobile.png) 390×750 | `provider-required-action` · Riverbend fixture user with a valid reset link from local mail | Open a valid local reset link, set and confirm the new password, then use the recovered account. |
| Built-in public library | [Desktop](split-mockups/record/index.png) 1440×868 · [Mobile](split-mockups/record/mobile.png) 390×1026 | `public-record` · Riverbend, published library fixture | Anonymous visitor reads and exports published Riverbend editions. Search retains public scope and the current filters. |
| Built-in exact edition | [Desktop](split-mockups/record/riverbend-bylaws/versions/ver_riverbend_bylaws_1/index.png) 1440×868 · [Mobile](split-mockups/record/riverbend-bylaws/versions/ver_riverbend_bylaws_1/mobile.png) 390×895 | `public-version` · Riverbend, exact edition `ver_riverbend_bylaws_1` | A visitor sees the edition, section navigation, and citation on the Teamseed origin. |
| External canonical publication link | [Desktop](split-mockups/work/admin/publications/previews/external.png) 1440×1142 · [Mobile](split-mockups/work/admin/publications/previews/external-mobile.png) 390×1239 | `publication-preview` · Riverbend publisher, external reader and exact publication returned | A publisher opens or copies the exact public edition on the configured website and opens the approved source on Teamseed. |
| Withdrawal with an external public reader | [Desktop](split-mockups/work/admin/publications/withdraw-external.png) 1440×879 · [Mobile](split-mockups/work/admin/publications/withdraw-external-mobile.png) 390×954 | `admin-publications` · Riverbend operator, external reader and withdrawal review open | The operator sees the complete canonical public address, the effect on new exports, and the exact official edition before recording the withdrawal. |

[Draft mockup source](split-mockups/phase-1.html)

The seven generic Keycloak states reuse the approved provider form patterns at 1280 and 390 CSS pixels wide. The cooperative name appears in their masthead, and the login and first-password instructions use that name. Credentials, password validation, reset mail, and action links remain provider-owned under the existing native identity boundary. The Fractal Synapse profile and its upstream Platfolio states keep their released references. [Native recovery catalog](design-index.md#provider-hosted-sign-in-and-recovery) · [Phase 1 design](design.md#phase-1-organization-profile-design-proposal)

## Phase 1 visual boundary

| Surface | Reference and acceptance rule |
| --- | --- |
| Fractal Synapse website | Keep the approved corporate pages, public library and reader, contact and prospectus states, and fallback as the pixel baseline. Changing a portal link's host keeps its approved label and layout. Verify the destination with Playwright. Review any new visible website state during the extraction slice. [Corporate catalog](design-index.md#public-site-and-sign-in) |
| Fractal Synapse compatibility profile in Teamseed | Run the existing workspace and Keycloak scenarios with the same names, fixtures, roles, viewports, and interactions. The additional authorized Administration destination uses the Fractal Synapse draft above after approval. Keep the current published addresses in built-in mode. [Provider states](design-index.md#provider-hosted-sign-in-and-recovery) · [Administration catalog](design-index.md#administration-pages) |
| Generic organization profile | Use the approved organization settings, access, and reader references above. Use the approved shared component patterns for additional page states. Record any further visible change and review the exact references before promoting the affected state into the active gate. Give each state its own role, fixture, viewport, and interaction. |
| External reader mode | Verify direct navigation and export paths across services. A redirect has a browser assertion for the approved exact destination. A visible publication or withdrawal change uses approved draft artwork. The Fractal Synapse website continues to own its public layout. |

## Later design slices

| Phase | Workflows and mockups to review before implementation |
| --- | --- |
| Custom chambers and admission | Chamber directory, create and rename, blocked and archived states, authority-scoped navigation, invitations and organization admission, pending decision, policy editor and sandbox, scheduled and open ballots, private receipts, decisions, moderation and audit with historical labels. |
| Founding setup | Welcome, verified claim, profile and chambers, ratification evidence, review, completion, interrupted return, unavailable and concurrent claim. [Phase 3 packet](split-phase-3-review.md) |
| Website and integration | Existing home and corporate states with the new portal destination, public library and records, exact and withdrawn links, unavailable and retry states, filtered and complete export, prospectus and inquiry outcomes. Teamseed publication uses the same citable visitor view. [Teamseed handoffs](#phase-4-website-handoffs) |

## Phase 4 website handoffs

The Fractal Synapse website owns the public corporate pages, contact form, and prospectus. In the Fractal Synapse compatibility profile with the external reader selected, Teamseed can use the already configured canonical `publicRecordOrigin` for the following fixed public links. The existing actor conditions, labels, and layouts carry forward. [Workspace profile design](design.md#phase-1-organization-profile-design-proposal) · [Service workflow](workflows.md#open-the-fractal-synapse-website-from-teamseed) · [Website review in the sibling checkout](../../fractalsynapse-website/docs/website-split-review.md)

| Teamseed page and role | Approved reference and interaction |
| --- | --- |
| [Sign in](design-index.md#sign-in) · anonymous Fractal Synapse visitor | Use the existing desktop and mobile sign-in references and provider states. Verify that **Public site** and the wordmark open the corporate homepage. Check that bundled and Platfolio sign-in still resume the exact local Teamseed path. |
| [Recover sign-in](design-index.md#account-recovery) · anonymous visitor selecting linked-account help | Use the existing recovery references. Verify the wordmark’s corporate origin and that **Contact Fractal Synapse** opens `/get-involved?topic=account_access#contact` with the field selected. **Back to sign in** and password recovery stay on Teamseed. |
| [Account Membership](design-index.md#membership-request) · signed-in participant offered the investor information link | Use the existing wide and compact membership references for each applicable authorized state. Verify that **Learn about investor membership** opens `/cooperative/membership/investors` on the website and that invitations and exact admission outcomes stay on Teamseed. |

Use the built-in Fractal profile as a control for the previous link destinations and the approved Riverbend profile as a control for the generic library and provider links. Verify cross-origin destinations through browser assertions and the existing art through the visual gate. The planned link changes require no new Teamseed screenshots. The website has separate proposed failure artwork.

The [exact Teamseed patch](website-handoffs-contract.patch) targets the verified Phase 3 lock at `0.20.0-draft`. Its SHA-256 is `23f776794e563411f935cc241754880c1b65bb889d76528006a15173a871b771`. Three sitemap records gain handoff notes. The public workspace API describes how those fixed browser links use the existing origin. MCP documents the website boundary and retains all bindings.

The maintainer approved both Phase 4 review packets, the six website recovery references, both exact patches, and both exact candidate revisions on December 8, 2026. Teamseed candidate `d9cc0b26cb2f40420200379d44f46fc5e6035da7` changes only the three contracts. The contract loader validated 57 routes, 131 HTTP operations, 27 MCP tools, and five resource templates. Replaying the approved patch reproduced all three committed files byte for byte. Lock commit `620ca81b9065e732bcc16ea6bd9bce43dd220763` passed verification. [Current contract lock](contract-lock.json) · [Website candidate](../../fractalsynapse-website/docs/website-split-review.md#exact-replacement-and-approval)

The upgrade audit in `teamseed-audit-2003720` switched to the external reader and verified the configured website destinations for **Public site**, the sign-in wordmark, linked-account help, and the account’s investor information link. Back to sign in and investor invitations stayed on Teamseed. The test also verified the preserved public records and original saved pack. [Handoff acceptance](../tests/acceptance/profile-upgrade.test.ts)

### External reader preflight

The single-stack audit in `teamseed-audit-1831080` migrated the released `c30e6c7` fixture before a bundled operator selected **Use your website** in Organization settings. The anonymous library, current reader, exact reader, and export manifest returned the same edition data across the switch. The selected-shelf stream kept its download headers and cited exact editions at the configured website origin. A missing edition returned 404, and a scoped read returned the original private pack byte for byte. This exercised Teamseed’s existing external-reader mode. Website rendering, stream forwarding, and cross-origin browser handoffs remain part of integrated acceptance after extraction. [Upgrade acceptance case](../tests/acceptance/profile-upgrade.test.ts)

Repeat the preflight with `TEAMSEED_PUBLIC_READER_ORIGIN=http://127.0.0.1:14325 npm run audit -- phase-1-upgrade`. The loopback address is a citation destination for the fixture. The scenario exercises Teamseed endpoints on the origin assigned by the runner.

The separate `export-recovery` audit in `teamseed-audit-1880555` passed all four cases using the snapshot helper shared with the released build rollback. It exercised the full MCP artifact, the HTTP stream, and exact pack recovery through a new governing edition, restart, and Compose restore. A restored installation preserved bundled and Platfolio identity mappings and reopened the exact publication and observation. [Restore acceptance case](../tests/acceptance/export-recovery.test.ts)

### Released build rollback

The `phase-1-rollback` audit in `teamseed-audit-1864262` passed with the external reader preflight enabled. With the app and Keycloak stopped, the runner captured both PostgreSQL databases and the export volume from the released `c30e6c7` build. It upgraded the source volumes, verified the new migration ledger, then brought the source project down before restoring the snapshot into fresh volumes under the released image. The restored migration ledger matched the original. Bundled and Platfolio sign-in, exact public editions, the original export receipt and bytes over HTTP and MCP, and the original idempotent export retry all passed. The runner removed both disposable projects and the baseline image. This verifies recovery from a pre-cutover snapshot. Reconciliation of any writes after cutover remains part of Phase 6. [Rollback acceptance case](../tests/acceptance/profile-upgrade.test.ts) · [Inquiry cutover](../../fractalsynapse-website/docs/inquiry-cutover.md#rollback-boundary)

The extended audit in `teamseed-audit-1918460` also preserved a finalized Supplier onboarding ballot. The released app created the ballot and the test set its binding mode in the disposable fixture. A signed-in Platfolio representative cast a vote and the operator finalized the ballot with a no-quorum outcome. After upgrading and after restoring the released build, the same member links opened the ballot, decision, exact candidate, pinned policy, and private receipt. The record IDs, candidate text, policy rules, aggregate counts, decision, and receipt matched. The upgrade added the approved decision title and frozen supplier chamber details. The operator received 404 on the private receipt throughout. The runner removed both disposable projects and the baseline image. [Governance history acceptance](../tests/acceptance/released-governance.ts)

## Phase 5 release acceptance

`npm run audit -- phase-5-website-upgrade` passed in `teamseed-audit-2191223`. The combined project ran the released `c30e6c7` Teamseed image and the current website. It created a finalized Supplier onboarding ballot and a saved private knowledge pack on the released app, then upgraded the same Teamseed volumes. Both identities, the exact ballot, policy, decision, private receipt, and original HTTP and MCP pack remained available. After changing to the external reader, the website reopened and copied all four original purpose and objective citations, served their canonical links in a public pack, and delivered its own new supplier inquiry. [Upgrade case](../tests/acceptance/profile-upgrade.test.ts) · [Website checks](../tests/acceptance/website-upgrade.ts)

The fresh weighted run in `teamseed-audit-2218998` passed the founding, first decision and exact HTTP and MCP export, and both administrator and governance-decision admission paths. It also published the first bylaws through the built-in reader, downloaded a public pack with the exact citation, verified the frozen receipt after a chamber rename, and admitted an organization whose representative received a separate verified grant. All 38 founding, native Keycloak, and ballot preparation references matched exactly. [Founding cases](../tests/acceptance/founding-governance.mjs) · [Founding captures](../.teamseed/visual/teamseed-audit-2218998/founding/founding-setup/report.json)

The fresh chamber-consent run in `teamseed-audit-2230650` verified the consent decision and its pinned policy, a separate quorum failure, the original ratified bylaws in the exact export and public reader, the frozen receipt after a rename, and independent organization representation. [Founding cases](../tests/acceptance/founding-governance.mjs)

All 39 Teamseed package integration cases passed in `teamseed-audit-2248526`. The test runner now runs integration test files serially to stay within the local container memory limit. The initial parallel test process exited 137. The website’s three public-client unit cases, durable inquiry package integration, and four browser inquiry cases also passed. [Website evidence](../../fractalsynapse-website/docs/website-split-review.md#local-implementation)

The final combined portal run in `teamseed-audit-2259121` verified the live website and its external handoffs again. All five Sign in and three Recover sign-in references matched exactly on Teamseed with the external Fractal Synapse reader selected. [Portal visual report](../.teamseed/visual/teamseed-audit-2259121-KPZuEK/report.md)

The Phase 6 locks and implementation separate corporate intake and the governance portal. The release tracks cover preserved member bookmarks, canonical citations, inquiry transfer and rollback, and fresh cooperative setup. [Cutover evidence and local release pair](split-phase-6-review.md#local-release-pair)

## Acceptance for the first implementation slice

The migration evidence records the four inline public editions and their exact body hashes. It separates them from governed workspace editions and ties the upgrade check to the existing identity, publication, and artifact data. [Phase 1 migration evidence](split-profile-migration.md)


- Start the baseline Fractal Synapse installation and retain its original workspace, published records, admissions, and bundled and brokered sign-in flows.
- Enable a neutral profile with a different organization name. Verify the workspace, sign-in, public library, citations, and new pack headers against that name.
- Switch reader mode with an authorized account and verify current and exact publication access at the destination. Exercise an invalid external mode, a stale settings revision, and an idempotent retry. Verify that anonymous, team-scoped, and MCP principals cannot edit settings.
- Reopen a saved workspace pack and compare its bytes and checksum after changing the settings. Verify public export and publication links resolve on the configured public record origin.

## Phase 1 rendering differences for review

Organization settings passed its save, conflict, and retry checks in both viewports. The two independent audits reproduced the same decoded captures. The differences are confined to the native radio controls and the edge pixels of the status panel. The maintainer approved all 14 exact captures in this section on December 8, 2026. Each exception requires the original reference digest, the exact capture digest, the same state, role, fixture and viewport, and passing browser interactions. [Approved exceptions](../tests/visual/exceptions.json)

| State | Approved reference | Pixels | Exact decoded capture SHA-256 |
| --- | --- | ---: | --- |
| external-saved · 1440 × 868 | [Reference](split-mockups/work/admin/organization/external.png) | 137 | `e5d1bba797d70b6b222a993a948a0881f5a2d646b8626c197dae9e12ae5ff53b` |
| conflict · 1440 × 879 | [Reference](split-mockups/work/admin/organization/conflict.png) | 71 | `7ef8b1e4b66e8967433c9b0462ebfdd3c225a3e2f8a5f32818da1db755e1790e` |
| retryable-save · 1440 × 868 | [Reference](split-mockups/work/admin/organization/save-error.png) | 71 | `d7d3ea76c02a282d06d9b4459fd7fcf9392c7fbb01a33ec77250bea1669e9234` |
| external-saved · 390 × 1052 | [Reference](split-mockups/work/admin/organization/external-mobile.png) | 153 | `f444047e78b45495b3a99f08971349dd34bd8a5c63cc0dd58b5c15ac56f28ae1` |
| conflict · 390 × 1119 | [Reference](split-mockups/work/admin/organization/conflict-mobile.png) | 78 | `e6eec947e8623b22aa21813878113a5cf0d787557507dc29b32c1fb0e13fbe25` |
| retryable-save · 390 × 1052 | [Reference](split-mockups/work/admin/organization/save-error-mobile.png) | 87 | `7d5bcf19020bb3355a25097c30eb428b884f25211ed00f4180682d75d6ec3d82` |

The bundled Keycloak login, invalid credentials, initial password, and replacement password interactions also passed. The same two pixels per password field recur at the seam by Show in both Chromium renderer settings. Each exception pins the entire capture.

| State | Approved reference | Pixels | Exact decoded capture SHA-256 |
| --- | --- | ---: | --- |
| provider-sign-in · 1280 × 750 | [Reference](split-mockups/sign-in/provider/index.png) | 2 | `35455806a274872596844463a0fb005e43a52a981ef3c76858a904ba4dcc4bf0` |
| provider-sign-in · 390 × 750 | [Reference](split-mockups/sign-in/provider/mobile.png) | 2 | `4e812159622529e61c7584e1d4c3dcfbe51be5af211dee1900891102e3306d63` |
| invalid-credentials · 1280 × 750 | [Reference](split-mockups/sign-in/provider/invalid-credentials.png) | 2 | `85065c2b19475662dbe97d11ac62df76ff714e7687e9b26ac309c7ff95feba5c` |
| invalid-credentials · 390 × 750 | [Reference](split-mockups/sign-in/provider/invalid-credentials-mobile.png) | 2 | `49f7c87ceaed482342c6fda1b61ebfb14ef07c3b8f9de0108c4074f6d7d5645a` |
| first-password · 1280 × 750 | [Reference](split-mockups/sign-in/provider/first-password.png) | 4 | `db144943b741d678c62e70f7c974640e27cfb2f527cb2daf145def427fcc6767` |
| update-password · 1280 × 750 | [Reference](split-mockups/sign-in/provider/update-password.png) | 4 | `623392c5ea18f219c68fa35ba1f005f77e28281d1261c4eba813d233acf2649f` |
| first-password · 390 × 750 | [Reference](split-mockups/sign-in/provider/first-password-mobile.png) | 4 | `3769f0bf33b882b90358ac3ea9d65683c7ddebdf93fd4c2f2de1b19c5fa0bd9e` |
| update-password · 390 × 750 | [Reference](split-mockups/sign-in/provider/update-password-mobile.png) | 4 | `16a2fa98b950e1de683087b1866b117f81303df558c48b6a8f3e991f281a4d33` |

### Desktop withdrawal review

Three independent audits reproduced the same seven pixels at the lower left corner of the Withdraw public edition button. Both widths passed the canonical-address, official edition, withdrawal receipt, and public 404 checks. Mobile matched exactly. The maintainer approved this exact desktop capture on December 8, 2026. [Approved exception](../tests/visual/exceptions.json)

| State | Approved reference | Pixels | Exact decoded capture SHA-256 |
| --- | --- | ---: | --- |
| External edition withdrawal · 1440 × 879 | [Reference](split-mockups/work/admin/publications/withdraw-external.png) | 7 | `b1c71afcdcf9014714dc848299e9dad92afe1e1ab75d264d173c81f42fb2a9f4` |
