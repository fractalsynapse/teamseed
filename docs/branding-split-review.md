# Fractal Synapse extraction and configurable Teamseed branding

**Revised review draft.** Teamseed owns the governance application. The Fractal Synapse website repository owns the company deployment profile, artwork, sample records, and local identity fixtures. The running demo and both contract locks remain at the released revision during review.

## Product design

### One cooperative identity

Use a single cooperative brand in the workspace header, sign-in and recovery, founding, built-in reader, unavailable page, and bundled Keycloak screens. Display the saved logo alongside the wordmark when one is available, or alongside the saved cooperative name. The logo is optional. A deployment with neither image uses the name as text. Give a branded link the saved name as its accessible label. Bound the image sizes and preserve navigation on narrow screens. A separately uploaded favicon takes precedence, then the logo, then the built-in default icon. Show only the cooperative identity in the header.

In **Administration → Organization settings → Branding**, preview and save the logo, wordmark, or favicon individually. Each slot shows its current state, a file picker, and a Remove action when saved. Preview a selected file and require **Save image** before replacing the public image. Show the updated result and explain which image will be used for the favicon. Removing an explicit favicon restores the logo fallback. Keep the organization name field and reader selection in the existing settings form.

### Sign-in options

Use the [running Fractal Synapse sign-in](branding-split-mockups/sign-in.png) as the reference for the shared screen. Keep the light masthead, public-site link, centered panel, full-width provider buttons with guidance underneath, and the recovery link below the divider. The first available choice uses the filled action and the other choices use the outlined action. The same template handles a single local choice and multiple verified providers. Neither the organization nor the provider key selects a separate layout.

In **Organization settings → Sign-in options**, edit the page heading, button labels, optional guidance, and order. Preview what a signed-out visitor will see. Fractal Synapse seeds its current heading **Sign in to Teamseed**, **Continue with Platfolio** with *For customers and suppliers with a Platfolio account.*, and **Use your Teamseed account** with *For employees and investors with an account set up by Fractal Synapse.* The default heading is **Sign in**. The wording guides sign-in and grants no permissions.

Local sign-in stays available and uses a neutral default label until customized. An identity administrator can configure an external connection from the same section, choose its provisioned settings, test the saved configuration, and enable the verified connection. Unverified and disabled providers stay visible to authorized operators with their state and next action. The public preview and sign-in page include only the enabled verified providers and the local choice. Editing copy or order alone keeps the provider's verification. Changing connection settings requires another successful test. Reuse this editor on the existing Identity connections route so identity administrators can work directly there.

## Service design and configuration

| Actor and starting point | Shortest path and authority | Recovery and evidence |
| --- | --- | --- |
| Organization administrator customizing appearance | Choose a PNG in Branding, review the preview, and save that slot. A verified human with workspace-wide `authority:admin` can upload, replace, or remove an image. | Keep the previous public image on failure. Preserve the selected file when validation or a competing edit blocks saving, and offer reload or retry. Display the saved image and effective favicon. |
| Identity administrator customizing sign-in wording | Edit the heading, select or reorder a choice, update its label and guidance, and save. Requires `identity:admin`. | Preserve edits on failure and reload the current revision before retrying a conflict. The preview matches the public order and wording. |
| Identity administrator enabling an external connection | Open the named deployment-provisioned provider, select its issuer, client, and credential reference, save, and complete **Test sign-in** before enabling it. | Failed or stale test leaves the choice unavailable. Disable removes the public option and blocks new sign-ins through it without deleting identity mappings. Local sign-in and recovery remain available. Evidence is a successful test for the exact saved configuration and a live visitor continuation. |
| Visitor signing in or recovering access | Choose the appropriate labeled method. A local account always has a working sign-in path. The configured website links offer public home, contact, and investor information in external reader mode. | Unknown or disabled choices return to a safe sign-in or recovery state. Use the canonical public library when a website home is absent. Preserve the intended authorized continuation and offer the existing verified account recovery path. |

### Installation and persistence

