# Teamseed mockups

**Approved public design baseline · December 3, 2026.** The Fractal Synapse public pages, 404 fallback, and anonymous authentication mockups in this directory are approved for implementation planning. Changes to this baseline require human approval. The linked guides describe the design and identify capabilities that require contract review. [Product design guide](../design.md) · [Service design guide](../workflows.md) · [Contract lock](../contract-lock.json)

## Public fallback

| Response | Mockups | What to review |
| --- | --- | --- |
| 404 | [Desktop](404/index.png) · [Mobile](404/mobile.png) | A shared page for unknown URLs and hidden records. The recovery links lead to the homepage or governance library. |

## Round 3 · Cooperative, membership, and participation

| URL | Mockups | What to review |
| --- | --- | --- |
| `/cooperative` | [Desktop](cooperative/index.png) · [Mobile](cooperative/mobile.png) | Follow a stakeholder group to its membership details. Review the founding story and timeline between the diagrams, then follow the steps from a proposal to a published decision. Timeline entries after the 2023 founding are illustrative. |
| `/cooperative/membership` | [Desktop](cooperative/membership/index.png) · [Mobile](cooperative/membership/mobile.png) | Choose the next step for an employee, customer, supplier, or investor. See where sign-in, invitation review, and membership approval fit. |
| `/get-involved` | [Desktop](get-involved/index.png) · [Mobile](get-involved/mobile.png) | Start with Platfolio and the open application ecosystem, check membership, or use the contact form. |

