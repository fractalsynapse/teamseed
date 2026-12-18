# Phase 6 cutover review draft

The corporate site takes over the original public origin after the Phase 5 release checks. Keep the Phase 4 Teamseed build available through the cutover so the old inquiry intake and worker can be paused and reconciled before retiring them. The Teamseed candidate below is for the retirement step after the separate website passes. [Phase 4 evidence](../../fractalsynapse-website/docs/website-split-review.md#local-implementation) · [Inquiry transfer and rollback](../../fractalsynapse-website/docs/inquiry-cutover.md)

## Visitor and member workflows

| Starting point | Expected path and evidence |
| --- | --- |
| Visitor at the original corporate origin | Read the same website, public records, prospectus, and contact forms. Keep their paths, record identifiers, and section anchors. Verify the approved website artwork and saved public citations. |
| Member with an old `/work` or sign-in bookmark | The website sends the browser to the matched Teamseed page through the proposed 307 compatibility route. Teamseed decides whether to show the record or continue through sign-in. Verify the old invitation, ballot, and private receipt cases with the correct roles. [Website alias proposal](../../fractalsynapse-website/docs/legacy-member-links.md) |
| Visitor at the new Teamseed origin | A fresh installation goes to setup. An initialized installation opens sign-in for visitors and Work Home for authorized sessions. Teamseed owns the built-in governance reader when selected and keeps the existing external-reader redirects. Use the released neutral sign-in and reader references for installations without a corporate website linked. |
| Fractal Synapse member with the external reader enabled | Sign-in and account help keep the approved Fractal Synapse appearance and links to the configured website. Keep the opt-in Fractal Synapse identity configuration with the website deployment. Investor information stays public on the website. Invitation and admission work stays on Teamseed. |
| Visitor with a pending or already accepted inquiry | Preserve the receipt ID, accepted instant, and saved retry key when transferring intake. Resolve old inbox delivery evidence before enabling website delivery of pending items. Verify one saved intake and delivery for equivalent retries. [Inquiry transfer and rollback](../../fractalsynapse-website/docs/inquiry-cutover.md) |

## Visual references

Use the [approved website catalog](../../fractalsynapse-website/docs/design-index.md#public-site-and-sign-in) for the original public origin. Redirects use browser assertions and the destination’s approved reference. Teamseed retains the [generic sign-in and reader artwork](split-review.md#phase-1-visual-boundary) and the existing [Fractal Synapse handoff references](split-review.md#phase-4-website-handoffs) when the external reader is enabled. The Teamseed root is a redirect. The approved corporate 404 shows the Fractal Synapse wordmark and corporate navigation. Keep it on the website and review the Teamseed 404 below for both reader modes.

### Teamseed fallback mockups for approval

Use the cooperative public masthead with the configured name and **Sign in**. **Back to Teamseed** opens `/`, where Teamseed chooses setup, sign-in, or Work Home based on installation state and session. **Browse governance documents** opens `/record`, which serves the built-in reader or hands off to the configured website. The organization name points to the configured public library. Use the same artwork for a retired corporate page, an unknown address, and a withdrawn or hidden public edition at the Teamseed origin. Verify those addresses separately. The fallback returns HTTP 404 with the unavailable address intact and no record content. This design uses the generic fallback already proposed in the sitemap. OpenAPI and MCP need no additional changes for this visual treatment. [Mockup source](split-mockups/phase-6-fallback.html) · [Existing corporate 404](../../fractalsynapse-website/docs/design-index.md#public-fallback)

| Anonymous fixture | Trigger and recovery | Desktop · 1440 × 900 | Mobile · 390 × 820 |
| --- | --- | --- | --- |
| Initialized Riverbend Cooperative, built-in reader | Open a retired path and an unknown path. The primary action reaches Teamseed sign-in. The library stays on Teamseed. | [Desktop](split-mockups/phase-6/404/riverbend-desktop.png) | [Mobile](split-mockups/phase-6/404/riverbend-mobile.png) |
| Initialized Fractal Synapse, external reader | Open a retired path and a withdrawn exact edition. The primary action reaches Teamseed sign-in. The library opens the configured website. | [Desktop](split-mockups/phase-6/404/fractal-synapse-desktop.png) | [Mobile](split-mockups/phase-6/404/fractal-synapse-mobile.png) |

### Route-by-route release acceptance

The seven removed Teamseed sitemap paths all remain website routes in the isolated candidate. Check HTTP 404 on Teamseed for each retired path and run the listed website acceptance on the same paths at the corporate origin. Pin the exact reader and support links as part of the shared browser flow.

| Released address | Website reference and release check |
| --- | --- |
| `/` | [Home](../../fractalsynapse-website/docs/design-index.md#home). Compare both home and governance diagram views. Show the corporate home even when the member already has a Teamseed session. Verify setup, sign-in, and Work Home redirects from the separate Teamseed root. |
| `/what-we-do` | [What we do](../../fractalsynapse-website/docs/design-index.md#what-we-do). Compare both widths and exercise the live project, source repository, and Platfolio sign-in links. |
| `/purpose` | [Purpose](../../fractalsynapse-website/docs/design-index.md#purpose). Compare both widths and follow the published objective and citation links. |
| `/cooperative` | [Cooperative](../../fractalsynapse-website/docs/design-index.md#cooperative). Compare both widths and follow Explore membership. |
| `/cooperative/membership` | [Membership](../../fractalsynapse-website/docs/design-index.md#membership). Compare both widths and follow Get involved and the investor page entry. |
| `/cooperative/membership/investors` | [Investor page](../../fractalsynapse-website/docs/design-index.md#investor-inquiries). Compare default and inquiry states. Verify contact options, durable receipt, and delivery through the website. Check that the inquiry gives no membership or invitation authority. |
| `/cooperative/membership/investors/mini-prospectus.pdf` | [Mini prospectus](../../fractalsynapse-website/docs/design-index.md#investor-prospectus). Download from the investor page and the website API and compare with the approved PDF. |
| `/get-involved` | [Get involved](../../fractalsynapse-website/docs/design-index.md#get-involved). Compare all indexed inquiry states and verify the exact membership continuation and the account recovery topic link. |
| `/record`, `/record/{slug}`, `/record/{slug}/versions/{versionId}` | [Library](../../fractalsynapse-website/docs/design-index.md#public-record) · [Current edition](../../fractalsynapse-website/docs/design-index.md#public-edition) · [Exact edition](../../fractalsynapse-website/docs/design-index.md#public-version). Capture each indexed state, follow saved anchors, download a byte-identical pack from both APIs, and exercise withdrawal and recovery. In external-reader mode verify Teamseed reader handoff to these same website addresses. |
| `/work` and exact `/work/...` links, `/sign-in`, `/sign-in/recovery` | [Legacy bookmark cases](../../fractalsynapse-website/docs/legacy-member-links.md#acceptance-cases). Exercise GET and HEAD for every pinned alias, plus invitation, private receipt, and anonymous continuation cases in the browser. Follow the accepted destination artwork and verify the separate website 404 for unsupported addresses. |

Apply the ownership changes to both design indexes and cross-link the [Teamseed workflow](workflows.md#follow-a-public-record-and-return-to-the-member-portal) and [website bookmark workflow](../../fractalsynapse-website/docs/workflows.md#open-a-member-bookmark-from-before-the-split) after approval. The website Home reference should say, “The corporate home is visible to all visitors. Sign in opens Teamseed, which continues an existing session to Work Home.” The Teamseed Home reference should say, “Use `/` to enter founding setup, sign-in, or Work Home. Fractal Synapse Home is on the corporate website.” Keep the released corporate artwork in the website’s active visual catalog.

## Contract changes for review

The proposed Teamseed patch retires the seven corporate routes and three website-owned HTTP operations, removes their unused schemas and inquiry entry from the MCP browser-only list, and narrows the root and website handoff descriptions to the two deployed services. The [exact Teamseed patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/website-cutover-contract.patch) has SHA-256 `d3fe3b3a6d06ad4e68927872c6d472e225a782ae012d9c6c189f8b36a50c76af` and applies to locked revision `d9cc0b2`. An isolated candidate loaded 50 routes and 128 HTTP operations. All surviving HTTP operation definitions, 27 MCP tools, and five resource templates matched the current contract.

The [exact website alias patch](../../fractalsynapse-website/docs/website-contract-draft/legacy-member-links.patch) adds the bookmarked member routes while Teamseed continues to handle sessions and record access. The maintainer approved the Phase 6 review and both exact revisions on December 8, 2026. Teamseed revision `41df3ba38bfd995b1bf66d6c088cda54e7c5fc32` and website revision `eabaf1ba9f728c4ca924ee76906cb68111c9f974` each reproduce their approved patch byte for byte. Both locks verify. [Teamseed lock](contract-lock.json) · [Website lock](../../fractalsynapse-website/docs/contract-lock.json)

Testing both exact patches together in temporary copies confirmed that the candidate includes all 39 released workspace paths among its 42 workspace paths and retains both sign-in entries. All seven retired Teamseed paths still exist on the website. The four Teamseed public operations the website consumes retain their definitions and referenced schemas from the current Phase 4 lock through the Teamseed candidate. The website keeps all four local HTTP operations. At release, record the actual Teamseed build and contract revision used by the website. The current website OpenAPI link identifies the earlier compatibility baseline.

The disposable two-application rehearsal verified exact inquiry replay on dry rollback and after the website took the original corporate address. It also reconciled a confirmed old inbox acceptance by exact message ID and verified that the website delivered an unsent inquiry once across restart. [Transfer evidence](../../fractalsynapse-website/docs/inquiry-cutover.md#rehearsal-evidence)

After the website accepted and delivered a new inquiry, the rollback rehearsal verified that an unreconciled reverse import stopped without changing the original database. After reconciling delivery records, the original browser recovered the same website receipt from Teamseed. The restored worker delivered a new submission once. [Rollback evidence](../../fractalsynapse-website/docs/inquiry-cutover.md#rehearsal-evidence)

## Local deployment and portal origin

Use the website’s combined Compose configuration for two local checkouts. The website calls `http://app:4321` on the project network, and the browser uses Teamseed’s loopback address. The website also has a separate Compose entry for deployments with an independently reachable Teamseed API. [Local launch](../../fractalsynapse-website/README.md#run-with-teamseed-locally) · [Compose include](https://docs.docker.com/reference/compose-file/include/)

The preflight reproduced connection refusal from the website container through the Docker host gateway to Teamseed’s published loopback port. Audit `teamseed-audit-2413699` launched the actual combined Compose configuration and verified direct Teamseed connectivity, the configured browser sign-in destination, and HTTP 200 on the website home, library, and exact edition. With the audit clock mounted on Teamseed, the integrated browser check passed inquiry delivery and recovery, exact edition links, prospectus download, byte-identical exports, and upstream outage retry. The runner removed the project’s containers and volumes.

When the website takes Teamseed’s former browser origin, keep the existing Keycloak issuer and identity database. Saving a new Teamseed browser origin takes a separate change to the persisted client callback, web origin, logout destination, and affected API and MCP audiences. Keycloak skips import for an existing realm. Verify the exact client settings and complete bundled and Platfolio sign-in, scoped HTTP and MCP requests, and sign-out against a restored copy before using the new origin for members. [Current realm configuration](../config/keycloak/teamseed-realm.json) · [Keycloak realm management](https://www.keycloak.org/server/importExport#_importing_a_realm_during_startup)

### Retarget the existing bundled realm

Use a Keycloak administrator on the retained realm. Capture the prior settings and coordinate the application and client updates in the cutover window while portal access is paused. For a portal that moves to `http://127.0.0.1:4323`, replace the old portal values with these exact values. Preserve the issuer and the existing client IDs and credentials. [Keycloak client administration](https://www.keycloak.org/docs-api/latest/rest-api/index.html#_clients)

| Existing client | Setting | Value at the new portal origin |
| --- | --- | --- |
| `teamseed-web` | Valid redirect URI and valid post-logout redirect URI | `http://127.0.0.1:4323/auth/oidc/callback` |
| `teamseed-web` | Web origin | `http://127.0.0.1:4323` |
| Registered `teamseed-sponsored-api` and `teamseed-sandbox-api` clients | Teamseed API audience mapper | `http://127.0.0.1:4323/api/v1` |
| Registered `teamseed-sponsored-mcp` and `teamseed-sandbox-mcp` clients | Teamseed MCP audience mapper | `http://127.0.0.1:4323/mcp` |

The local Platfolio broker callback targets Keycloak at its existing issuer origin. Keep that address. Check any additional registered clients for portal-specific values and preserve unrelated redirects and audiences. Previously minted tokens contain their original audience. Reconnect clients to the new endpoint and acquire fresh tokens before reopening access. Verify the original profile and membership through both sign-in paths, sign out, then read the same saved edition using both new HTTP and MCP tokens. Use the captured values when rolling the portal origin back. [Platfolio broker fixture](../config/keycloak/platfolio-local-realm.json)

Disposable audit `teamseed-audit-2441556` moved the Teamseed portal from port `14324` to `14424` and placed the website on `14324`. Recreating Keycloak kept the same client ID and old callback and returned HTTP 400 on the first sign-in attempt. Updating the existing client settings restored bundled and Platfolio sign-in and sign-out with the same participants, identity IDs, and memberships. The site linked to the new portal, and new HTTP and MCP credentials read the same exact Supplier onboarding edition. Credentials for the old origin received HTTP 401. The four tested sandbox and sponsored clients issued tokens with the new audiences. The runner exited successfully and removed its resources. This rehearsal used the current Phase 4 builds and a disposable realm. [Executable rehearsal](../tests/acceptance/portal-origin-cutover.test.mts)

```sh
TEAMSEED_KEYCLOAK_ADMIN_PASSWORD=local-keycloak-admin \
  npm run audit -- phase-4-website node --test tests/acceptance/portal-origin-cutover.test.mts
```

## Phase 6 implementation evidence

Teamseed now serves the portal, built-in reader, and public governance API. The website serves the corporate pages, inquiries, prospectus, and public reader through Teamseed’s anonymous API. The seven removed corporate paths return HTTP 404 on Teamseed. The website uses the exact Teamseed contract pin to match old `/work` paths and both sign-in entries. [Teamseed lock](contract-lock.json) · [Website route pin](../../fractalsynapse-website/packages/contracts/src/teamseed-route-pin.json)

| Acceptance | Evidence |
| --- | --- |
| Website and integrated interfaces | The live browser followed an old exact-edition bookmark through sign-in and resumed the same edition. The audit checked GET and HEAD on all 42 workspace templates and both sign-in aliases, including redirect, privacy headers, query handling, and invalid route fallback. Nine integrated HTTP, MCP, and site cases passed in `teamseed-audit-2502270`. |
| Corporate visual parity | The combined runs `teamseed-audit-2529709` and `teamseed-audit-2560848` matched all 86 distinct approved corporate references exactly. The eight recovery captures also matched. The first run caught reader tests importing the retired corporate module. The rerun used the preserved edition fixture and closed all three reader pages. |
| Teamseed visual parity | Both Riverbend and Fractal Synapse 404 references matched at desktop and mobile widths. All twelve captures across retired paths, unknown paths, and hidden exact editions matched and recovery links passed. Runs `teamseed-audit-2519283` and `teamseed-audit-2529709`. |
| Existing Fractal Synapse data | Upgrade run `teamseed-audit-2596763` retained both sign-in identities, the pinned policy, ballot, decision, private receipt, and byte-identical saved knowledge pack. Old website bookmarks reopened the saved records. The unauthorized account received 404 for the private receipt. |
| New cooperative | Fresh run `teamseed-audit-2615628` verified both admission modes, a first binding weighted decision, exact HTTP and MCP exports, public reading, and publication in the cooperative’s own name. All 38 founding references closed. The separate Phase 5 run covers live chamber consent. |

The retained Phase 4 image used for inquiry migration is tagged locally as `teamseed-local:phase-4-cutover-source`. Its image ID is `sha256:034951ed679e1d142253ee3d971fb4d65c26421b053a9bc2509121a35dee93cd`. Verify that image’s Phase 4 contract lock before using it. The migration test accepts an explicitly retained equivalent through `TEAMSEED_CUTOVER_SOURCE_IMAGE`. [Inquiry migration and rollback](../../fractalsynapse-website/docs/inquiry-cutover.md)

Audit `teamseed-audit-2626055` tested that retained image against the new website. It passed forward transfer, delivery reconciliation, and reverse reconciliation after the website accepted a new inquiry. Audit `teamseed-audit-2642757` passed the intended invitation recipient and unrelated member checks, both home entry gates, website intake integration, and the Keycloak portal move. Audit `teamseed-audit-2659765` passed fresh setup and the chamber-consent decision and export path.

Both repositories passed `npm test`. All 38 Teamseed package integration cases passed in `teamseed-audit-2670573`, including the adopted decision’s organization name in an isolated workspace. The website’s delivery integration and four desktop and mobile inquiry and prospectus cases passed in the combined audits. Both repositories build independently with their approved locks.

## Local release pair

| Application | Runtime source revision | Approved contract |
| --- | --- | --- |
| Teamseed | `9ee94148e4cbce32d4ca12063a0b987821a4f7b3` | `41df3ba38bfd995b1bf66d6c088cda54e7c5fc32` |
| Fractal Synapse website | `36966631033fa437cfc23d66ad0bd0c44093fc90` | `eabaf1ba9f728c4ca924ee76906cb68111c9f974` |

Start either checkout independently, or use the website’s [combined local Compose command](../../fractalsynapse-website/README.md#run-with-teamseed-locally). The cutover tests used disposable data. An existing installation can use the [inquiry transfer and rollback procedure](../../fractalsynapse-website/docs/inquiry-cutover.md) and [retained Keycloak client updates](#retarget-the-existing-bundled-realm) with its own saved backups and recorded origins.
