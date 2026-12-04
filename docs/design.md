# Teamseed product design guide

**Public and anonymous authentication designs approved.** This guide defines the visual language, navigation, and interaction patterns for Fractal Synapse’s public site and cooperative workspace. It pairs with the [service design guide](workflows.md) and the [approved public mockups](mockups/README.md). The authenticated workspace studies remain open for design review. Fictional records illustrate the experience.

Teamseed should feel like a publication a visitor can understand and a reliable record a member can act on. Every decision page should tell a reader which text governs today, what could change, and what the reader can do about it. Every working page should let people and agents trace their work back to the governing document and the objective it serves.

## Evidence and design decisions

Use the same review sequence as Platfolio. Start with the service journeys, test them in representative screens, then review the UI, API, and MCP as three ways to complete the same work. Teamseed supplies the greenfield comparison for this method. Its visual language and vocabulary come from the cooperative and its documents.

| Reference | What it establishes | Teamseed decision |
| --- | --- | --- |
| Platfolio product and service design guides supplied for this review | Organize design around a stable subject, visible scope, the next useful action, and observable evidence of completion. | Keep the document and its version in view. Use one clear primary action and give each role a direct entry to the relevant task. |
| Teamseed’s first public and workspace mockups | The public site and document workspace share warm paper and pine actions. The supplier example makes the difference between current and proposed text concrete. | Carry forward the palette and use the same fixture for public reading, document search, proposals, voting, and outcome review. |
| Fractal Synapse wordmark | The geometric lettering and teal color establish the public brand. | Set the wordmark in a light masthead. Use a contemporary sans-serif system for page content that can sit alongside different organization and provider wordmarks. [Wordmark reference](mockups/assets/fractalsynapse-wordmark.png) |
| Teamseed’s existing site map and interface contract | Documents, proposals, decisions, and publications are linked records with separate states and visibility. | Give each record a durable address. Use direct links and contextual panels so the reader can reach the related record without going back through an index. [Site map](teamseed/site-map.md) · [Interface contract](teamseed/interface-contract.md) |

## Visual language

### Surfaces, color, and contrast

Paper is the workspace canvas and the public editorial surface. An off-white panel is the reading and form surface. The quiet sidebar and fine dividers group related work. Pine identifies the primary action and link. The public site can use a deep green panel for an explanation or a useful visual. Workspace panels reserve strong color for interactions and named states. Use elevation for a menu, sheet, or dialog that overlaps the page.

The light values carry forward the existing direction. The companion dark values are proposed for review. The application should offer **System**, **Light**, and **Dark**, with the system setting as the first-visit default. The static mockup uses light by default and accepts `theme=dark` for comparison.

![Teamseed light and proposed dark palettes shown side by side with a sample document heading, links, controls, status labels, and surface swatches. The table gives the exact values.](color-palette.png)

| Color role | Light | Proposed dark | Placement |
| --- | --- | --- | --- |
| Canvas | `#F7F5EE` | `#17221D` | Page background |
| Surface | `#FFFEFA` | `#1F2F27` | Document, form, and card body |
| Subtle surface | `#F1F1E9` | `#24382E` | Sidebar and low-emphasis context |
| Raised surface | `#FFFEFA` | `#293B32` | Menu and dialog |
| Text | `#182A23` | `#EBF3EC` | Headings, body, and primary values |
| Secondary text | `#4F6258` | `#B8C8BC` | Supporting text, dates, and attribution |
| Divider | `#D7DDD4` | `#40564A` | Decorative separation |
| Control border | `#758278` | `#8DA197` | Interactive boundaries |
| Primary action / hover | `#245843` / `#1D4937` | `#B5DFBF` / `#C8ECD1` | Primary button fill |
| On primary | `#FFFEFA` | `#14291D` | Primary button text and icon |
| Link | `#245843` | `#B5DFBF` | Inline links and selected navigation text |
| Focus | `#2959A3` | `#A8C9FF` | Offset keyboard focus ring |
| Selected / positive tint | `#E3F0E5` | `#2E4A39` | Selected navigation, in-force label, support argument |
| Attention text / tint | `#774509` / `#FBEDD4` | `#F3CC91` / `#503820` | Voting open, pending review, opposition label |
| Error text / tint | `#8F2B37` / `#FBE8E9` | `#FFBAC0` / `#4C2830` | Rejected input or failed operation |

