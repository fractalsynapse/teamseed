# Teamseed UI architecture

Use this guide to choose reusable layouts and components before building a page. The layout and component names describe implementation responsibilities. Start with the [design index](design-index.md#page-catalog) for the page, operation bindings, and full desktop and mobile state sets. Use the [design guide](design.md), [palette](color-palette.png), and [service workflows](workflows.md) for visual and interaction requirements. [Approved architecture](architecture.md) · [Contract lock](contract-lock.json)

## Mockup coverage

Use the [page catalog](design-index.md#page-catalog) as the active screen inventory. It includes companion mobile layouts, workflow variants, provider screens, and external MCP studies. The two wordmarks are shared assets. The investor prospectus and its copy are content for the investor page. The page recipes identify entries without dedicated screens. [Shared assets](design-index.md#shared-design-assets) · [Mockup review rounds](mockups/README.md)

| Design-index group | Screens reviewed |
| --- | ---: |
| Public site and sign-in | 96 |
| Provider-hosted sign-in and recovery | 11 |
| Workspace and account | 89 |
| Knowledge and authoring | 78 |
| Governance pages | 173 |
| Progress pages | 16 |
| Administration pages | 106 |
| Connected and external surfaces | 8 |

Use the recipes for layout selection and the linked index entry for every illustrated state. Some images are earlier variants or proposed behaviors. The workflow describes the intended interaction, and the approved contracts define which routes, data, and operations may be implemented. Review mismatches using the [index’s contract gaps](design-index.md#contract-gaps-and-proposed-behavior) and the [contract approval policy](sitemap.yaml#L17).

## Reusable layouts

Bind common publishing and workspace screens to their TreeSeed Web exports. TeamSeed's route plugins contribute the cooperative layouts and panels that those pages require. Request adapters use approved operations and project the resulting records into the shared page interfaces. TeamSeed owns the 25 pages specific to founding, admission, governance, and cooperative progress. [Route ownership](page-ownership-audit.md)

In `packages/ui`, share cooperative record structures through components and visuals through CSS classes and design tokens. `RecordPanel` supplies the section, accessible label, and optional heading for proposal review, ballot, and decision records. The governance record stylesheet supplies the shared spacing and compact panel behavior. Keep a component’s interaction styles in its package stylesheet and use semantic HTML for the content inside it.

### Shells

| Shell | Owns | Compact behavior and exceptions |
| --- | --- | --- |
| **Public site** | Fractal Synapse masthead, public navigation, sign-in entry, content container, and footer. Applies to editorial pages, published shelves and books, inquiries, and the public fallback. | Keep the same destinations and reading order. Use the compact public menu and stack editorial columns without shrinking body text. The public fallback stays inside the brand shell. [Home](mockups/index.png) · [Public fallback](mockups/404/mobile.png) |
| **Sign-in entry** | Minimal Fractal Synapse masthead, a return link, and one centered panel for provider choice, recovery direction, or continuation feedback. | Give the panel the available width. Keep provider choice, recovery, and the public-site return in the same order. [Sign-in](mockups/sign-in/index.png) · [Recovery](design-index.md#account-recovery) |
| **Founding setup** | The setup entry and saved-step editor share the Setup label, step navigation, form panels, and recovery messages. The completed receipt uses the cooperative name and puts its exact governing records, objectives, and chamber disclosures in separate panels. | Wrap setup progress and stack paired fields as space narrows. Keep the current step and continuation action visible. Stack the completed receipt panels and open each chamber independently. [Founding setup](design-index.md#founding-setup) |
| **Proposed founding editors** | Reuse one MDXEditor wrapper for the purpose, objectives, and bylaw sections. Pair it with the readable governance comparison in a shared Edit and Changes layout. Reuse the shared version reader for the saved book and the chamber citation picker. | Put searchable Contents beside the editor or in a compact picker. Preserve editor state while opening objective title bars and using the single full-screen toggle. Reuse the existing voting rule controls for the structured policy step. [Editor behavior](founding-setup-redesign-review.md#section-editor) |
| **Workspace** | Teamseed header with organization, Search, Notices, Account, and authorized **Export**. Side navigation groups Home, Knowledge, Governance, Progress, and Administration for operators. The content region accepts a page header and optional area navigation. | Replace the rail with a labeled menu. Keep Export visible when authorized and the same destinations reachable. Stack the main region and supporting panels in the order needed to complete the task. [Work Home](mockups/work/index.png) · [Mobile Work Home](mockups/work/mobile.png) |
| **Provider theme** | Keycloak’s native authentication frame, form fields, credentials, validation, and required actions. Share the Teamseed visual tokens and brand treatment through its theme. Platfolio remains its own provider. | Retain provider form behavior and controls. These images are provider acceptance references. [Provider screens](design-index.md#provider-hosted-sign-in-and-recovery) |
| **External client reference** | MCP response and handoff examples. Reuse the concepts of outcome, exact target, and next authorized link in Teamseed’s own surfaces. | The host client controls its rendering. The `/mcp` path serves the protocol. [MCP walkthroughs](design-index.md#mcp-client) |

### Page layouts

These layouts compose inside a shell. A route assembles sections for its workflow using these layouts and the component patterns below.

| Layout | Regions and reuse |
| --- | --- |
| **Editorial** | Intro or hero followed by a sequence of narrative sections, optional card grid, text links, figures, and a call to action. Use stacked or alternating sections for Home, Purpose, and Cooperative. Keep the founding timeline in the editorial flow. The investor page uses an article with an inquiry panel alongside it on wide screens and a jump link to the form on mobile. [Cooperative](mockups/cooperative/index.png) · [Investor page](design-index.md#investor-inquiries) |
| **Overview** | Page header, priority task or state, and short sections of linked record rows or destination cards. Use on Home, Governance, Progress, and Administration. Put the next eligible task first. Show the recorded result or recovery in the same region after the state changes. [Governance](design-index.md#governance) · [Administration](design-index.md#administration) |
| **Collection** | Header, scope and filters, grouped cards or rows, then pagination. Use the same list state for a filtered view, later page, and no-results recovery. Use cards for browsing books. Use rows or meaningful table columns for queues, audit, and operational records. [Large Knowledge library](mockups/work/knowledge/large-library.png) · [Governance lists](design-index.md#governance-pages) |
| **Record detail** | Title, scope, status and relevant dates, optional local navigation, and sections with facts, evidence, related records, or a context panel. Use for account, membership, ballots, decisions, and measures. A context panel such as a vote or record summary can stack after the material needed to understand it. [Measure](design-index.md#measure) · [Membership record](design-index.md#admin-member) |
| **Reader** | A contents rail when the record has sections, a readable main column, and optional right-hand citation or relationship panels. Use the same book body for public, workspace, exact edition, proposal **Full document**, and publication preview. A local disclosure offers contents on compact screens. Render each surface from its authorized projection. [Published book](design-index.md#public-edition) · [Exact workspace edition](design-index.md#document-version) · [Publication preview](design-index.md#publication-preview) |
| **Edit and review** | Form or editor with nearby subject, selection or impact summary. Reuse the arrangement for drafts, proposal review, ballot setup, provider connection changes, grants, and withdrawals. On compact screens put the facts needed to decide before the relevant confirmation. Keep the exact target visible as the form changes state. [Propose revision](design-index.md#document-revision) · [Prepare ballot](design-index.md#proposal-review) |
| **Result** | A focused outcome or fallback panel with the subject, status, next permitted action, and receipt or source link where authorized. Use inside an existing layout after a confirmed operation, or as the main content for a private receipt or unavailable page. [Vote receipt](design-index.md#vote-receipt) · [Inquiry states](design-index.md#get-involved) |

An **overlay** is a presentation of existing content. Use the same modal frame for the long argument reader with a full-screen presentation and compact viewport treatment. Keep consequential confirmations close to the record as shown in the form or detail mockups. [Argument reader](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-reader.png) · [Full-screen argument](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-fullscreen.png) · [Representation review](mockups/work/admin/memberships/mem_northline_supplier/review-representation-impact.png)

## Component patterns

### Shared primitives and page components

| Pattern | What to reuse | Reference |
| --- | --- | --- |
| **Design tokens and surfaces** | Use semantic tokens for canvas, surface, text, actions, focus, spacing, border, and status. Apply the design guide’s typography and theme states across the public site, workspace, and provider theme. Share stack, grid, panel, and reading-width styles. Use plain sections and dividers where a panel adds no grouping. | [Visual language](design.md#visual-language) · [Palette](color-palette.png) |
| **Page header and section navigation** | Reuse the parent or return link, one page heading, contextual subtitle or edition metadata, status, and next action. Use real links for distinct destinations and section anchors for locations within a book. Use the selected state and accessible name consistently across area navigation. | [Navigation and anatomy](design.md#navigation-and-page-anatomy) · [Current document](design-index.md#document) |
| **Actions and status** | Use links for navigation and buttons for actions. Reuse primary, secondary, text, and destructive treatments. Keep concise textual labels for status. Record stage, effective version, outcome, publication, and Sandbox each have their own meaning. Use the same labeled status treatment in rows, headers, and detail panels. | [State language](design.md#component-patterns-and-state-language) · [Decision](design-index.md#decision) |
| **Named record picker** | Use the shared searchable picker for strategy, document, and participant choices. Resolve an existing filter by exact ID. Search or page the permitted options independently of collection results. On a change, restart the result list at its first page or set the submitted stable ID in the form. | [Measures](design-index.md#measures) · [Document and participant pickers](design-index.md#document-and-participant-pickers) |
| **Editorial block, project card, and figure** | Reuse the intro, story section, objective teaser, project card, timeline list, and figure container. Keep project accents local to each card and the live-site button prominent with GitHub as a text link. Each stakeholder, membership, or governance sequence figure has readable step labels and a meaningful compact reading order. Keep the cooperative milestones unboxed. | [What we do](design-index.md#what-we-do) · [Cooperative](design-index.md#cooperative) |
| **Card, record row, and facts** | Put the record link, relevant type or scope, state and date together. Use optional metadata and action slots. A book card carries the authorized parent link inside the card. Present related records as link lists, label-value facts as a definition list, and comparative columns as a semantic table. Compact rows keep the relevant field labels and record links. | [Library and reader](design.md#governance-library-and-book-reader) · [Memberships](design-index.md#admin-memberships) · [Table guidance](https://www.w3.org/WAI/ARIA/apg/patterns/table/) |
| **Search, filters, and pagination** | Reuse labeled inputs, dependent options, clear-filter behavior, result groups and a no-results panel. Bind filters to shareable page state and keep edition and scope explicit. Changing filters restarts paging. Preserve the result position and filters when returning from a record. Use contracted cursors for Previous and Next and retain the displayed page context. | [Search](design-index.md#search) · [Strategies by goal](mockups/work/knowledge/strategies-by-goal.png) · [Paged proposals](design-index.md#proposals) |
| **Field, field group, and form actions** | Share labeled inputs, choice groups, text areas, select controls, descriptions, inline errors, and the submit/cancel region. Feature forms supply their own fields, defaults and validation mapping. Represent selected, disabled, submitting, field-invalid, and recovery states in the same form. Preserve valid entries and focus the error summary or first invalid field as appropriate. | [Public inquiries](mockups/README.md#general-contact) · [Authoring](design-index.md#document-new) |
| **Status panel and receipt** | Use a single panel pattern for information, attention, success, error, empty results, and retry. Provide a specific next allowed action. Distinguish a confirmed receipt from a submission whose result is unknown. Recover the original result before repeating a write and retain safe input. Use the generic fallback when the reader cannot know the target exists. | [Service recovery rules](workflows.md#shared-rules-for-every-journey) · [Public fallback](design-index.md#public-fallback) · [MCP receipt examples](design-index.md#mcp-client) |
| **Modal frame and disclosure** | Use a labeled frame with close, keyboard focus management, inert background, Escape, and return focus. Full-screen changes the frame, preserving the reader and its state. Use disclosure for contents, detailed rule sections, and audit expansion. Keep the underlying list’s position and filters after closing an overlay. | [Argument reader](design-index.md#proposal) · [Audit](design-index.md#admin-audit) · [Modal dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) |

### Reusable workflow compositions

| Composition | Shared behavior and boundaries | Reference |
| --- | --- | --- |
| **Book, edition history, and citation** | Render the complete authorized book and contents. Share edition heading, exact link and copy feedback, in-force or historical banner, related-record panel, version history rows, and previous-edition comparison entry. An objective lists goals, a goal shows its criterion and supporting strategies, and a strategy shows its goal and measures. The publication preview supplies the same public projection for the reader. | [Reader and history](mockups/README.md#round-7--document-history-and-comparison) · [Published goal](mockups/record/pilot-self-hosted-deployments/index.png) |
| **Edition comparison and draft editor** | Reuse one comparison for historical editions, proposal Overview, author review, earlier or resubmitted candidates, and stale-base recovery. Show affected sections and labels for Changed, Added, Removed, and Moved. Put paired wording side by side on wide layouts and in named sequence at compact widths. **Full document** renders the complete proposed edition with contents. Reuse the editor’s section selection, change outline, related records and rationale. Preserve draft text when checking the changes or recovering from a stale base. Reuse the edition-owned input for a linked strategy target. | [Multiple-section comparison](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/comparison.png) · [Revision editor](design-index.md#document-revision) · [Candidate revision](mockups/README.md#proposal-revision) |
| **Deliberation and named passages** | Put the comparison above the top argument from each side in Overview. The separate Arguments view reuses filters, equal stance lists, and passive vote counts, with both sides visible by default and positions alternating on mobile. One argument composer handles both positions. One modal or full-screen reader holds the long text, sources, argument revision, then any supported upvote and thread controls. Preserve selection references and quoted text for passage-based arguments and comments. Keep a keyboard or touch selection alternative. | [Deliberation and argument states](design-index.md#proposal) · [Argument and comment mechanics](design.md#component-patterns-and-state-language) |
| **Review and confirmation** | Reuse a subject summary, impact or evidence panel, optional reason, confirm and cancel actions, and result panel. Feature code supplies the record, consequence, any required fields, and approved operation. Supports requested changes, candidate replacement, linked-account removal, revoking access or representation, ballot cancellation, and publication withdrawal. The outcome links to the exact saved result or permitted audit evidence. | [Proposal review](design-index.md#proposal-review) · [Representation](design-index.md#admin-member) · [Withdraw a public edition](mockups/README.md#withdraw-a-public-edition) |
| **Ballot, policy, and tally** | Reuse the pinned candidate and policy summary across preparation, member ballot, management, finalization, and decision. Use one capacity picker and one neutral choice group. A single eligible capacity can be shown directly. Keep chamber share and the person’s vote weight separately labeled. Pending, closed, ineligible, cancelled, and submitted views share the ballot layout with server-provided actions. Render only permitted tally evidence and label sandbox results. The private vote receipt shows the allowed candidate, capacity, timestamp, and receipt reference. | [Ballot capacities](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/choose-chamber.png) · [Ballot lifecycle](mockups/README.md#ballot-management) · [Decision](design-index.md#decision) |
| **Export snapshot and download** | Reuse scope selection, snapshot metadata, included-edition manifest, optional Markdown preview, and download action. Reopen and retry against the same authorized snapshot. Distinguish a newer available snapshot from changed access. Workspace uses the authorized editions in force, and the planned public variant uses its public publication scope. The external client shows the same workspace receipt and exact resource link. | [Knowledge export](design-index.md#knowledge-export) · [Export states](mockups/README.md#export-approved-knowledge) |
| **Identity, membership, and agent grant** | Share current state, person or organization identity, capacity and scope summaries, source and effective-date facts, and a last-verified state. Use the same recovery panels for external sign-in failure and delayed source data. Use review-and-confirm for a specific grant or representation change. Agent handoffs carry the sponsor, agent, exact candidate, time, and review link into the existing review layout. | [Membership and identity](mockups/README.md#round-18--membership-and-identity) · [Agent handoff](mockups/README.md#round-17--agent-handoff) |
| **Evidence, measures, and audit** | Reuse linkable source and actor rows, labeled metrics, timeline entries, and expandable details. Report cards include subject, period, edition, and source. Pair a time series with tabular observations and make the historical target, unit, and strategy edition visible per row. Distinguish observed from recorded time and a pending target from a reported value. | [Historical observation](mockups/work/progress/measures/measure_supplier_review_duration/late-observation.png) · [Progress studies](mockups/README.md#round-14--progress-and-reporting) · [Audit](design-index.md#admin-audit) |

## Page recipes

Each row links to the full image list and contract status for the indexed entry. Counts include compact and state variants. The specializations name the content or behavior that a route supplies to the layouts and patterns above.

### Public site and sign-in

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Home](design-index.md#home) | 2 | Public site · Editorial | Intro and participation CTA, featured project, benefit objective links, stakeholder figure, governance loop. |
| [What we do](design-index.md#what-we-do) | 2 | Public site · Editorial | Project cards with configurable accent and link treatment, followed by the shared text section. |
| [Purpose](design-index.md#purpose) | 2 | Public site · Editorial | Purpose statement and objective link list with a reader entry for each public objective. |
| [Cooperative](design-index.md#cooperative) | 2 | Public site · Editorial | Stakeholder figure, story and open timeline, light-green member decision section, membership and documents links. |
| [Membership](design-index.md#membership) | 2 | Public site · Editorial | Chamber cards and participation sequence. Route each class to its relevant participation path. |
| [Governance documents](design-index.md#public-record) | 10 | Public site · Collection | Four shelves, dependent objective and goal filters, parent links in cards, public export selector and snapshot states. |
| [Current public reader](design-index.md#public-edition) | 22 | Public site · Reader | Purpose, objectives, bylaws, goals, strategies, and decisions share book contents and authorized related books. |
| [Exact public reader](design-index.md#public-version) | 10 | Public site · Reader or Result | Exact edition path, current-edition link where available, earlier published editions, and withdrawn-link fallback. |
| [Get involved](design-index.md#get-involved) | 20 | Public site · Editorial and Edit and review | Software first, participation cards, preset inquiry topics, inline validation, sending, receipt, rate limit and retry. |
| [Sign in](design-index.md#sign-in) | 5 | Sign-in entry · Edit and review or Result | Provider choices, expired continuation and unavailable Platfolio recovery. |
| [Founding setup](design-index.md#founding-setup) | 70 | Founding setup · Step editor, exact reader, or receipt | Verify and claim with the focused shell. Use objective title bars and the shared Markdown editor, the sectioned Book editor, exact chamber citations, and structured voting rules. Place the saved governing records on separate receipt cards and keep the chambers and the articles inside them in independent disclosures. |
| [Identity return](design-index.md#identity-return) | 0 | Native handoff | Use provider and sign-in states to verify continuation and return. |
| [Account recovery](design-index.md#account-recovery) | 3 | Sign-in entry · Result | Recovery choice and linked-account recovery with an authorized next step. |
| [Investor inquiries](design-index.md#investor-inquiries) | 14 | Public site · Editorial and Edit and review | Investor article, independent downloadable prospectus, contextual contact form and shared submission outcomes. |
| [Download mini prospectus](design-index.md#investor-prospectus) | 0 | Public document download | The investor page presents the button and the download returns the approved PDF. |
| [Public fallback](design-index.md#public-fallback) | 2 | Public site · Result | Generic unavailable view, home link and browse link, shared with withdrawn exact links. |

### Provider-hosted screens

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Teamseed login](design-index.md#provider-teamseed-login) | 2 | Provider theme · Edit and review | Native sign-in fields, visibility toggle and recovery link. |
| [Invalid credentials](design-index.md#provider-invalid-credentials) | 1 | Provider theme · Edit and review | Login form with provider error presentation. |
| [Platfolio login](design-index.md#provider-platfolio-login) | 1 | Provider theme · Edit and review | Upstream branding and verified return. |
| [Reset credentials](design-index.md#provider-reset-credentials) | 2 | Provider theme · Edit and review or Result | Reset request and check-email confirmation. |
| [Required action](design-index.md#provider-required-action) | 6 | Provider theme · Edit and review | Shared password entry for initial and updated credentials, plus the bundled verification prompt and sent state at both widths. |
| [Expired token](design-index.md#provider-expired-token) | 1 | Provider theme · Result | Expired-link state and recovery action. |
| [First broker login](design-index.md#provider-first-broker-login) | 2 | Provider theme · Edit and review | Account-link proof and profile review within the provider. |

### Workspace and account

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Work Home](design-index.md#workspace) | 8 | Workspace · Overview | Priority task, vote receipt, agent draft ready, pending membership, drafts and team rows. |
| [Team](design-index.md#team) | 2 | Workspace · Record detail | Scoped records and a direct link into Knowledge with scope retained. |
| [Search](design-index.md#search) | 10 | Workspace · Collection | Scope, record type and edition filters, grouped linked results and no-results recovery. |
| [Account](design-index.md#account) | 47 | Workspace · Record detail and Edit and review | Account navigation, membership summary, notice preferences, linked provider proof, conflicts, last sign-in protection, unlink review, and the focused credential forms and verification states. |
| [Notices](design-index.md#notices) | 5 | Workspace · Collection | Grouped record rows with unread state and exact links, including agent handoff and no unread items. |
| [Invitations](design-index.md#invitations) | 4 | Workspace · Collection pattern | Verified account’s invitations with state and expiry, links to the exact review, pagination, and an empty state. Use the admission layout when the account has limited workspace access. |
| [Review invitation](design-index.md#invitation) | 4 | Workspace · Record detail or Result | Verified invitation, exact subject and permitted acceptance, plus expired state. |
| [Account Membership](design-index.md#membership-request) | 22 | Workspace · Record detail | Chamber and capacity cards, membership level and effective dates, first/activity sync, pending, active and revoked admission states. |
| [Agent grants](design-index.md#agent-grants) | 15 | Workspace · Collection and Edit and review | Active and previous grants, scoped creation and review, handoff brief, revocation and outcome. |

### Knowledge and authoring

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Knowledge](design-index.md#knowledge) | 38 | Workspace · Collection and Edit and review | Shelf previews, full paged collections, team, draft and goal filters, snapshot scope, manifest, download and retry. |
| [New document](design-index.md#document-new) | 4 | Workspace · Edit and review | Shared edition fields, linked records and draft review details beside the document. |
| [Official document](design-index.md#document) | 10 | Workspace · Reader and Record detail | Document, Versions and applicable Progress or Updates sections. Goal Updates uses the same report rows as Strategy progress, with exact edition and evidence links. |
| [Exact document edition](design-index.md#document-version) | 18 | Workspace · Reader | Historical, in-force, candidate, and policy editions, including version comparison, exact links, and separate ordinary and bylaw amendment rules. |
| [Propose revision](design-index.md#document-revision) | 20 | Workspace · Edit and review | Shared section editor, comparison, linked target, and stale-base recovery. The reusable policy editor uses two panels with separate add and edit selectors, a live chamber summary, disclosures, and the shared sandbox. |

### Governance

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Governance](design-index.md#governance) | 4 | Workspace · Overview | Priority ballot or receipt, open proposals, recent decisions and the member’s chambers. |
| [Proposals](design-index.md#proposals) | 6 | Workspace · Collection | Stage and document filtering, active and past lists, and page navigation. |
| [Proposal](design-index.md#proposal) | 64 | Workspace · Record detail and Reader | Overview comparison and full document, separate Arguments view, stance filters, single-argument reader with revision and discussion states, passage composer, moderation and older candidate views. Riverbend reads the frozen chamber label in the same argument dialog. |
| [Proposal review](design-index.md#proposal-review) | 34 | Workspace · Edit and review | Comparison and full document, agent attribution and handoff, unavailable earlier candidate, request changes, resubmission, replacement, pinned ballot, scheduling and open-now review. |
| [Ballots](design-index.md#ballots) | 8 | Workspace · Collection | Open, scheduled and past groups, filter and page states, no matches and receipt entry. |
| [Ballot](design-index.md#ballot) | 39 | Workspace · Record detail and Edit and review | Pinned candidate, exact comparison, deadline and policy alongside the electorate or voting capacity. Reuse the vote form, cancellation review, and policy disclosure. Finalization and receipts preserve exact governance records. |
| [Vote receipt](design-index.md#vote-receipt) | 6 | Workspace · Result | Shared receipt fields with the pinned candidate, opening capacity, and exact ballot return. The reusable workspace uses a full-width panel and the shared Governance tabs. |
| [Decisions](design-index.md#decisions) | 6 | Workspace · Collection | Outcome rows, document filter and archive pagination. |
| [Decision](design-index.md#decision) | 10 | Workspace · Record detail | Shared Governance tabs, citation, and pinned evidence. Riverbend uses the two-panel layout with the chamber summary and expandable totals. Released states include rejected and no-quorum. |
| [Chambers](design-index.md#chambers) | 2 | Workspace · Collection | Class cards with the same title, scope, status and direct link slots. |
| [Chamber detail](design-index.md#chamber) | 8 | Workspace · Record detail | Same layout across four chambers for activity, recent decisions, and the reader’s permitted capacity. |

### Progress

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Progress](design-index.md#progress) | 2 | Workspace · Overview | Update and evidence rows, measures that need review, and links to records. |
| [Measures](design-index.md#measures) | 4 | Workspace · Collection | Strategy filter, comparative facts, current target, observation and source link. |
| [Measure](design-index.md#measure) | 8 | Workspace · Record detail | Current-target facts, time series and observation rows, exact evidence, pending target and late report states. |
| [Strategy progress](design-index.md#strategy-progress) | 2 | Workspace · Record detail | Governing commitments, measure list, and versioned strategy evidence. |

**Proposed project integration.** Extend the shared Progress tabs to include Projects on Overview, Measures, and the directory. Use the collection pager and existing search, status, and empty-state patterns for the registry and the strategy link picker. Project detail uses the existing wide reading column and facts panel, which stack in compact view. New project and Edit project share one profile form and one MDXEditor island. Render the saved overview with the existing Markdown styling on the reader. Reuse inline feedback for create, link, validation, stale revision, archive and restore. [Project state matrix](project-integration-review.md#all-image-states) · [Implementation plan](project-integration-plan.md)

### Administration

| Page | Screens | Shell and layout | Reuse on this page |
| --- | ---: | --- | --- |
| [Administration](design-index.md#administration) | 4 | Workspace · Overview | Authorized destination grid in the neutral and compatibility profiles, with the latter showing the oldest pending investor admission. |
| [Organization settings](design-index.md#admin-organization) | 10 | Workspace · Edit and review | Shared profile form, saved reader address, inline notice, and retry or conflict recovery. The form uses the settings operation and shared browser mutation handling. |
| [Memberships](design-index.md#admin-memberships) | 14 | Workspace · Collection and Edit and review | Membership holder rows, since/status fields, filtered list, and investor invitation create, list and revoke. |
| [Membership record](design-index.md#admin-member) | 28 | Workspace · Record detail and Edit and review | Individual and organization facts, activity, affiliation and representation, impact on open ballots, admission review and recorded outcomes. |
| [Authority](design-index.md#admin-authority) | 6 | Workspace · Collection and Edit and review | Scope-filtered human grants with add or revoke review. |
| [Identity connections](design-index.md#admin-identity) | 12 | Workspace · Record detail and Edit and review | Provider configuration facts, edit, sign-in verification, disabled and failed states, and case listing. |
| [Identity recovery review](design-index.md#admin-identity-recovery) | 2 | Workspace · Record detail and Edit and review | Require both accounts' proof before showing an authorized disposition and preserve the affected record references. |
| [Voting policy](design-index.md#admin-policies) | 4 | Workspace · Record detail and Edit and review | One governing policy with version link and a sample electorate test labeled Sandbox. |
| [Publications](design-index.md#admin-publications) | 14 | Workspace · Collection and Edit and review | Exact source selection, publication queue, edition management, withdrawal impact, reason and outcome. |
| [Publication preview](design-index.md#publication-preview) | 16 | Workspace · Reader and Edit and review | Real visitor projection beneath exact source and audience facts, readiness, waiting, expired, changed, renewed and published states. |
| [Audit](design-index.md#admin-audit) | 10 | Workspace · Collection and Record detail | Shared Audit layout with resolved workspace names and exact record links. Focused moderation events show the frozen chamber name when the reader has moderation authority. |

### Connected and external surfaces

| Entry | Screens | Reuse boundary |
| --- | ---: | --- |
| [MCP client walkthroughs](design-index.md#mcp-client) | 8 | Reference result, exact handoff link, scope denial, uncertain completion and export receipt in the external client. |
| [Employee recruiting and provisioning](design-index.md#employee-recruiting) | 0 | External workflow. Use provider sign-in and the workspace membership projection to design and test the Teamseed handoff. |

## Implementation and acceptance

Keep TeamSeed route entries and page composition beside their owning features under `packages/<feature>/src/site/`. Declare each page’s catalog ID in its feature’s route plugin and register the plugin in the [cooperative profile](../profiles/cooperative/cordis.yml). The TreeSeed Astro host injects the selected pages. Keep reusable TeamSeed layouts, React components, and tokens in `packages/ui`. Use Astro to render readable page structure and the approved architecture’s page context to seed the interactive React root. Give an island ownership of a cohesive interaction such as filtering with pagination, editing with comparison, or opening an argument with its thread. Keep protocol-specific transport and record authorization out of presentation code. Use the typed API client and approved operation bindings. [Astro and React architecture](architecture.md#astro-and-react) · [Astro islands](https://docs.astro.build/en/concepts/islands/)

Start the linked-documents slice with the workspace shell, page header, collection, book reader, version history, comparison, and draft fields. Reuse them on the goal, strategy, and exact edition pages. Land the component states with the first page that needs them, then extend the same component when an additional workflow provides a concrete variant. Give each component a clear slot or typed prop for the difference. Keep scope, status, and record-policy decisions in the owning feature. [First implementation increments](architecture.md#first-implementation-increments)

When reviewing a page, cover the indexed default and relevant state variants at wide and compact widths. Verify reading order, keyboard navigation, focus return, control labels, contrast, direct links, and behavior after returning from a record or recovering a request. For writes, use the approved operation’s actual result and exercise denied, stale, or interrupted paths as the workflow requires. Track mockup gaps and proposed states in the design index and review those contract decisions before adding their behavior. [Design acceptance](design.md#mockup-and-implementation-acceptance) · [Acceptance walkthroughs](design-index.md#acceptance-walkthroughs)

Astro route files compose layouts and reusable components. Keep shared CSS with the UI components. Put page-specific composition styles in UI package stylesheets and scope them to the page through the layout’s `mainClass`. The source check catches embedded styles in the Astro app gateway.
