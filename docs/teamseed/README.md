# Teamseed interface design

**Review draft · 2026-12-03**

Teamseed is Fractal Synapse’s official knowledge base, cooperative governance workspace, and public front door. Purpose and objectives guide the bylaws and strategies. Measures show whether strategies are working. Members use proposals, deliberation, and votes to change that record. People and agents export approved direction with exact citations for use in their own workflows and project issue trackers.

This package defines the interfaces before application development. The product direction is established. The labels, visual design, contracts, and implementation sequence below are proposals for review.

| Review area | Reference |
| --- | --- |
| Visual language and component states | [Product design guide](../design.md) |
| Participant journeys and interaction targets | [Service design guide](../workflows.md) |
| Public, workspace, and cross-linked navigation | [Sitemap YAML](../sitemap.yaml) · [Navigation overview](site-map.md) |
| Shared records, HTTP routes, and agent commands | [OpenAPI](../openapi.yaml) · [MCP catalog](../mcp.yaml) · [Interface overview](interface-contract.md) |
| Identity, review decisions, and delivery order | This page |

## Approved public design baseline

The maintainer approved the public design on December 3, 2026. Git revision `e08f623de898a6c4370ea7da562fbc408421050f` pins the public pages, 404 fallback, anonymous authentication mockups, palette, and the public portions of the design and workflow guides. Changes to this baseline require human approval. The authenticated studies remain drafts for the next review. The sitemap, OpenAPI specification, and MCP catalog have their own pinned revision. [Mockup index](../mockups/README.md) · [Interface contract lock](../contract-lock.json)

## One scenario across all three interfaces

In the sample fixture, Fractal Synapse wants to make supplier participation easier. The **Supplier onboarding** strategy has an official version (v3) and a proposed revision (v4). The revision would change the target from 15 to 10 business days. The proposal links to the objective and the measure, shows the exact change, and keeps the arguments for and against with the candidate. The open vote points at v4. The strategy still shows v3 as in force. Adoption would make v4 effective on the recorded date. Publishing would expose its authorized public content.

The measure switches to 10 days when v4 takes effect. An observation made while v3 was in force keeps the 15-day target and its v3 citation, even if the observation is entered later.

A visitor can discover the public objective and find a way to participate. An eligible member can sign in, inspect the proposal, and vote. An authorized agent can retrieve the version in force, cite it by version ID, and draft a proposal for human review. The UI, API, and MCP surface all use the same record identifiers, relationships, and authority checks.

## Identity and cooperative membership

Proposed topology. Bundle a Teamseed-managed Keycloak realm for local operation. Register Teamseed as its OIDC client. Configure the realm to broker sign-in to Platfolio’s Keycloak when its issuer and client configuration are available. Keep the issuer and provider configuration replaceable so a deployment can use an existing compatible realm. Keycloak documents the broker and first-login account-linking flows. [Keycloak Server Administration Guide](https://www.keycloak.org/docs/latest/server_admin/index.html#_identity_broker)

| Participant path | Sign-in | Teamseed access |
| --- | --- | --- |
| Existing Platfolio customer or supplier | Continue with Platfolio. First successful sign-in creates or resolves a Teamseed account from the linked identity. | Verified product activity and organization relationships inform membership status. A separate authorization records who represents the organization in each class. |
| Employee | Use the Fractal Synapse account provisioned by the internal employee system. | The employee system provides membership status. Teamseed applies it to workspace and chamber access. |
| Investor | Use a Teamseed-managed identity after a verified invitation. | The authorized admission decision determines investor membership status. |
| Participant with several relationships | Use one Teamseed account with explicitly linked sign-in identities as needed. | Each employee, customer, supplier, or investor membership has its own status and scope. |
| Agent | Authenticate with a Teamseed-scoped principal or a user-delegated grant, within the configured MCP client flow. | Grants scope reads, exports, drafts, and observation recording. Binding governance actions use a human session with the corresponding authority. |

Teamseed keeps a stable participant ID and resolves sign-in identities using the verified issuer and subject. Linking an existing account requires proof of control or an authorized administrative recovery flow. Matching email addresses alone grants no link. Deactivating a membership or agent grant removes its access at the Teamseed policy boundary. The exact Platfolio client setup and authoritative customer/supplier attributes need confirmation. Until their mapping is configured, a brokered sign-in can create an account with pending membership and a visible next step. [OpenID Connect claim stability](https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability)

The membership mockups show the verified activity source and last sync, membership effective dates, and representation separately. These fields need an authorized browser projection of membership and integration data. The locked membership schema defines status, class, organization, and update time. Review any additional public API fields or duplicate-account resolution operations before adding them to the contracts. [Membership and identity mockups](../mockups/README.md#round-18--membership-and-identity)

## Delivery after design approval

| Increment | Observable acceptance |
| --- | --- |
| 1. Linked official documents | Astro serves public and signed-in routes. Load a sandbox fixture with a provenance record for its initial effective and published versions. Hono and MCP return the same permitted versions and relationships. An editor can draft the next version, a reader can cite the effective version, and a guest can see the published version. Local and brokered sign-in resolve participants in a test realm. |
| 2. Proposals and deliberation | A contributor pins a candidate version to a proposal, compares it with the current version, and collects support and opposition. An authorized agent drafts the same proposal through MCP and hands it to a human reviewer. Conflicting edits require reconciliation and retries cannot duplicate records. |
| 3. Ballot, decision, publication, and export | An approved policy determines eligibility, weights, quorum, and adoption. A test ballot yields a reproducible decision. A publisher can release an authorized public edition. The workspace header, API, and MCP produce the same approved knowledge snapshot for the same scope and cutoff. |
| 4. Strategy evidence and rollout | Teams link measures to effective strategies, record observations, and use those results as evidence for the next revision. Confirm the production Platfolio integration and check revocation and multi-role scenarios before relying on it. |

Astro owns page composition and server-rendered document content. Client islands are proposed for the editor, diff controls, argument forms, and ballot. Hono serves the HTTP contract. The MCP server offers typed tools and version-addressable resources backed by the same domain rules. [Astro islands](https://docs.astro.build/en/concepts/islands/) · [Hono routing](https://hono.dev/docs/api/routing)

## Decisions for review

- **Review the authenticated workspace.** Confirm workspace navigation, document and proposal layouts, and parity between human and agent interfaces. The public and anonymous authentication designs are recorded in the [approved mockup index](../mockups/README.md).
- **Confirm identity ownership and claims.** Confirm the Platfolio realm and broker client, the trusted customer/supplier relationship identifiers and their revocation path, and how an organization designates the human who can act for it. Local fixture sign-in can be designed before these values are known.
- **Approve the first binding voting and publication policies.** Decide which strategies require a member vote, who may propose and publish, how classes and eligible capital interests are weighted, how dual memberships and quorum work, and who can see tallies. These choices govern official adoption. A sandbox can exercise the contract with a clearly designated test policy.