- Store validated public PNGs and their digest in the Teamseed database alongside the cooperative, with one record per slot. Changes increment the existing organization revision and are idempotent and audited. The PostgreSQL backup includes the images. Use a linked preview only after the save succeeds. Accept PNG up to 1 MiB and 2048 pixels per side. Decode and normalize to static PNG without ancillary metadata. Clients cannot supply fetch URLs, paths, or theme code.
- The bundled Keycloak branding adapter applies the same saved cooperative name and validated public assets. It uses the official login theme and a controlled public image source. The released local stack must prove both providers, image visibility and fallback, password recovery, and successful sign-in after upload and removal. An external provider controls the pages it hosts. [Keycloak theme resources](https://www.keycloak.org/ui-customization/themes)
- The website deployment can seed its images and copy once for new demos and fill previously unset slots during a verified upgrade. Repeated startup preserves operator uploads, removals, and edits. An intentional removal stays removed. Fractal Synapse owns the initial material. Teamseed needs neither the website checkout nor that seed for a fresh generic installation. [Docker Compose includes](https://docs.docker.com/reference/compose-file/include/)
- Use the existing provisioned settings and successful test workflow against a generic registry of external OIDC connections. Each deployment-owned provider key maps to an allowlisted issuer and Keycloak broker alias. Configuration exposes labels and opaque credential references to authorized admins. Secrets remain in the deployment. Changing connection IDs, resetting verification, or choosing a different label never remaps a participant or assigns membership. Preserve the existing keys `teamseed` and `platfolio`, current verified identity mappings, and the original issuer and client on retained installs.
- Retain deployment configuration for public website links and the optional new member pack filename prefix. Use the public reader origin only if external mode is active, and validate that the relative destinations stay on that origin. The website supplies `/`, `/get-involved?topic=account_access#contact`, and `/cooperative/membership/investors`. A pack already saved retains its exact name, bytes, and URI. The public pack retains its existing filename.

## Contract changes for approval

The [revised exact Teamseed patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/branding-split-contract.patch) proposes version `0.23.0-draft` across the three locked contracts. The [current lock](contract-lock.json) stays in force. The website keeps its current page routes, API operations, MCP boundary, and browser handoffs. We will prepare the exact website pin update after the new Teamseed contract revision exists.

| Contract | Proposed change |
| --- | --- |
| Sitemap | Specify one cooperative identity, logo and favicon fallbacks, and the Profile, Branding, and Sign-in options tabs on the existing Organization settings route. Reuse the editor on Identity connections. Preserve the existing chamber order through deployment migration to recorded ranks. |
| HTTP public | Expand the workspace profile with optional branding, public website links, and the effective sign-in heading and choices. Serve a verified PNG through `getPublicBrandAsset` by slot and digest. |
| HTTP branding | Add `PUT` and `DELETE /api/v1/admin/organization/branding/{asset}` with workspace-wide human authority, CSRF, expected revision, and idempotency. Existing organization settings writes retain the same shape. |
| HTTP identity | Add `GET` and `PUT /api/v1/admin/organization/sign-in` for the heading, button copy, and order. Generalize the existing provisioned broker configuration and test workflow to stable external provider keys without removing the local and Platfolio keys. No new login callback path. |
| MCP | Document the browser-only settings operations. Preserve all tools, resources, permissions, and existing response schemas used by tools. |

Sessions, invitations, account links, and recovery continue to enforce the current checks against the exact provider, participant, and continuation. No public metadata exposes credentials, raw issuer settings, or verification proof. Consumers that validate the earlier closed public profile schema or enumerate provider keys need to review the additive profile fields and widened provider type.

## Visual review and design index

These desktop and compact references pin the saved branding, current authorization, and provider states. The Fractal Synapse and Riverbend sign-in references retain their approved artwork. Organization settings and signed-in Home use the shared workspace shell. The existing website references continue to govern the corporate pages. Verify all affected states through the single-stack runner before closing the gate.

| Surface and state | Binding | Draft desktop and mobile references |
| --- | --- | --- |
| Organization settings, default images | `getOrganizationSettings` | [Desktop](branding-split-mockups/admin-default.png) · [Mobile](branding-split-mockups/admin-default-mobile.png) |
| Organization settings, saved artwork and pending upload | `saveOrganizationBrandAsset`, `removeOrganizationBrandAsset`, `getPublicBrandAsset` | [Desktop](branding-split-mockups/admin-custom.png) · [Mobile](branding-split-mockups/admin-custom-mobile.png) |
| Organization settings, editable sign-in and existing verification actions | `getSignInSettings`, `saveSignInSettings`, existing identity operations | [Desktop](branding-split-mockups/admin-sign-in.png) · [Mobile](branding-split-mockups/admin-sign-in-mobile.png) |
| Organization settings, edit a provisioned external connection | `listIdentityConnectionOptions`, `saveIdentityConnection` | [Desktop](branding-split-mockups/admin-connection.png) · [Mobile](branding-split-mockups/admin-connection-mobile.png) |
| Organization settings, local HTTP broker summary | `listIdentityConnections`, `listIdentityConnectionOptions` | [Desktop](branding-split-mockups/admin-connection-local.png) · [Mobile](branding-split-mockups/admin-connection-local-mobile.png) |
| Visitor, configured Fractal Synapse choices | `getPublicWorkspaceProfile`, `createContinuation` | [Desktop](branding-split-mockups/sign-in.png) · [Mobile](branding-split-mockups/sign-in-mobile.png) |
| Visitor, Riverbend with one local choice | Same sign-in layout with neutral copy and no external link | [Desktop](branding-split-mockups/sign-in-default.png) · [Mobile](branding-split-mockups/sign-in-default-mobile.png) |
| Visitor, bundled provider | Realm name and theme resources | [Desktop](branding-split-mockups/provider.png) · [Mobile](branding-split-mockups/provider-mobile.png) |
| Signed-in member, single cooperative header | Shared public profile and existing session | [Desktop](branding-split-mockups/workspace.png) · [Mobile](branding-split-mockups/workspace-mobile.png) |

[Original layout sketch](branding-split-mockups/index.html). Use the referenced PNGs for acceptance. Before replacing existing references, review the matching recovery, required action, founding, public reader and 404 states. Also review every page where `fractalSynapseCompatibility` chooses layout, copy, sort, or access affordances. That includes Membership, invitations, policy editing, ballots and receipts, decisions, chamber views, Administration, and export receipts. Use the current approved references as the comparison set. Obtain a specific decision when removing a branch changes an approved state.

## Ownership and cutover

| Material | Destination and migration |
| --- | --- |
| Fractal Synapse wordmark and company-specific acceptance artwork | Website repository. Its deployment uses the already-owned company wordmark for initial branding when no administrator has saved a choice. Move any remaining Teamseed copies and historical brand references to the website catalog when the replacement references are approved. Keep Teamseed's own product assets. |
| `compose.fractal-synapse.yaml`, Fractal Synapse realm import, Platfolio local realm, and demo identity and membership setup | Website repository under `deployment/fractal-synapse/`. The existing website Compose entry includes generic Teamseed Compose and one website-owned override. Resolve override asset paths from an explicit deployment directory to respect Compose's include path rules. Preserve service and volume names in the existing demo project, including memory limits and loopback bindings. The Teamseed default retains generic bundled Keycloak and support for an enabled OIDC broker. |
| `fixtures/fractal-synapse-public-editions.json`, `fixtures/supplier-onboarding.json`, their company-specific seeding and preservation routines | Website deployment. Separate fresh demo seed from retained-installation upgrade. Use guarded transactional migration by exact workspace and edition IDs. The fresh seed refuses an initialized unrelated installation. The upgrade inserts missing legacy projections without replacing existing rows. The website continues to use only the public HTTP API at runtime. |
| Fixed workspace ID and company-aware authentication, presentation, export, and broker switches | Remove these from active Teamseed startup and runtime. Retained records use existing verified provider subjects and persisted mappings; bootstrap missing mappings only from verified, backed-up evidence during the website-owned upgrade. Populate generic chamber rank on cutover without changing chamber IDs or pinned ballot labels. Set the existing export filename convention through configuration. |
| Historical SQL already applied on release and its integrity ledger | Keep the numbered SQL and checksums intact for existing installations. Historical migrations `047` and `049` include compatibility references; this is deliberate retained history. No current installation selects a brand from those strings. Removing historical references completely would require a separately reviewed migration baseline and restore proof. |

1. Approve this packet and the exact Teamseed diff. Commit only the candidate contracts and present the exact SHA. Update the lock only after approval of that SHA. Repeat the pin approval in the website repository when the new Teamseed revision is known.
2. Implement Teamseed defaults, branding uploads, configurable sign-in, and generic runtime behavior alongside website-owned Compose and seed tooling. Prove the fresh neutral install works from a Teamseed checkout alone. Start the Fractal Synapse demo from the website checkout alone with a pinned Teamseed build or checkout.
3. Rehearse the retained demo upgrade in one disposable integrated stack using backed-up database and export volumes. Verify both sign-in providers, exact bookmarks and citations, public export, existing saved pack checksums and receipt names, invitations, ballots, and decisions. Verify external recovery and contact still reach the website. Compare the approved branded and default references. Test rejected uploads, retry and stale revision, removal and favicon fallback, a newly provisioned broker, stale and failed provider tests, and the public choices after edits and disablement.
4. Cut over the existing local demo only after acceptance. Reuse the existing origin, realm, volumes, workspace ID, and public record IDs. Retain the previous Compose revision and backup for rollback. Remove old company-specific source files after the new website profile proves it owns the same flows.

No implementation or deployment changes are included in this packet.