Aim for at least 4.5:1 for normal text and 3:1 for relevant control boundaries and focus marks. Keep text labels on states, options, and diff sections. The labels **For** and **Against** describe the position of an argument. Give the two positions equal visual weight, and present **Approve**, **Reject**, and any policy-permitted abstention as neutral, equally legible options without a preselection. [WCAG 2.2 contrast and focus](https://www.w3.org/TR/WCAG22/#contrast-minimum)

On the flat tokens, primary button text measures **8.15:1 light / 10.46:1 dark**, secondary text on the reading surface **6.46:1 / 8.05:1**, and the control border on the subtle surface **3.54:1 / 4.57:1**. These are palette measurements. Review rendered focus, error, disabled, and overlay states as the components are built.

### Typography, shape, and spacing

- Use **Space Grotesk** at 600–700 for headlines and diagram headings. Its geometric forms complement the Fractal Synapse wordmark and carry across organizations. Fall back to Geist, then the system sans. Give each organization’s wordmark its own asset and accessible name. [Space Grotesk](https://github.com/floriankarsten/space-grotesk)
- Use **Geist** for long-form documents, public body text, navigation, forms, metadata, and labels. Start at weight 400 for reading, 500 for navigation, and 600–700 for emphasis and controls. Fall back to the system sans. Use system monospace for technical identifiers and tabular numerals for comparable measures or tallies. Use sentence case throughout. [Geist](https://vercel.com/font)
- Set reading text at 17–18 px with a line height near 1.6 and a measure of roughly 68 characters. Default interface text is 15 px. Metadata and navigation can use 13–14 px. The workspace headline ranges from roughly 40 px in compact layouts to 60–67 px in wide layouts. The public homepage headline ranges from about 38 px in compact layouts to 83 px on wide screens. Scale type and let headings wrap.
- Use 4, 8, 12, 16, 24, 32, 48, and 64 px spacing steps. Use 16 px compact gutters and expand to 32–48 px on wide workspace pages. Use about 6 px control radii, 9–12 px for panels, shallow rectangular status labels, and circles for avatars.
- Give primary controls and touch actions a 44 px target. Pair icons with words for consequential actions. Keep visible keyboard focus and a reading order that makes sense with a screen reader. At 320 px and when zoomed, form choices and record content should reflow into one column. A comparison can stack current text above proposed text. [WCAG 2.2 reflow and target size](https://www.w3.org/TR/WCAG22/#reflow)

## Navigation and page anatomy

```text
Public header        Fractal Synapse · What we do · Purpose · Cooperative · Governance documents · Sign in
Public landing       Fractal Synapse · Get involved · Featured project · Public benefit objectives · Cooperative · Governance documents

Workspace header     Teamseed · Fractal Synapse · Search · Account
Workspace sidebar    Home · Knowledge · Governance · Progress · Administration (when authorized)
Content header       Parent link · Title · Scope and status · Next action
Reading or work pane Document text, comparison, form, or action list
Optional context     Related records, version history, or the ballot for this proposal
```

| Region | Placement and behavior |
| --- | --- |
| Public header and documents | Keep **Get involved** prominent in the homepage hero. Visitors can read a published document with its title, edition, and publication date. The sign-in link preserves a valid participation destination. |
| Public homepage | Introduce Fractal Synapse as a cooperative and Public Benefit Corporation. Feature Platfolio as the first project and link to its project page. Put the three public benefit objectives next, each with its own **Learn more** link. Use **Sign in** for portal access. Introduce Teamseed by name as a project on **What we do**. Give the stakeholder and decision diagrams their own sections. Link each stakeholder in the diagram to a plain-language benefit and the corresponding account path. |
| Workspace header and sidebar | Search and Account remain reachable in the shell. Use a roughly 210–224 px sidebar on wide pages. On narrow screens replace the sidebar with a labeled keyboard-operable menu. Keep the active navigation item clear. |
| Work home | Start with eligible ballots, assigned reviews, personal drafts, and actions due. Each row names the record, version or scope if relevant, and a direct next action. Put frequently used destinations here only when they add value for that role. |
| Content header | Use a real parent link and one H1. Put state, relevant date, and version close to the title. Offer one prominent contextual action, such as **Review proposal**. Put infrequent actions in context. |
| Local navigation | Use one short row of section links where a long record benefits from it. Anchor links navigate within that record. Use durable routes for distinct records such as a decision or an exact version. Preserve filters and return position on back navigation. |
| Context pane | On wide layouts reserve roughly 260–300 px for related records, status, or a ballot. Stack it into the reading order on compact screens. Link directly from the header to the ballot so a returning voter can skip straight to it. |

**Search and deep links.** Put Search in the workspace shell and offer a shortcut when focus is outside an editor. Group results by document, proposal, decision, and progress as those capabilities arrive. Each result names its type and relevant state. Default document search to the edition in force. Show archived or draft records when intentionally requested and authorized. A result opens the exact permitted record. Anonymous search and public links use public editions only. [Workspace routes](teamseed/site-map.md#workspace)

**Public teaching diagrams.** Use labeled connections to show employees, customers, suppliers, and investors taking part in member governance. Show the direction from purpose and objectives through bylaws, strategies, measures, and actions. Connect results back to the next proposal. Show how members propose a revision, consider arguments for and against, vote when eligible, and record the outcome. Give diagrams a readable order on narrow screens. [Public homepage mockups](mockups/README.md#teamseed-pages)

### Public destinations

| Header link | What a visitor finds |
| --- | --- |
| **Fractal Synapse** · `/` | The corporate front door. Start with a project, a public benefit objective, or a way to get involved. An active session goes to the work dashboard. |
| **What we do** · `/what-we-do` | The projects Fractal Synapse builds, what each is for, and where to explore it. Feature Platfolio first and describe Teamseed as the governance software behind the Fractal Synapse portal. Give a project with a verified public site a prominent **Visit [project]** button and place its GitHub text link next to it. [Platfolio site](https://platfolio.dev/) · [Platfolio repository](https://github.com/fractalsynapse/platfolio) |
| **Purpose** · `/purpose` | The reason Fractal Synapse exists and an overview of its three public benefit objectives. Individual ownership, benefits for the environment and communities, and accessible AI each link to a dedicated objective reader. |
| **Cooperative** · `/cooperative` | Show how employees, customers, suppliers, and investors take part. Place the founding story and chronological milestones between the stakeholder diagram and the light-green decision process. Link to membership and the published rules. |
| **Membership** · `/cooperative/membership` | What each member class can do, how to check membership, and how to use an invitation. A link from the stakeholder diagram opens the corresponding class on this page. |
| **Get involved** · `/get-involved` | Lead with the open application ecosystem and a direct link to Platfolio. Follow with membership and supplier paths. Link supplier inquiries to the contact form on the same page. Recognize existing invitations and explain how to resume from the issued link. |
| **Governance documents** · `/record` | The searchable library of governance books. Browse by shelf or search by keyword, then open a book at its current published edition. The Bylaws shelf leads to one book with all its articles. Offer **Export knowledge** at the top of the library. |
| **Sign in** · `/sign-in` | Entry to the Fractal Synapse portal. Customers and suppliers use Platfolio. Invited employees and investors use their invitation-based account. |

The objective **Learn more** links use the existing `/record/{slug}` reader. It presents the latest authorized public edition with plain-language explanation and authorized related records. A published document with a version can be cited at `/record/{slug}/versions/{versionId}`. **Purpose** explains the commitments and links to the source documents. **Governance documents** makes those same documents and other authorized publications discoverable. The proposed display label maps to the locked sitemap’s `public-record` route at `/record`. [Sitemap](sitemap.yaml)

The public contact form collects a name, reply email, topic, and message. It is available before sign-in. Confirm acceptance inline and keep the message and other safe inputs available after a recoverable error. Review how the form submits and routes inquiries before adding it to the implementation contracts.

**Project colors.** Choose a card accent from each project’s approved wordmark or palette and use the Fractal Synapse paper-and-pine treatment as the default. The mockups use violet for Platfolio and pine for Teamseed. Apply the accent to the card surface, border, and primary button where it meets contrast requirements. Site navigation and controls outside the project card use Fractal Synapse colors.

### Governance library and book reader

A document is a book with an ordered table of contents, even if it has a single section. Group books by type. Publish the bylaws as one book and use sections and subsections for articles and clauses. Keep search results and edition links attached to the book, with section anchors when a result points to an article. Keep published decisions findable from public search and link them to related books when the publication permits. One edition pins the whole book. Show the current or earlier publication status, edition identifier, and date beside **Copy citation**. A citation carries the exact edition URL and can include a section anchor when relevant.

Organize the library into four shelves. Bylaws set the governance rules. Purpose and objectives state why Fractal Synapse exists and what it aims to accomplish. Each **goal** links to its objective and states a success criterion. Each **strategy** links to its goal and includes the measurable outcomes used to track progress. This follows OGSM, with measures shown alongside their strategy. Preserve the measure target and strategy edition that applied to each historical observation. [OGSM framework](https://www.ogsm.com/en/ogsm-model)

Use a consistent card grid with the book title and edition. Put a goal’s objective link or a strategy’s goal link in the card footer. Keep success criteria and measurable outcomes in the book. Search by keyword and filter by shelf, objective, or goal. An objective filter narrows the list of available goals. Preserve the filters when a reader returns from a book and offer **Clear filters** in the filtered view.

The card title opens the book’s current published reader. A parent link opens the parent book directly. On the reader, show the published parent and immediate children as separate groups beside the text. An objective shows its parent purpose and supporting goals. A goal shows its parent objective and supporting strategies. A strategy shows its parent goal and the measures in its text. Include only published relationships visible to the reader. When viewing an exact edition, use an edition-specific relationship where the publication supplies one. [Library and reader mockups](mockups/README.md#round-2--projects-purpose-and-governance-library)

Evaluate a themed Astro Starlight reader for the public books. Reuse the corporate masthead, paper-and-pine colors, and typography. Use a book-specific contents sidebar on wide screens and a labeled disclosure on small screens. Override the page shell and metadata controls where needed for edition status, citations, and other published editions. Test how the reader consumes the existing public edition data and preserves the existing routes and visibility rules before choosing the integration. [Starlight CSS and styling](https://starlight.astro.build/guides/css-and-tailwind/) · [Starlight sidebar navigation](https://starlight.astro.build/guides/sidebar/) · [Starlight component overrides](https://starlight.astro.build/guides/overriding-components/)

**Export knowledge** previews a dated snapshot of the current public governance books. Download one Markdown file in library order. Start with all four shelves selected and let readers choose fewer shelves for a smaller context. Keep full book text and section headings together. Include publication dates, exact edition links, and the authorized relationships between objectives, goals, strategies, and measures. A future signed-in export would need explicit authorization and a way to identify the governing editions in force. The goal book, its typed links, and the export are proposals for contract review before implementation. [Library and export mockups](mockups/README.md#round-2--projects-purpose-and-governance-library)

In **Knowledge**, an authorized participant opens the official working document at `/work/knowledge/{documentId}` and can link to a specific version. The workspace shows the edition in force and permitted relationships such as governing bylaws, strategies, measures, actions, or proposals. This lets members work from the governing text and gives authorized agents the same record and version references through MCP. [Sitemap](sitemap.yaml) · [OpenAPI](openapi.yaml) · [MCP catalog](mcp.yaml)

## Accounts, teams, and profiles

| Surface | Design and authority |
| --- | --- |
| Visitor and public identity | Fractal Synapse’s purpose, work, cooperative structure, and published record give a visitor a clear path to act. Display people’s names or member classes publicly only if included in approved public content. |
| Sign-in | Offer **Continue with Platfolio** to customers and suppliers and **Use your Teamseed account** to invited employees and investors. Reuse a valid session. Carry the original destination through sign-in, then check access to it. Show recovery for the appropriate identity provider. |
| Account | One account shows linked sign-in methods, memberships and their status, invitations, and sign-out. A person with several roles sees those relationships together. Provide one clear next step for a pending invitation, unverified relationship, or unresolved account link. |
| Team and chamber | Team labels identify the owner or audience of work. Chamber labels identify an employee, customer, supplier, or investor membership. Show class and eligibility on a ballot, and a chamber roster only to people allowed to see it. If an organization participates, show the represented organization beside the authorized representative. |
| Agent grant | Show who authorized it, what work and records it covers, its current state, and the human review destination when required. Machine actions have the same record IDs and leave attributed evidence. |

Use proof of account control for linking identities. Teamseed evaluates membership and voting authorization from approved records. Sign-in and membership each get their own visible state. Keep provider and production claim choices in the [identity design](teamseed/README.md#identity-and-cooperative-membership).

## Component patterns and state language

| Component | Composition and behavior |
| --- | --- |
| Public record card and reader | Show type, descriptive title, and useful excerpt. Link to the published edition and related public records. The publisher preview uses the same content and links a visitor will see. |
| Document reader and version history | Label the version and its effective date at the top. Keep an exact-version citation and list previous versions, their status, and visible adoption links. Place one **Review proposal** action in the header when it is the next useful step. |
| Draft editor | Start from the known document and version, prefill the content, and keep the text and related records together. Save resumable work. Show the comparison and rationale in the same flow as **Send for review**. Keep edited text available when the base goes stale. |
| Proposal comparison | Lead with what would change. Show **Current** and **Proposed** version IDs and the changed text, with links to both full versions. Keep its next action, stage, and closing time within reach. |
| Argument pair and composer | Display both positions in reading order with equal space, candidate version, author, and authorized evidence. **Argue for** and **Argue against** open the same composer in place with the chosen position. Preserve the draft on a recoverable error. |
| Ballot and receipt | Show the exact candidate, close time with zone, applicable rule, and the voter’s eligible capacity. Place neutral choices and one **Cast vote** action together on the review surface. A generic receipt confirms acceptance. Display a vote choice in a receipt only when the applicable policy permits it. |
| Decision and publication | Show the outcome, policy version, permitted tally, effective date, and adopted edition if any. Put **Preview public edition** on the authorized publication flow. Publish after review and return the public permalink. |
| Lists, queues, and filters | Start with name, state, and the next action. Add scope, dates, or owner where useful. Link the name directly. Reuse the current scope, preserve filters on return, and offer a clear way to reset a filter. |
| Measures and action updates | Show the target from the strategy edition in force. Show each observation with its date, value, unit, original target, and source edition. Put the action owner, due date, and progress next to the governing strategy link. Edit the observation or note in context. |
| Notices and recovery | Name the result or blocker and give the next permitted action. Show field errors near their inputs and keep safe text on retry. Use the public 404 for an unknown page or when a record’s existence is hidden. Offer **Back to homepage** and **Browse governance documents**. [404 mockup](mockups/404/index.png) |

Use distinct labels for the record and the process. **In force** describes the effective document, **Proposed** describes the candidate, **In deliberation** and **Voting open** describe participation, **Adopted**, **Rejected**, or **No quorum** describe the outcome, and **Published** describes the public edition. An adopted future revision carries its effective date and the current version keeps its **In force** label. Reserve a success message for a confirmed receipt or observed state. During an uncertain submission, check for the existing result before offering a retry. [State and error contract](teamseed/interface-contract.md#consistency-and-errors)

## Core Teamseed journeys

1. **Discover and get access.** Read before signing in. A public record, invitation, or ballot link owns its return destination. An active member goes straight to the work. A pending member sees the exact next step. [Discovery and access](workflows.md#1-discover-teamseed-and-get-access)
2. **Read authoritative direction.** Open a document from search, a work item, or a direct link. Read the version in force and follow **Objective**, **Governed by**, **Measure**, or **Action** from that page. Copy an exact citation from the version being read. [Knowledge workflows](workflows.md#2-find-read-and-cite-official-knowledge)
3. **Propose, debate, and vote.** Start a revision from the effective document. Keep change and rationale in one authoring flow. Members compare the candidate, consider the arguments, and submit from the reviewed ballot with no extra confirmation screen. [Proposal and deliberation](workflows.md#3-propose-and-deliberate) · [Voting](workflows.md#4-vote-and-record-a-decision)
4. **Adopt, publish, and act.** Read the recorded outcome, the date it takes effect, and the new version when applicable. A publisher previews the exact public edition. A work owner follows the effective strategy from a measure or action and records how the work went. [Publication](workflows.md#5-publish-and-distribute-the-record) · [Progress](workflows.md#6-turn-strategy-into-work-and-evidence)
5. **Work with an agent.** A scoped agent can cite an exact version, draft a proposal, or update authorized progress. Its human review link lands on the same candidate and outcome context. [Agent workflows](workflows.md#8-repeat-and-automate-work-safely)

## UI, OpenAPI, and MCP design together

Use the same review unit for each channel. Identify the actor and scope, exact target and expected version, any required review, the result, and the recovery path. The sitemap describes entry points, OpenAPI describes versioned HTTP operations, and the MCP catalog gives agents typed operations and citable resources. Astro composes the pages and small interactive islands. Hono and the MCP server apply the same business rules, including visibility, stale-version handling, and idempotency. Review changes to the three contracts together. An authorized human must approve the exact revision of every edit to the locked files. [Sitemap](sitemap.yaml) · [OpenAPI](openapi.yaml) · [MCP catalog](mcp.yaml)

## Mockup and implementation acceptance

The workspace design studies use **Supplier onboarding** and remain drafts for the authenticated review. Version 3 is in force and calls for 15 business days. Version 4 proposes 10. Identity, dates, and outcomes in the workspace studies are fictional. The public objective readers are sample publication previews.

| Study | What to review |
| --- | --- |
| [Public front door](mockups/index.png) · [Mobile front door](mockups/mobile.png) · [Objective reader](mockups/record/individual-ownership/index.png) · [Sign-in](mockups/sign-in/index.png) | Find Platfolio and the public benefit objectives. Open an objective, browse governance documents, and choose the appropriate sign-in path. |
| [Work home](teamseed/mockups/work.png) · [Official strategy](teamseed/mockups/document.png) | Reach a ballot directly from a task. Find the active version, current target, and proposed change on the strategy. |
| [Proposal and ballot](teamseed/mockups/proposal.png) · [Mobile proposal](teamseed/mockups/proposal-mobile.png) · [Dark proposal](teamseed/mockups/proposal-dark.png) | Compare versions, read both positions, and review the ballot in place. Inspect reflow, focus, and contrast. |
| [Editable browser mockup](teamseed/mockups/screens.html) | Follow the public site through sign-in to work. Exercise the demonstration ballot and receipt locally. |

1. **Design and service review.** Walk through the fixtures using the [review scenarios](workflows.md#walkthroughs-for-review). Capture deliberate interactions, elapsed time, context loss, mistaken version or role, and abandoned or recovered tasks. Check keyboard-only navigation, narrow layouts, and both palettes.
2. **Interface contract review.** Lock the role-aware sitemap, component inventory, OpenAPI operation map, and MCP tool catalog against accepted workflows. Demonstrate parity for record IDs, scoped reads, draft writes, stale-state errors, and human handoffs. Record the intentional differences between channels.
3. **Isolated implementation acceptance.** After approval, exercise linked official documents through the assembled Astro site, Hono API, and a representative MCP client. Use a test realm and published fixture. Add signed-in member and agent scenarios for deliberation, binding decisions, and publication as those increments land. [Delivery order](teamseed/README.md#delivery-after-design-approval)
4. **Hosted acceptance.** Rehearse Platfolio sign-in, local sign-in, identity recovery, role revocation, and public visibility in the target environment. Measure the same walkthroughs with representative users. Use the accepted production rules for electorate, weighting, quorum, and publication. [Review decisions](workflows.md#decisions-from-the-workflow-review)