**Review the path.** Open **Cooperative** from [Home](index.png), then choose **Suppliers** in the diagram. An existing supplier follows **Check supplier membership** to the protected membership route. If sign-in is needed, the intended destination resumes after authorization. A prospective supplier opens **New supplier inquiries** and lands at the contact form on **Get involved**. Contact submission requires contract review. The product action leads to the [live Platfolio site](https://platfolio.dev/).

## Round 2 · Projects, purpose, and governance library

The sample publications illustrate document titles, dates, and edition links. The objective statements reflect Fractal Synapse’s public benefit goals.

| URL | Mockups | What to review |
| --- | --- | --- |
| `/what-we-do` | [Desktop](what-we-do/index.png) · [Mobile](what-we-do/mobile.png) | Visit the live Platfolio site or open a project’s GitHub repository. Follow the projects to Purpose or browse published governance documents. |
| `/purpose` | [Desktop](purpose/index.png) · [Mobile](purpose/mobile.png) | Read why Fractal Synapse exists and open the source document for any of its three public benefit objectives. |
| `/record` | [Desktop library](record/index.png) · [Mobile library](record/mobile.png) | Browse Bylaws, Purpose and objectives, Goals, and Strategies. Eight sample goals and twelve sample strategies show how the cards work at scale. |
| `/record` · Filtered strategies | [Desktop](record/filtered-strategies.png) · [Mobile](record/filtered-strategies-mobile.png) | Filter by objective and goal to see the two sample strategies for self-hosted deployments. Open a strategy from its title or jump to its goal from the card footer. |
| `/record` · Export knowledge | [Desktop](record/export-knowledge-pack.png) · [Mobile](record/export-knowledge-pack-mobile.png) | Choose shelves for the public Markdown snapshot. Review the scope and exact source links for each book. |
| `/record/bylaws` | [Desktop](record/bylaws/index.png) · [Mobile](record/bylaws/mobile.png) | Read all bylaws in one book. Use **Contents** to jump between articles. |
| `/record/purpose` | [Desktop](record/purpose/index.png) · [Mobile](record/purpose/mobile.png) | Read the purpose book and follow it to the three public benefit objectives. |
| `/record/pilot-self-hosted-deployments` | [Desktop](record/pilot-self-hosted-deployments/index.png) · [Mobile](record/pilot-self-hosted-deployments/mobile.png) | See what success looks like and follow the goal back to individual ownership or forward to its strategy. |
| `/record/guided-self-hosted-deployment` | [Desktop](record/guided-self-hosted-deployment/index.png) · [Mobile](record/guided-self-hosted-deployment/mobile.png) | See the strategy’s measurable outcome and how it is calculated. Follow it back to the goal. |
| `/record/individual-ownership/versions/ver_individual_ownership_1` | [Desktop](record/individual-ownership/versions/ver_individual_ownership_1/index.png) · [Mobile](record/individual-ownership/versions/ver_individual_ownership_1/mobile.png) | Read an earlier edition in the book reader, jump to a section, copy the edition citation, and find the current publication. |

**Review the path.** From [Home](index.png), choose [Purpose](purpose/index.png) and **Read objective**, or find the same title in [Governance documents](record/index.png). Both lead to the [current individual ownership book](record/individual-ownership/published.png), with a [mobile view](record/individual-ownership/published-mobile.png). **Read edition 1** opens the exact edition. The export screen previews the contents and scope of a proposed download.

The [individual ownership book](record/individual-ownership/published.png) shows its parent purpose and supporting goals. The [self-hosted deployments goal](record/pilot-self-hosted-deployments/index.png) shows its parent objective and supporting strategies. Success criteria and measures live in the reader. The additional card titles test the grid and filters. The review path uses the linked individual ownership, self-hosted deployments, and guided deployment readers.

## Round 1 · Public home and anonymous authentication

This set uses the Teamseed paper-and-pine palette, Space Grotesk for headlines, and Geist for body and interface text. Folder names mirror URL paths. Use `index.png` for the primary view and a descriptive filename for a state or narrower layout.

### Teamseed pages

| URL | Mockups | What to review |
| --- | --- | --- |
| `/` | [Desktop](index.png) · [Mobile](mobile.png) | Discover Platfolio and the three public benefit objectives. See how stakeholders govern the cooperative and how its decisions become work. Browse **Governance documents** or choose **Get involved**. |
| `/record/individual-ownership` | [Desktop](record/individual-ownership/index.png) · [Mobile](record/individual-ownership/mobile.png) | Read the objective on decentralization and individual ownership. |
| `/record/environment-and-communities` | [Desktop](record/environment-and-communities/index.png) | Read the objective on computing that benefits the environment and communities. |
| `/record/accessible-ai` | [Desktop](record/accessible-ai/index.png) | Read the objective on access to AI, freedom, and security. |
| `/sign-in` | [Desktop](sign-in/index.png) · [Mobile](sign-in/mobile.png) · [Expired sign-in](sign-in/expired.png) | Customers and suppliers can use Platfolio. Invited employees and investors can use their Teamseed account. |
| `/sign-in/recovery` | [Choose the sign-in provider](sign-in/recovery/index.png) | Recovery goes to the provider that owns the account. Show this choice when the provider is unknown. |

The objective readers preview proposed public editions at the existing `/record/{slug}` route. The slugs identify the three draft records. See [Public destinations](../design.md#public-destinations) for the purpose of each public page and how readers link to the workspace.

### Keycloak screens

The realm paths show the provider-hosted handoffs without transient OAuth or recovery parameters. `teamseed` and `platfolio` identify the Teamseed and upstream provider in these mockups. Actual hosts and upstream realm names come from deployment configuration. Platfolio keeps its own visual identity.

| Provider path | Mockups | When it appears |
| --- | --- | --- |
| `/realms/teamseed/protocol/openid-connect/auth` | [Teamseed login](realms/teamseed/protocol/openid-connect/auth/index.png) · [Mobile](realms/teamseed/protocol/openid-connect/auth/mobile.png) | An employee or investor chooses Teamseed and needs to authenticate. |
| `/realms/teamseed/login-actions/authenticate` | [Invalid credentials](realms/teamseed/login-actions/authenticate/invalid-credentials.png) | A sign-in attempt fails. The identifier remains available and recovery is one action away. |
| `/realms/platfolio/protocol/openid-connect/auth` | [Platfolio login](realms/platfolio/protocol/openid-connect/auth/index.png) | A customer or supplier needs to authenticate with the upstream provider. |
| `/realms/teamseed/login-actions/reset-credentials` | [Request reset](realms/teamseed/login-actions/reset-credentials/index.png) · [Check email](realms/teamseed/login-actions/reset-credentials/check-email.png) | A Teamseed user starts recovery. The acknowledgement uses the same wording for any submitted address. |
| `/realms/teamseed/login-actions/required-action` | [Choose a new password](realms/teamseed/login-actions/required-action/update-password.png) · [First-time password](realms/teamseed/login-actions/required-action/first-password.png) | The provider requires a new password after a verified recovery link or during invited setup. |
| `/realms/teamseed/login-actions/action-token` | [Expired reset link](realms/teamseed/login-actions/action-token/expired.png) | The reset link can no longer be used. The next action requests a fresh one. |
| `/realms/teamseed/login-actions/first-broker-login` | [Review missing profile details](realms/teamseed/login-actions/first-broker-login/review-profile.png) · [Verify an existing account](realms/teamseed/login-actions/first-broker-login/link-account.png) | An enabled broker flow needs missing details or proof of control before linking an existing account. |

The workflow determines whether each conditional Keycloak screen appears. The upstream provider owns Platfolio recovery. [Keycloak login routes](https://github.com/keycloak/keycloak/blob/main/services/src/main/java/org/keycloak/services/resources/LoginActionsService.java) · [Keycloak login and brokering settings](https://www.keycloak.org/docs/latest/server_admin/index.html)

### Approved mechanics

- A signed-out visit to `/` shows the public home. A visit with an active session redirects to the dashboard at `/work`.
- A sign-in started from a protected link resumes that destination after the session and access are verified. The normal sign-in entry continues to `/work` when there is no specific destination. A pending membership shows the account’s next step.
- Use the known provider directly when recovery starts from its login screen. A first Platfolio sign-in can proceed directly when the provider supplies the required details. Linking an existing account requires proof of control.
- After a successful identity handoff, Teamseed’s callback resumes the task. The callback is a redirect. The signed-in dashboard and invitation review are outside this image set.
