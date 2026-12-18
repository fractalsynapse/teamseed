# Teamseed design index

Design reference for architecture, implementation, and acceptance testing. The [contract lock](contract-lock.json) identifies the approved contract revision. The coverage below follows the contract files in this checkout, including any candidate changes under review.

[Product design](design.md) · [Service design](workflows.md) · [Sitemap](sitemap.yaml) · [OpenAPI](openapi.yaml) · [MCP catalog](mcp.yaml) · [Mockup guide](mockups/README.md)

[Workflow map](#workflow-map) · [Page catalog](#page-catalog) · [Proposed founding setup](#proposed-phase-3-founding-setup) · [Contract gaps](#contract-gaps-and-proposed-behavior) · [Export and observation bindings](#export-and-observation-bindings) · [Acceptance walkthroughs](#acceptance-walkthroughs) · [Shared assets](#shared-design-assets)

The workflow map links to page entries. Each contracted page entry identifies its sitemap route, HTTP operations, MCP bindings, and tracked mockups. HTTP addresses include the `/api/v1` prefix. An arrow in the MCP column points to the tool or resource’s declared `uiRoute` when that differs from the current page. **Browser only** comes from the MCP catalog. A dash indicates an absent binding or image for that column. Concrete IDs and slugs in mockup paths are fixtures. Proposed, native, and external surfaces have their own labels.

The locked contracts define 56 routes, 185 HTTP operations, 33 MCP tools, and [eight MCP resource templates](#mcp-resource-templates). This index links the cooperative profile's full-page captures, including shared components rendered with TeamSeed routes and fixtures. The publication profile has an independent catalog. [Mockup ownership](mockups/README.md#which-application-owns-the-artwork) · [TreeSeed standalone artwork](https://github.com/fractalsynapse/treeseed/blob/main/docs/mockups/README.md) · [Shared design assets](#shared-design-assets)

[HTTP authorization and compatibility](openapi.yaml#L25) · [MCP authority and human handoffs](mcp.yaml#L38) · [Route continuations](sitemap.yaml#L50)

## Repository split review

The Knowledge, document revision, publication preview, and Riverbend policy-editor references refreshed on December 15, 2026 use verified captures from pre-split revision `889526b`. [Cutover rehearsal](tree-seed-split.md#cutover-rehearsal)

The [Phase 1 image review](split-review.md#phase-1-image-review) maps the approved organization profile, reader settings, and sign-in references to their visual gate page, fixture, viewport, and required interaction. The [exact contract revision](split-review.md#phase-1-candidate-revision) governs the split acceptance work.

The [Phase 2 workflow and operation map](split-phase-2-review.md#workflow-page-and-contract-map) covers approved custom chambers, invitations, admission, and pinned voting evidence. Its [visual references](split-phase-2-review.md#visual-references) identify each affected route, role, fixture, viewport, and interaction. [Locked Phase 2 revision](split-phase-2-review.md#candidate-revision)

The [proposed Phase 4 website handoffs](split-review.md#phase-4-website-handoffs) map Sign in, Recover sign-in, and Account Membership to their corporate destinations, shared public profile operation, and approved visual references.

The [Phase 6 review](split-phase-6-review.md#route-by-route-release-acceptance) identifies the released corporate routes owned by the [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#public-site-and-sign-in). Their original artwork remains here as migration evidence. Use the website catalog for live corporate page acceptance.

[Branding and sign-in acceptance states](branding-split-review.md#visual-review-and-design-index) cover the uploads, default artwork, cooperative header, provider settings, and both the configured and single-provider sign-in screens.

### Branding and sign-in verification

The [branding review](branding-split-review.md#visual-review-and-design-index) holds the approved images. Both profiles passed the strict single-stack gate with zero changed pixels in all 18 captures. [Strict audit evidence](branding-visual-parity-review.md#strict-verification) · [Local audit](local-development.md#run-a-single-stack-audit)

| Page and state | Role and fixture | Viewport and interaction | Verification |
| --- | --- | --- | --- |
| [Sign in](#sign-in), two configured providers | Signed-out Fractal Synapse visitor with an external public reader | 1440 × 900 and 390 × 844. Open `/sign-in` and inspect the wordmark, public site link, two choices, and recovery entry. | Both sizes match exactly in the audit and retained demo. Both providers reach an authorized continuation. |
| [Organization settings](#admin-organization), Sign-in options | Fractal Synapse operator with identity administration and knowledge export | 1440 × 900 and 390 × 844. Open Sign-in options, edit the heading, and reload the visitor page in a second browser context. | Both images match exactly. The saved heading appears in the visitor session. |
| [Organization settings](#admin-organization), edit the external connection | Fractal Synapse identity administrator with separate HTTP and provisioned HTTPS fixtures | 1440 × 900 and 390 × 844. Open Edit connection, inspect the stored state and provisioned fields, and save the HTTPS configuration. | All four images match exactly. The local summary and provisioned HTTPS save pass. |
| [Bundled Keycloak](#provider-teamseed-login), local credentials | Signed-out Fractal Synapse visitor | 1440 × 900 and 390 × 844. Choose the local account, show and hide the password, then sign in through Keycloak. | Both images match exactly. Password visibility and the authorized continuation pass. |
| [Branding](#admin-organization) and [workspace](#workspace) | Riverbend operator with organization administration and export authority | 1440 × 900 and 390 × 844. Open empty slots, save a logo and wordmark, preview a replacement, open Home, and remove both assets. | All six images match exactly. Upload, preview, removal, and favicon fallback pass. |
| [Sign in](#sign-in), one local provider | Signed-out Riverbend visitor with the built-in public library | 1440 × 900 and 390 × 844. Open Sign in and verify the library link, local account choice, and recovery entry. | Both approved images match exactly. The local account resumes the requested settings page. |

### Bylaw amendment voting

The [amendment workflow](workflows.md#run-a-bylaw-amendment-ballot) extends the founding, policy, and ballot workflows. The maintainer approved the amendment mockups and the six revised references on Propose revision.

| Page | Role and interaction | HTTP and MCP |
| --- | --- | --- |
| [Founding setup](#founding-setup) | Verified founding owner configures the amendment branch and samples caretaker before recording setup. | `saveInstallationSetup`, `evaluateFoundingVotingConfiguration`, and the scoped `teamseed_submit_founding_draft_suggestion` tool. |
| [Propose revision](#document-revision) and [exact edition](#document-version) | Authorized policy drafter edits the branch. An authorized reader inspects the saved rules and their comparison. | `createDocumentVersion`, `getDocumentVersion`, `evaluateVotingPolicy`, and existing edition tools and resources. |
| [Voting policy](#admin-policies) | Workspace administrator inspects activation and records business commencement with evidence. | Browser-only `getBylawAmendmentCaretaker` and `recordBylawAmendmentCommencement`. |
| [Proposal review](#proposal-review) and [Ballot](#ballot) | Operator reviews projected consent. A member opens their frozen ballot. A finalizer supplies evidence after a passing binding vote. | Browser-only `previewBallot`, `getBallot`, `openBallot`, `castVote`, and `finalizeBallot`. |
| [Decision detail](#decision) | Members read authorized consent facts. Finalizers verify the separate approval reference. | `getDecision`, `teamseed_get_decision`, and the exact decision resource apply the appropriate visibility. |

#### Approved amendment mockups

The four-chamber founding fixture sets the policy’s exact baseline. Desktop and mobile images cover the transitions from unsaved rules through the recorded decision. The [founding amendment audit](local-development.md#run-a-single-stack-audit) exercises these interactions. Its amendment states contain fixture record IDs and times. The 22 established [revision-page checks](#document-revision) use the retained and Riverbend fixtures.

| Page | State | Role and interaction | Desktop | Mobile |
| --- | --- | --- | --- | --- |
| [Founding setup](#founding-setup) | Amendment rules | Verified founding owner selects the four chambers, checks the strict majority and enables caretaker. | [Desktop](split-mockups/bylaw-amendments/setup-amendment-rule-desktop.png) | [Mobile](split-mockups/bylaw-amendments/setup-amendment-rule-mobile.png) |
| [Founding setup](#founding-setup) | Caretaker sample vote | Founding owner runs the amendment sample with no eligible members and sees that quorum was missed. | [Desktop](split-mockups/bylaw-amendments/setup-amendment-sandbox-desktop.png) | [Mobile](split-mockups/bylaw-amendments/setup-amendment-sandbox-mobile.png) |
| [Propose revision](#document-revision) | Edit the saved amendment rule | Policy operator opens Voting settings on the governing policy revision. | [Desktop](split-mockups/bylaw-amendments/policy-amendment-editor-desktop.png) | [Mobile](split-mockups/bylaw-amendments/policy-amendment-editor-mobile.png) |
| [Voting policy](#admin-policies) | Record business commencement | Workspace administrator reviews the activation dates and opens the commencement record form. | [Desktop](split-mockups/bylaw-amendments/caretaker-commencement-desktop.png) | [Mobile](split-mockups/bylaw-amendments/caretaker-commencement-mobile.png) |
| [Proposal review](#proposal-review) | Projected chamber consent | Ballot operator prepares a bylaw amendment with the investor chamber activated. | [Desktop](split-mockups/bylaw-amendments/projected-chamber-consent-desktop.png) | [Mobile](split-mockups/bylaw-amendments/projected-chamber-consent-mobile.png) |
| [Ballot](#ballot) | Frozen chamber consent | Eligible investor reads the opening snapshot and their voting capacity. | [Desktop](split-mockups/bylaw-amendments/frozen-chamber-consent-desktop.png) | [Mobile](split-mockups/bylaw-amendments/frozen-chamber-consent-mobile.png) |
| [Ballot](#ballot) | Separate approval evidence | Authorized finalizer enters the evidence reference on a passing binding amendment. | [Desktop](split-mockups/bylaw-amendments/finalize-bylaw-amendment-desktop.png) | [Mobile](split-mockups/bylaw-amendments/finalize-bylaw-amendment-mobile.png) |
| [Decision detail](#decision) | Recorded decision | Authorized finalizer opens the adopted edition and the recorded separate approval evidence. | [Desktop](split-mockups/bylaw-amendments/bylaw-amendment-decision-desktop.png) | [Mobile](split-mockups/bylaw-amendments/bylaw-amendment-decision-mobile.png) |

## Workflow map

The service guide supplies [shared journey rules](workflows.md#shared-rules-for-every-journey), [interaction targets](workflows.md#interaction-targets), and the [decisions still under review](workflows.md#decisions-from-the-workflow-review). The sitemap review lists highlight contract checkpoints. Each table below also includes supporting pages used by the service workflow.

### Discovery and access

[Service design section](workflows.md#1-discover-teamseed-and-get-access) · [Sitemap review group](sitemap.yaml#L704)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Establish the cooperative and invite members](workflows.md#establish-the-cooperative-and-invite-members) | [Founding setup](#founding-setup) · [Provider verification](#provider-required-action) · [Identity return](#identity-return) · [Exact document edition](#document-version) · [Admin Memberships](#admin-memberships) · [Prepare ballot](#proposal-review) | One verified account can claim and resume setup. The receipt opens the two ratified v1 editions, and the first regular ballot pins the in-force policy. |
| [Understand Fractal Synapse and choose a path](workflows.md#understand-fractal-synapse-and-choose-a-path) | [Public Home](#home) · [What we do](#what-we-do) · [Purpose](#purpose) · [Cooperative](#cooperative) · [Public Membership](#membership) · [Governance documents](#public-record) · [Current public reader](#public-edition) · [Exact public reader](#public-version) · [Get involved](#get-involved) | A visitor can move from the company, a project, or a public benefit objective to the relevant participation path. |
| [Browse and share governance documents](workflows.md#browse-and-share-governance-documents) | [Governance documents](#public-record) · [Current public reader](#public-edition) · [Exact public reader](#public-version) · [Unavailable page](#public-fallback) | The library opens the current publication. A citation opens the exact public edition or the generic fallback. |
| [Contact Fractal Synapse](workflows.md#contact-fractal-synapse) | [Get involved](#get-involved) · [Recover sign-in](#account-recovery) | Supplier and recovery entries preselect the topic. Validation preserves entered text and receipt follows accepted intake. [Public inquiry scope](#public-inquiries-and-investor-entry). |
| [Reuse a signed-in session or continue with Platfolio](workflows.md#reuse-a-signed-in-session-or-continue-with-platfolio) | [Sign in](#sign-in) · [Platfolio login](#provider-platfolio-login) · [Teamseed login](#provider-teamseed-login) · [First broker login](#provider-first-broker-login) · [Identity return](#identity-return) · [Work Home](#workspace) · [Account](#account) · [Account Membership](#membership-request) · [Ballot detail](#ballot) · [Unavailable page](#public-fallback) | Resume the authorized target after federation. Verify control of an existing account and recheck access on return. |
| [Start an investor conversation](workflows.md#start-an-investor-conversation) | [Public Membership](#membership) · [Investor page](#investor-inquiries) · [Review invitation](#invitation) · [Account Membership](#membership-request) | The prospectus is directly downloadable. An inquiry needs only name and reply email. Invitation and admission are separate follow-up steps. [Public inquiry scope](#public-inquiries-and-investor-entry). |
| [Check a Platfolio membership](workflows.md#check-a-platfolio-membership) | [Public Membership](#membership) · [Sign in](#sign-in) · [Account](#account) · [Account Membership](#membership-request) · [Chamber detail](#chamber) · [Ballot detail](#ballot) · [Membership record](#admin-member) | First sync, delayed sync, and verified activity are distinct. The membership holder, representative, and ballot capacity are visible in scope. [Identity and membership scope](#identity-and-membership-projections). |
| [Recruit and provision employees](workflows.md#recruit-and-provision-employees) | [Employee system](#employee-recruiting) · [Sign in](#sign-in) · [Teamseed login](#provider-teamseed-login) · [Password setup](#provider-required-action) · [Identity return](#identity-return) · [Work Home](#workspace) · [Account](#account) · [Account Membership](#membership-request) · [Membership record](#admin-member) | The employee system provisions the account and membership. The portal displays the resulting workspace and chamber access. |
| [Check your account or chamber](workflows.md#check-your-account-or-chamber) | [Account](#account) · [Account Membership](#membership-request) · [Notices](#notices) · [Governance](#governance) · [Chambers](#chambers) · [Chamber detail](#chamber) · [Proposal](#proposal) · [Ballot detail](#ballot) · [Decision detail](#decision) | Each role shows its capacity and reaches the applicable chamber, source record, or exact ballot. |

### Knowledge and citations

[Service design section](workflows.md#2-find-read-and-cite-official-knowledge) · [Sitemap review group](sitemap.yaml#L705)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Resume governance or open a team](workflows.md#resume-governance-or-open-a-team) | [Work Home](#workspace) · [Team](#team) · [Search](#search) · [Knowledge](#knowledge) · [Account Membership](#membership-request) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) | Home resumes the exact obligation or draft. Team scope follows the person into Search and Knowledge. |
| [Browse Knowledge or search across the workspace](workflows.md#browse-knowledge-or-search-across-the-workspace) | [Knowledge](#knowledge) · [Search](#search) · [Team](#team) · [Official document](#document) · [Exact document edition](#document-version) · [Proposal](#proposal) · [Ballot detail](#ballot) · [Decision detail](#decision) · [Measure detail](#measure) | Check shelf pagination, edition and goal filtering, access-filtered results, and restoration of scope and query. |
| [Open the governing version](workflows.md#open-the-governing-version) | [Knowledge](#knowledge) · [Search](#search) · [Official document](#document) · [Exact document edition](#document-version) | A document route resolves the edition in force. A version route preserves the cited identity and offers the current edition when applicable. |
| [Follow related records and copy a citation](workflows.md#follow-related-records-and-copy-a-citation) | [Official document](#document) · [Exact document edition](#document-version) · [Measure detail](#measure) · [Decision detail](#decision) | Related records respect visibility. A copied citation carries an exact edition or record address. |
| [Compare editions and return to a task](workflows.md#compare-editions-and-return-to-a-task) | [Official document](#document) · [Exact document edition](#document-version) · [Proposal](#proposal) · [Proposal review](#proposal-review) · [Ballot detail](#ballot) | History opens the correct pair. The full reading view and diff preserve the candidate and return context. |

### Proposal and deliberation

[Service design section](workflows.md#3-propose-and-deliberate) · [Sitemap review group](sitemap.yaml#L706)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Draft a new document or revise one in force](workflows.md#draft-a-new-document-or-revise-one-in-force) | [Knowledge](#knowledge) · [New document](#document-new) · [Official document](#document) · [Propose revision](#document-revision) · [Exact document edition](#document-version) · [Measure detail](#measure) · [Proposal review](#proposal-review) | Save and resume a private draft. In the supplier fixture, the linked target and wording match the exact submitted candidate. |
| [Review a proposal and open deliberation](workflows.md#review-a-proposal-and-open-deliberation) | [Work Home](#workspace) · [Proposals](#proposals) · [Proposal review](#proposal-review) · [Exact document edition](#document-version) · [Propose revision](#document-revision) · [Proposal](#proposal) | Review the exact candidate, compare a resubmission to the previous candidate and effective base, or return a note bound to that candidate. |
| [Make a case for or against](workflows.md#make-a-case-for-or-against) | [Chamber detail](#chamber) · [Proposals](#proposals) · [Proposal](#proposal) · [Official document](#document) · [Exact document edition](#document-version) · [Ballot detail](#ballot) | Read both sides, keep evidence anchored to its source, and restore search and focus after closing the reader. [Discussion scope](#discussion-and-moderation). |
| [Revise a candidate or hand it back for review](workflows.md#revise-a-candidate-or-hand-it-back-for-review) | [Propose revision](#document-revision) · [Proposal review](#proposal-review) · [Proposal](#proposal) · [Exact document edition](#document-version) · [Ballot detail](#ballot) | Earlier discussion stays with its candidate. Recover saved text when the base changes and preserve the candidate pinned to a scheduled ballot. |
| [Moderate an argument during deliberation](workflows.md#moderate-an-argument-during-deliberation) | [Proposal](#proposal) · [Audit](#admin-audit) | Record actor, reason, and exact argument on restrict or restore. Reevaluate member-visible ranking. [Comment moderation scope](#discussion-and-moderation). |

### Ballots and decisions

[Service design section](workflows.md#4-vote-and-record-a-decision) · [Sitemap review group](sitemap.yaml#L707)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Find open governance work and recent decisions](workflows.md#find-open-governance-work-and-recent-decisions) | [Work Home](#workspace) · [Governance](#governance) · [Proposals](#proposals) · [Proposal](#proposal) · [Ballots](#ballots) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) · [Decisions](#decisions) · [Decision detail](#decision) · [Chambers](#chambers) · [Chamber detail](#chamber) | Open active work directly. Keep list filters and page position on return, and show receipts only to the authorized voter. |
| [Prepare and open a ballot](workflows.md#prepare-and-open-a-ballot) | [Proposals](#proposals) · [Proposal](#proposal) · [Proposal review](#proposal-review) · [Voting policy](#admin-policies) · [Exact document edition](#document-version) · [Ballots](#ballots) · [Ballot detail](#ballot) | Scheduling pins the source candidate and policy. The electorate and weights freeze at opening. |
| [Review and cast a vote](workflows.md#review-and-cast-a-vote) | [Work Home](#workspace) · [Notices](#notices) · [Chamber detail](#chamber) · [Proposal](#proposal) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) | Verify the capacity, chamber share, and exact candidate. An equivalent retry returns one private receipt without exposing the choice. |
| [Finalize and understand the outcome](workflows.md#finalize-and-understand-the-outcome) | [Ballots](#ballots) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) · [Decisions](#decisions) · [Decision detail](#decision) · [Official document](#document) · [Exact document edition](#document-version) · [Proposal](#proposal) · [Notices](#notices) | Check adoption, rejection, quorum failure, and cancellation against the frozen ballot. A cancellation retains receipts and returns the candidate to deliberation. |

### Publication and distribution

[Service design section](workflows.md#5-publish-and-distribute-the-record) · [Sitemap review group](sitemap.yaml#L708)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Preview and publish an authorized edition](workflows.md#preview-and-publish-an-authorized-edition) | [Decision detail](#decision) · [Official document](#document) · [Exact document edition](#document-version) · [Publications](#admin-publications) · [Preview public edition](#publication-preview) · [Current public reader](#public-edition) · [Exact public reader](#public-version) | The visitor view matches the reviewed projection. Future-effective and stale previews block publication until their requirements are met. |
| [Share or correct what the public can see](workflows.md#share-or-correct-what-the-public-can-see) | [Governance documents](#public-record) · [Current public reader](#public-edition) · [Exact public reader](#public-version) · [Publications](#admin-publications) · [Preview public edition](#publication-preview) · [Unavailable page](#public-fallback) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) · [Decision detail](#decision) | Withdrawal affects the named publication, discovery, and new public exports. Correcting official wording follows the revision and decision path. |
| [Export current approved knowledge](workflows.md#export-current-approved-knowledge) | [Work Home](#workspace) · [Knowledge](#knowledge) · [Official document](#document) · [Exact document edition](#document-version) · [Governance documents](#public-record) · [MCP client walkthroughs](#mcp-client) | Verify the scope, cutoff, and exact edition manifest. Workspace and public exports resolve different authorized edition sets. [Export scope](#knowledge-export). |

### Measures and progress

[Service design section](workflows.md#6-use-measures-as-governance-evidence) · [Sitemap review group](sitemap.yaml#L709)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Report measures and updates from connected systems](workflows.md#report-measures-and-updates-from-connected-systems) | [Strategy progress](#strategy-progress) · [Measure detail](#measure) · [Progress](#progress) · [Official document](#document) · [Exact document edition](#document-version) · [MCP client walkthroughs](#mcp-client) | A late observation stores the target and strategy edition at the observation time. Strategy and goal updates retain source and edition. [Reporting scope](#progress-reporting-and-actions). |
| [Review reported progress](workflows.md#review-reported-progress) | [Progress](#progress) · [Measures](#measures) · [Measure detail](#measure) · [Strategy progress](#strategy-progress) · [Official document](#document) · [Exact document edition](#document-version) | The current target resolves from the strategy in force. Earlier observations and reports retain their historical citations. [Reporting scope](#progress-reporting-and-actions). |
| [Use results to change direction](workflows.md#use-results-to-change-direction) | [Measure detail](#measure) · [Strategy progress](#strategy-progress) · [Official document](#document) · [Exact document edition](#document-version) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) · [Decision detail](#decision) | Use a [cited observation](#export-and-observation-bindings) as evidence in a revision. The approved target takes effect with the adopted strategy. |

### Membership and authority

[Service design section](workflows.md#7-manage-membership-and-authority) · [Sitemap review group](sitemap.yaml#L710)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Find administrative work](workflows.md#find-administrative-work) | [Administration](#administration) · [Admin Memberships](#admin-memberships) · [Membership record](#admin-member) · [Authority](#admin-authority) · [Identity connections](#admin-identity) · [Voting policy](#admin-policies) · [Publications](#admin-publications) · [Audit](#admin-audit) | The authorized queue links to the exact work. Membership origin determines whether the operator acts in Teamseed or the source system. |
| [Manage the organization profile and public reader](workflows.md#manage-the-organization-profile-and-public-reader) | [Administration](#administration) · [Organization settings](#admin-organization) · [Governance documents](#public-record) · [Exact public edition](#public-version) · [Publication preview](#publication-preview) | Only a workspace authority administrator can save the name and reader choice. The saved choice identifies the canonical library and exact public links. |
| [Review membership and representation](workflows.md#review-membership-and-representation) | [Admin Memberships](#admin-memberships) · [Membership record](#admin-member) · [Authority](#admin-authority) · [Account Membership](#membership-request) · [Chamber detail](#chamber) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) | Verify holder, class, effective date, and representation. Check the person and scope of any work-authority grant. Open ballots retain their frozen snapshot and private receipts. |
| [Link, recover, or revoke access](workflows.md#link-recover-or-revoke-access) | [Account](#account) · [Sign in](#sign-in) · [Recover sign-in](#account-recovery) · [First broker login](#provider-first-broker-login) · [Teamseed Keycloak credential failure](#provider-invalid-credentials) · [Teamseed Keycloak password reset](#provider-reset-credentials) · [Teamseed Keycloak expired action link](#provider-expired-token) · [Password setup](#provider-required-action) · [Identity return](#identity-return) · [Get involved](#get-involved) · [Identity connections](#admin-identity) · [Membership record](#admin-member) · [Authority](#admin-authority) · [Ballot detail](#ballot) · [Audit](#admin-audit) | Verify account control and a usable fallback before unlinking. Trace separately scoped access decisions and retain permitted history. [Identity recovery scope](#identity-and-membership-projections). |
| [Invite an investor and record the membership outcome](workflows.md#invite-an-investor-and-record-the-membership-outcome) | [Investor page](#investor-inquiries) · [Admin Memberships](#admin-memberships) · [Sign in](#sign-in) · [Password setup](#provider-required-action) · [Invitation list](#invitations) · [Review invitation](#invitation) · [Account Membership](#membership-request) · [Decision detail](#decision) · [Membership record](#admin-member) · [Chamber detail](#chamber) | Only the verified recipient can accept. Pending, expired, revoked, admitted, and declined records follow their own transitions. |
| [Configure an identity connection or amend the voting policy](workflows.md#configure-an-identity-connection-or-amend-the-voting-policy) | [Identity connections](#admin-identity) · [Sign in](#sign-in) · [Platfolio login](#provider-platfolio-login) · [Identity return](#identity-return) · [Voting policy](#admin-policies) · [Exact document edition](#document-version) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) · [Proposal](#proposal) · [Ballot detail](#ballot) · [Decision detail](#decision) | Verify the broker through a test sign-in. Amend the cooperative-wide policy through governance while existing ballots keep their pinned policy. |
| [Trace an action to its source](workflows.md#trace-an-action-to-its-source) | [Audit](#admin-audit) · [Proposal review](#proposal-review) · [Exact document edition](#document-version) · [Ballot detail](#ballot) · [Decision detail](#decision) · [Measure detail](#measure) · [Membership record](#admin-member) · [Authority](#admin-authority) · [Identity connections](#admin-identity) · [Preview public edition](#publication-preview) · [Agent grants](#agent-grants) | An authorized reader can identify actor, sponsor when applicable, outcome, time, and the exact source while sensitive choices and credentials stay private. |

### Return to work and agent delegation

[Service design section](workflows.md#8-repeat-and-automate-work-safely) · [Sitemap review group](sitemap.yaml#L712)

| Service workflow | Pages and handoffs | Evidence to verify |
| --- | --- | --- |
| [Return to familiar work](workflows.md#return-to-familiar-work) | [Work Home](#workspace) · [Notices](#notices) · [Account](#account) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) · [Preview public edition](#publication-preview) | Return to the first incomplete step or the verified result after an interrupted operation. |
| [Give an agent a scoped task](workflows.md#give-an-agent-a-scoped-task) | [Agent grants](#agent-grants) · [MCP client walkthroughs](#mcp-client) · [Knowledge](#knowledge) · [Official document](#document) · [Exact document edition](#document-version) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) · [Work Home](#workspace) · [Notices](#notices) · [Measure detail](#measure) · [Decision detail](#decision) · [Audit](#admin-audit) | Grant only the required scope. Confirm the implicated edition, draft, or observation, and hand formal transitions to an authorized human. Revocation applies to subsequent access and retry. |

## Page catalog

[Public site and sign-in](#public-site-and-sign-in) · [Provider-hosted sign-in and recovery](#provider-hosted-sign-in-and-recovery) · [Workspace and account](#workspace-and-account) · [Knowledge and authoring](#knowledge-and-authoring) · [Governance pages](#governance-pages) · [Progress pages](#progress-pages) · [Administration pages](#administration-pages) · [Connected and external surfaces](#connected-and-external-surfaces)

### Public site and sign-in

[Public Home](#home) · [What we do](#what-we-do) · [Purpose](#purpose) · [Cooperative](#cooperative) · [Public Membership](#membership) · [Governance documents](#public-record) · [Current public reader](#public-edition) · [Exact public reader](#public-version) · [Get involved](#get-involved) · [Sign in](#sign-in) · [Identity return](#identity-return) · [Recover sign-in](#account-recovery) · [Investor page](#investor-inquiries) · [Unavailable page](#public-fallback)

#### home

**Teamseed entry** · `/` · Sitemap redirect

Use `/` to enter founding setup, sign-in, or Work Home. Fractal Synapse Home is on the corporate website. Verify the redirect for fresh, signed-out, and signed-in sessions and use the destination’s approved reference. [Founding setup](#founding-setup) · [Sign in](#sign-in) · [Work Home](#workspace) · [Corporate home](#corporate-home)

#### corporate-home

**Fractal Synapse** · `/` · `visitor` / `public` · [Sitemap](sitemap.yaml#L88)

External service boundary. The Fractal Synapse website serves the corporate front door. The objective cards use published records to resolve reader links. The corporate home stays readable regardless of portal session state.

The desktop and mobile references include Goals between Bylaws and Strategies. The gate checks the full page and the governance panel at both widths.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/public/site`](openapi.yaml#L215) · `getPublicSite` | — |
| [`GET /api/v1/public/records`](openapi.yaml#L302) · `listPublicRecords` | — |
| [`GET /api/v1/me`](openapi.yaml#L411) · `getSession` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/index.png) | [Mobile](mockups/mobile.png) |
| Governance diagram with Goals | [Desktop](mockups/home-governance.png) | [Mobile](mockups/home-governance-mobile.png) |

#### what-we-do

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#what-we-do) owns this page and live acceptance. The references below record the former combined release.

**What we do** · `/what-we-do` · `visitor` / `public` · [Sitemap](sitemap.yaml#L98)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/site`](openapi.yaml#L215) · `getPublicSite` | — |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/what-we-do/index.png) | [Mobile](mockups/what-we-do/mobile.png) |

#### purpose

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#purpose) owns this page and live acceptance. The references below record the former combined release.

**Purpose** · `/purpose` · `visitor` / `public` · [Sitemap](sitemap.yaml#L105)

Objective detail pages use the [current public reader](#public-edition). Their slugs identify publications within the same route pattern.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/records`](openapi.yaml#L302) · `listPublicRecords` | — |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/purpose/index.png) | [Mobile](mockups/purpose/mobile.png) |

#### cooperative

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#cooperative) owns this page and live acceptance. The references below record the former combined release.

**Cooperative** · `/cooperative` · `visitor` / `public` · [Sitemap](sitemap.yaml#L114)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/site`](openapi.yaml#L215) · `getPublicSite` | — |
| [`GET /api/v1/public/records`](openapi.yaml#L302) · `listPublicRecords` | — |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/cooperative/index.png) | [Mobile](mockups/cooperative/mobile.png) |

#### membership

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#membership) owns this page and live acceptance. The references below record the former combined release.

**Membership** · `/cooperative/membership` · `visitor` / `public` · [Sitemap](sitemap.yaml#L122)

Entry to [Account Membership](#membership-request) and the proposed [investor page](#investor-inquiries).

**Get involved** is the primary action beside the introduction on desktop and below it on mobile. Both references show it before the participation cards.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/site`](openapi.yaml#L215) · `getPublicSite` | — |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/cooperative/membership/index.png) | [Mobile](mockups/cooperative/membership/mobile.png) |

#### public-record

**Public record** · `/record` · `visitor` / `public` · [Sitemap](sitemap.yaml#L149)

The product uses **Governance documents** for this library. Numbered book cards show the current public document edition. **Export knowledge** opens the XML shelf selector with all five shelves selected. The preview shows the cutoff and exact snapshot ID and offers an XML link. The public Markdown preview and download remain available through HTTP. [Export scope](#knowledge-export).

The library cards show published book titles and edition numbers, including **Individual ownership**, Edition 1. The full goal title appears on its book, in the filter, and in related strategy cards. **Cooperative templates** opens the catalog of released templates.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/public/records`](openapi.yaml#L302) · `listPublicRecords` | — |
| [`GET /api/v1/public/knowledge-export/preview`](openapi.yaml#L274) · `previewPublicKnowledgeExport` | Browser only |
| [`GET /api/v1/public/knowledge-export`](openapi.yaml#L236) · `downloadPublicKnowledgeExport` | — |

**Mockups**

Riverbend’s built-in library uses the neutral cooperative shell. [Phase 1 visual matrix](split-review.md#phase-1-image-review)

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/index.png) | [Mobile](mockups/record/mobile.png) |
| Filtered strategies | [Desktop](mockups/record/filtered-strategies.png) | [Mobile](mockups/record/filtered-strategies-mobile.png) |

The XML workflow supersedes the six [archived Markdown browser references](mockups/README.md#archived-public-markdown-export). The Markdown fixture still checks the exact public editions before and after withdrawal through the locked HTTP endpoints.

**Built-in public XML exports and templates**

Anonymous reader on the Riverbend built-in public origin. The Bylaws shelf initially has one published edition. Withdraw it and verify the earlier exact snapshot is unavailable. The template is explicitly made public before the template read.

| State and interaction | Desktop | Mobile |
| --- | --- | --- |
| Open Export knowledge with all five published shelves selected. | [Desktop](knowledge-xml-mockups/public-shelves-desktop.png) | [Mobile](knowledge-xml-mockups/public-shelves-mobile.png) |
| Select only Bylaws and verify the stable XML link, exact snapshot ID, and cutoff. | [Desktop](knowledge-xml-mockups/public-preview-desktop.png) | [Mobile](knowledge-xml-mockups/public-preview-mobile.png) |
| Copy the public XML link and verify feedback. | [Desktop](knowledge-xml-mockups/public-copied-desktop.png) | [Mobile](knowledge-xml-mockups/public-copied-mobile.png) |
| Withdraw the only Bylaws edition, verify the stable link is unchanged, and open the empty scope. | [Desktop](knowledge-xml-mockups/public-withdrawal-desktop.png) | [Mobile](knowledge-xml-mockups/public-withdrawal-mobile.png) |
| Browse the explicitly published cooperative template. | [Desktop](knowledge-xml-mockups/public-templates-desktop.png) | [Mobile](knowledge-xml-mockups/public-templates-mobile.png) |
| Open the published preview, verify the exact snapshot ID and cutoff, and copy the stable public link. | [Desktop](knowledge-xml-mockups/public-template-desktop.png) | [Mobile](knowledge-xml-mockups/public-template-mobile.png) |
| Open a withdrawn template address and verify the public unavailable state. | [Desktop](knowledge-xml-mockups/public-template-withdrawn-desktop.png) | [Mobile](knowledge-xml-mockups/public-template-withdrawn-mobile.png) |

#### public-edition

**Published record** · `/record/{slug}` · `visitor` / `public` · [Sitemap](sitemap.yaml#L166)

The slug resolves the current published document or decision. A numbered document shows its edition beside the publication date. When an earlier edition remains publicly citable, **Other editions** links to its exact address. A public adoption decision links to the adopted exact edition while that edition is public. [Exact reader](#public-version) · [Unavailable page](#public-fallback).

The visitor route uses the published projection. Private draft review occurs on the [publication preview](#publication-preview) route. The original Individual ownership draft mockups are archived. [Desktop draft](mockups/archive/record/individual-ownership/index.png) · [Mobile draft](mockups/archive/record/individual-ownership/mobile.png)

The current reader shows the published book title, edition number, publication date, citation, and authorized related books. The Purpose book links to its published objectives, and objective readers link to their parent Purpose and supporting goals. A goal shows its success criterion, parent objective, and supporting strategies. A strategy links to its goal. The exact reader follows independently public exact editions. A decision shows its adoption date in Outcome and its publication date in the citation.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/public/records/{slug}`](openapi.yaml#L329) · `getPublicRecord` | — |

**Mockups**

Fixture `/record/accessible-ai`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/accessible-ai/index.png) | — |

Fixture `/record/bylaws`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/bylaws/index.png) | [Mobile](mockups/record/bylaws/mobile.png) |

Fixture `/record/environment-and-communities`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/environment-and-communities/index.png) | — |

Fixture `/record/guided-self-hosted-deployment`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/guided-self-hosted-deployment/index.png) | [Mobile](mockups/record/guided-self-hosted-deployment/mobile.png) |

Fixture `/record/individual-ownership`

| State | Desktop | Mobile |
| --- | --- | --- |
| Published | [Desktop](mockups/record/individual-ownership/published.png) | [Mobile](mockups/record/individual-ownership/published-mobile.png) |

Fixture `/record/pilot-self-hosted-deployments`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/pilot-self-hosted-deployments/index.png) | [Mobile](mockups/record/pilot-self-hosted-deployments/mobile.png) |

Fixture `/record/purpose`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/purpose/index.png) | [Mobile](mockups/record/purpose/mobile.png) |

Fixture `/record/supplier-onboarding`

| State | Desktop | Mobile |
| --- | --- | --- |
| Before v4 publication | [Desktop](mockups/record/supplier-onboarding/before-v4-publication.png) | [Mobile](mockups/record/supplier-onboarding/before-v4-publication-mobile.png) |
| Current edition v4 | [Desktop](mockups/record/supplier-onboarding/current-edition-v4.png) | [Mobile](mockups/record/supplier-onboarding/current-edition-v4-mobile.png) |

Fixture `/record/supplier-onboarding-v4-decision`

| State | Desktop | Mobile |
| --- | --- | --- |
| Decision after withdrawal | [Desktop](mockups/record/supplier-onboarding-v4-decision/decision-after-withdrawal.png) | [Mobile](mockups/record/supplier-onboarding-v4-decision/decision-after-withdrawal-mobile.png) |
| Published decision | [Desktop](mockups/record/supplier-onboarding-v4-decision/published-decision.png) | [Mobile](mockups/record/supplier-onboarding-v4-decision/published-decision-mobile.png) |

#### public-version

**Published edition** · `/record/{slug}/versions/{versionId}` · `visitor` / `public` · [Sitemap](sitemap.yaml#L179)

The path version becomes the API `versionId` query. A published edition’s address and edition number remain exact across later releases. The heading and citation use that number when available. An earlier edition links to the current publication when one is available. Withdrawing the current edition leaves earlier eligible citations available, and the withdrawn link opens the [unavailable page](#public-fallback).

The Individual ownership reference shows its historical Edition 1 text and date, with a link to the current edition.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/public/records/{slug}`](openapi.yaml#L329) · `getPublicRecord` | — |

**Mockups**

Riverbend’s exact edition reference covers the book’s contents and copyable citation. [Phase 1 visual matrix](split-review.md#phase-1-image-review)

Fixture `/record/individual-ownership/versions/ver_individual_ownership_1`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/individual-ownership/versions/ver_individual_ownership_1/index.png) | [Mobile](mockups/record/individual-ownership/versions/ver_individual_ownership_1/mobile.png) |

Fixture `/record/supplier-onboarding/versions/ver_supplier_onboarding_3`

| State | Desktop | Mobile |
| --- | --- | --- |
| Earlier edition v3 | [Desktop](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-edition-v3.png) | [Mobile](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-edition-v3-mobile.png) |
| Earlier link after withdrawal | [Desktop](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-link-after-withdrawal.png) | [Mobile](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-link-after-withdrawal-mobile.png) |

Fixture `/record/supplier-onboarding/versions/ver_supplier_onboarding_4`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_4/index.png) | [Mobile](mockups/record/supplier-onboarding/versions/ver_supplier_onboarding_4/mobile.png) |
| Withdrawn link | [Desktop](mockups/404/index.png) | [Mobile](mockups/404/mobile.png) |

#### get-involved

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#get-involved) owns this page and live acceptance. The references below record the former combined release.

**Get involved** · `/get-involved` · `visitor` / `public` · [Sitemap](sitemap.yaml#L193)

Contact, supplier, and account-access forms are variants of this page. The inquiry submission records a durable receipt and delivery intent. [Public inquiry scope](#public-inquiries-and-investor-entry).

The message confirmation shows the saved receipt reference and **Send another message**. The single-stack gate verifies that the browser shows the reference returned by durable intake and that the form can be reopened with the original topic.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/site`](openapi.yaml#L215) · `getPublicSite` | — |
| [`POST /api/v1/account/continuations`](openapi.yaml#L441) · `createContinuation` | Browser only |
| [`POST /api/v1/public/inquiries`](openapi.yaml#L358) · `submitPublicInquiry` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/get-involved/index.png) | [Mobile](mockups/get-involved/mobile.png) |
| Account access inquiry | [Desktop](mockups/get-involved/account-access-inquiry.png) | [Mobile](mockups/get-involved/account-access-inquiry-mobile.png) |
| Message check email | [Desktop](mockups/get-involved/message-check-email.png) | [Mobile](mockups/get-involved/message-check-email-mobile.png) |
| Message needed | [Desktop](mockups/get-involved/message-needed.png) | [Mobile](mockups/get-involved/message-needed-mobile.png) |
| Message rate limited | [Desktop](mockups/get-involved/message-rate-limited.png) | [Mobile](mockups/get-involved/message-rate-limited-mobile.png) |
| Message received | [Desktop](mockups/get-involved/message-received.png) | [Mobile](mockups/get-involved/message-received-mobile.png) |
| Message retry | [Desktop](mockups/get-involved/message-retry.png) | [Mobile](mockups/get-involved/message-retry-mobile.png) |
| Message sending | [Desktop](mockups/get-involved/message-sending.png) | [Mobile](mockups/get-involved/message-sending-mobile.png) |
| Project inquiry | [Desktop](mockups/get-involved/project-inquiry.png) | [Mobile](mockups/get-involved/project-inquiry-mobile.png) |
| Supplier inquiry | [Desktop](mockups/get-involved/supplier-inquiry.png) | [Mobile](mockups/get-involved/supplier-inquiry-mobile.png) |

#### sign-in

**Sign in** · `/sign-in` · `visitor` / `authentication_entry` · [Sitemap](sitemap.yaml#L182)

The page starts continuation and chooses the identity provider. [Teamseed Keycloak](#provider-teamseed-login) · [Platfolio Keycloak](#provider-platfolio-login) · [Identity return](#identity-return).

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L347) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/public/workspace/brand/{asset}/{digest}`](openapi.yaml#L372) · `getPublicBrandAsset` | — |
| [`POST /api/v1/account/continuations`](openapi.yaml#L553) · `createContinuation` | Browser only |
| [`GET /api/v1/me`](openapi.yaml#L523) · `getSession` | Browser only |

**Mockups**

Riverbend’s bundled-only sign-in keeps the Teamseed provider and the public library link. [Phase 1 visual matrix](split-review.md#phase-1-image-review)

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/sign-in/index.png) | [Mobile](mockups/sign-in/mobile.png) |
| Expired | [Desktop](mockups/sign-in/expired.png) | — |
| Platfolio unavailable | [Desktop](mockups/sign-in/platfolio-unavailable.png) | [Mobile](mockups/sign-in/platfolio-unavailable-mobile.png) |

#### identity-return

**Identity return** · `/auth/oidc/callback` · `visitor` / `verified_handoff` · [Sitemap](sitemap.yaml#L215)

Native OIDC callback. Verify the identity response and one-use browser-bound intent, recheck access, then redirect to the authorized route. [Native identity surface](openapi.yaml#L174) · [Unavailable page](#public-fallback).

**OpenAPI and MCP bindings** · Native identity callback.

**Mockups** · Native redirect and verified handoff. See [Sign in](#sign-in) and the provider states above.

#### account-recovery

**Recover sign-in** · `/sign-in/recovery` · `visitor` / `authentication_entry` · [Sitemap](sitemap.yaml#L226)

Provider selection and the linked-account support handoff are Teamseed views. Credential resets and required actions belong to [the provider](#provider-hosted-sign-in-and-recovery). [Public inquiry scope](#public-inquiries-and-investor-entry).

The approved default recovery screen includes **Recover a linked account** below the two provider choices.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`POST /api/v1/account/continuations`](openapi.yaml#L441) · `createContinuation` | Browser only |

**Mockups**

Riverbend’s bundled-only recovery starts native Keycloak reset and retains a permitted continuation. [Phase 1 visual matrix](split-review.md#phase-1-image-review)

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/sign-in/recovery/index.png) | — |
| Linked accounts | [Desktop](mockups/sign-in/recovery/linked-accounts.png) | [Mobile](mockups/sign-in/recovery/linked-accounts-mobile.png) |

#### investor-inquiries

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#investor-inquiries) owns this page and live acceptance. The references below record the former combined release.

**Investing in Fractal Synapse** · `/cooperative/membership/investors` · `visitor` / `public` · [Sitemap](sitemap.yaml#L130)

Reach this page from [Public Membership](#membership) or the investor link in [Account Membership](#membership-request). [Investor copy](mockups/cooperative/membership/investors/copy.md) · [Mini prospectus PDF](mockups/cooperative/membership/investors/mini-prospectus.pdf) · [Inquiry contract scope](#public-inquiries-and-investor-entry).

Offer the [mini prospectus](#investor-prospectus) before asking for contact information. The inquiry receipt starts the conversation. Investor admission uses the separate invitation workflow.

**Jump to inquiry** is visible on mobile from the initial page through the inquiry workflow. The confirmation shows the saved receipt reference and **Send another inquiry**.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`POST /api/v1/public/inquiries`](openapi.yaml#L358) · `submitPublicInquiry` | Browser only |
| [`GET /api/v1/public/investor-prospectus`](openapi.yaml#L393) · `downloadInvestorProspectus` | — |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/cooperative/membership/investors/index.png) | [Mobile](mockups/cooperative/membership/investors/mobile.png) |
| Inquiry check email | [Desktop](mockups/cooperative/membership/investors/inquiry-check-email.png) | [Mobile](mockups/cooperative/membership/investors/inquiry-check-email-mobile.png) |
| Inquiry rate limited | [Desktop](mockups/cooperative/membership/investors/inquiry-rate-limited.png) | [Mobile](mockups/cooperative/membership/investors/inquiry-rate-limited-mobile.png) |
| Inquiry ready | [Desktop](mockups/cooperative/membership/investors/inquiry-ready.png) | [Mobile](mockups/cooperative/membership/investors/inquiry-ready-mobile.png) |
| Inquiry received | [Desktop](mockups/cooperative/membership/investors/inquiry-received.png) | [Mobile](mockups/cooperative/membership/investors/inquiry-received-mobile.png) |
| Inquiry retry | [Desktop](mockups/cooperative/membership/investors/inquiry-retry.png) | [Mobile](mockups/cooperative/membership/investors/inquiry-retry-mobile.png) |
| Inquiry sending | [Desktop](mockups/cooperative/membership/investors/inquiry-sending.png) | [Mobile](mockups/cooperative/membership/investors/inquiry-sending-mobile.png) |

#### investor-prospectus

External service boundary. The [Fractal Synapse website](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#investor-prospectus) owns this page and live acceptance. The references below record the former combined release.

**Download mini prospectus** · `/cooperative/membership/investors/mini-prospectus.pdf` · `visitor` / `public` · [Sitemap](sitemap.yaml#L141)

The public download returns the approved PDF from the investor page without sign-in. [Approved document](mockups/cooperative/membership/investors/mini-prospectus.pdf)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/investor-prospectus`](openapi.yaml#L393) · `downloadInvestorProspectus` | — |

**Mockups** · The [investor page](#investor-inquiries) shows the entry button at wide and compact widths.

#### public-fallback

**Page not found** · HTTP 404 fallback · Visitor · [Cutover review](split-phase-6-review.md#teamseed-fallback-mockups-for-approval)

Use the cooperative masthead for retired corporate paths, unknown addresses, and unavailable exact public editions at the Teamseed origin. **Back to Teamseed** opens the installation entry and **Browse governance documents** opens the configured reader.

| State | Desktop | Mobile |
| --- | --- | --- |
| Riverbend Cooperative · Built-in reader | [Desktop](split-mockups/phase-6/404/riverbend-desktop.png) | [Mobile](split-mockups/phase-6/404/riverbend-mobile.png) |
| Fractal Synapse · External reader | [Desktop](split-mockups/phase-6/404/fractal-synapse-desktop.png) | [Mobile](split-mockups/phase-6/404/fractal-synapse-mobile.png) |

The website keeps the [corporate fallback](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#public-fallback), which remains indexed here for the historical combined-release reader fixture. Use the [Phase 6 fallback check](https://github.com/fractalsynapse/teamseed/blob/main/tests/visual/phase-6-fallback.mts) at the Teamseed origin.

#### founding-setup

**Set up Teamseed** · `/setup` · `founding_operator` / `founding_context` · [Sitemap](sitemap.yaml#L240)

The [founding workflow](workflows.md#establish-the-cooperative-and-invite-members) starts with [bundled verification](#provider-required-action). The verified claim owner can save a draft, resume the first incomplete step, and record ratified founding editions. The receipt links to the two exact editions, [Membership administration](#admin-memberships), and [Work Home](#workspace).

The [approved founding receipt redesign](founding-receipt-review.md) separates the governing records and keeps each chamber’s saved admissions status visible while its bylaw links are collapsed.

The proposed [founding claim and setup help review](founding-claim-and-help-review.md) previews a verified founder claim and guidance for each setup step. The active references below apply to the approved workflow.

The approved [founding redesign](founding-setup-redesign-review.md) defines the first incomplete step, stable section citations, and receipt for exact inputs. The Phase 3 editor, final admissions overlay, and earlier handoff and long-document images remain historical references for the earlier workflow. The provider verification and claim states retain their fixtures. [Earlier setup artwork](split-phase-3-review.md#mockup-review) · [Earlier admissions artwork](founding-chamber-admissions-review.md) · [Earlier handoff artwork](founding-draft-handoff-review.md) · [Earlier long-document artwork](founding-long-bylaws-review.md)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/installation/setup`](openapi.yaml#L207) · `getInstallationSetup` | Browser only |
| [`POST /api/v1/installation/setup/claim`](openapi.yaml#L232) · `claimInstallationSetup` | Browser only |
| [`PUT /api/v1/installation/setup/draft`](openapi.yaml#L270) · `saveInstallationSetup` | Browser only |
| [`POST /api/v1/installation/setup/bylaws/import-preview`](openapi.yaml#L339) · `previewFoundingBylawsImport` | Browser only |
| [`GET /api/v1/installation/setup/voting-configurations/{configurationId}`](openapi.yaml#L379) · `getFoundingVotingConfiguration` | Browser only |
| [`POST /api/v1/installation/setup/voting-policy/evaluations`](openapi.yaml#L407) · `evaluateFoundingVotingConfiguration` | Browser only |
| [`GET /api/v1/installation/setup/documents/{documentKind}/drafts`](openapi.yaml#L446) · `listFoundingDocumentDrafts` | Browser only |
| [`GET /api/v1/installation/setup/documents/{documentKind}/drafts/{draftId}`](openapi.yaml#L476) · `getFoundingDocumentDraft` | Browser only |
| [`GET /api/v1/installation/setup/documents/{documentKind}/draft-comparison`](openapi.yaml#L507) · `compareFoundingDocumentDrafts` | Browser only |
| [`GET /api/v1/installation/setup/draft-handoff`](openapi.yaml#L543) · `getFoundingDraftHandoff` | Browser only |
| [`POST /api/v1/installation/setup/draft-grants`](openapi.yaml#L577) · `createFoundingDraftGrant` | Browser only |
| [`POST /api/v1/installation/setup/draft-grants/{grantId}/revoke`](openapi.yaml#L620) · `revokeFoundingDraftGrant` | Browser only |
| [`POST /api/v1/installation/setup/draft-grants/{grantId}/suggestions`](openapi.yaml#L651) · `submitFoundingDraftSuggestion` | [`teamseed_submit_founding_draft_suggestion`](mcp.yaml#L1278) |
| [`POST /api/v1/installation/setup/complete`](openapi.yaml#L707) · `completeInstallationSetup` | Browser only |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1403) · `getDocumentVersion` for recorded Purpose Markdown and objective titles | [Existing exact-edition reader](#document-version) |

**Sign-in and claim references**

| State | Desktop | Mobile |
| --- | --- | --- |
| `welcome` · Start with a purpose. Teamseed guides the rest of the founding draft. | [Desktop](split-mockups/phase-3/setup/welcome.png) | [Mobile](split-mockups/phase-3/setup/welcome-mobile.png) |
| `verification` | [Desktop](split-mockups/phase-3/setup/verification.png) | [Mobile](split-mockups/phase-3/setup/verification-mobile.png) |
| `claim` | [Desktop](split-mockups/phase-3/setup/claim.png) | [Mobile](split-mockups/phase-3/setup/claim-mobile.png) |
| `claim-expired` | [Desktop](split-mockups/phase-3/setup/claim-expired.png) | [Mobile](split-mockups/phase-3/setup/claim-expired-mobile.png) |
| `claimed-elsewhere` | [Desktop](split-mockups/phase-3/setup/claimed-elsewhere.png) | [Mobile](split-mockups/phase-3/setup/claimed-elsewhere-mobile.png) |
| `unavailable` | [Desktop](split-mockups/phase-3/setup/unavailable.png) | [Mobile](split-mockups/phase-3/setup/unavailable-mobile.png) |
| `configured` | [Desktop](split-mockups/phase-3/setup/configured.png) | [Mobile](split-mockups/phase-3/setup/configured-mobile.png) |

**Redesigned setup** · [Verified founder, Draft 2 fixture, viewports, and interaction details](founding-setup-redesign-review.md#image-references)

| State | Starting data and interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Purpose & objectives | Saved cooperative name, purpose, and three objectives from Draft 2. Individual ownership is open. Use another title bar to open its editor. | [Desktop](split-mockups/founding-redesign/setup/purpose-objectives.png) | [Mobile](split-mockups/founding-redesign/setup/purpose-objectives-mobile.png) |
| Founding bylaws | Exact Draft 2. Select §2.3 from Contents. Find import in the page actions, and add or reorder next to Article II’s editor. | [Desktop](split-mockups/founding-redesign/setup/bylaws.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-mobile.png) |
| Changes | Edit §4.5 in the working copy. Switch to Changes, inspect the words that changed, and expand the full clause. | [Desktop](split-mockups/founding-redesign/setup/bylaws-changes.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-changes-mobile.png) |
| Full-screen editor | Use the size icon to open §2.3 in full screen and return to the same section and editor state. | [Desktop](split-mockups/founding-redesign/setup/bylaws-fullscreen.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-fullscreen-mobile.png) |
| Contents picker | Open the outline, expand Article II, and choose a named clause. Keep the current selection visible while navigating. | [Desktop](split-mockups/founding-redesign/setup/bylaws-contents.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-contents-mobile.png) |
| Add a bylaw section | From §2.3, add a section to Article II. An untitled §2.4 opens in the editor, with subsequent display numbers updated in the working copy. | [Desktop](split-mockups/founding-redesign/setup/bylaws-add-section.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-add-section-mobile.png) |
| Reorder bylaw sections | Select Customer patrons and move it up. Review its new §2.2 position and apply the order to the working copy. | [Desktop](split-mockups/founding-redesign/setup/bylaws-reorder.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-reorder-mobile.png) |
| Choose an import file | Select **Import bylaws (.md)** at the top of the bylaws page. Choose the backup Markdown file and select **Review import**. | [Desktop](split-mockups/founding-redesign/setup/bylaws-import-file.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-import-file-mobile.png) |
| Import review | Check the detected articles, numbered clauses, preamble, and drafting notes. With an exact match, return to the current Draft 2. | [Desktop](split-mockups/founding-redesign/setup/bylaws-import.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-import-mobile.png) |
| Draft history | Open the imported Draft 2. Compare becomes available after a second save. | [Desktop](split-mockups/founding-redesign/setup/bylaws-history.png) | [Mobile](split-mockups/founding-redesign/setup/bylaws-history-mobile.png) |
| Chambers | Four chambers. View the Customers chamber with §§2.3 and 2.6 linked. | [Desktop](split-mockups/founding-redesign/setup/chambers.png) | [Mobile](split-mockups/founding-redesign/setup/chambers-mobile.png) |
| Link a bylaw section | Open the picker in Customers and search for “organization.” Select §2.7 without leaving Chambers. | [Desktop](split-mockups/founding-redesign/setup/chambers-link-section.png) | [Mobile](split-mockups/founding-redesign/setup/chambers-link-section-mobile.png) |
| Voting policy | The four saved chambers are available. Choose a rule and set its required values. Open the participation section for field hints and the question-mark help for examples of ballot slots, tally access, and effective timing. | [Desktop](split-mockups/founding-redesign/setup/voting-policy.png) | [Mobile](split-mockups/founding-redesign/setup/voting-policy-mobile.png) |
| Review | Inspect the saved records and see what prevents recording while the policy and ratification evidence are incomplete. | [Desktop](split-mockups/founding-redesign/setup/review.png) | [Mobile](split-mockups/founding-redesign/setup/review-mobile.png) |

When a completed voting configuration and a bylaw draft with drafting notes reach Review, the Founding bylaws row links directly to the flagged section in the editor. The browser journey saves both approvals, verifies that notes still block recording, resolves them in the editor, and confirms and records the exact reviewed inputs.

The exact saved configuration uses the same voting fields and responsive chamber layout in read-only mode. A founder still in setup can open **Edit voting policy** from Review or the exact reader. The browser acceptance journey checks both paths with saved rules on desktop and mobile. The voting images above cover the initial editor before weights and thresholds are saved.

The browser journey also follows a saved Chamber consent draft with all consent boxes unchecked. It checks the missing requirement on the editor and Review, checks **Require consent** for a participating chamber, and verifies that **Save and continue** opens Review with approval evidence available for the newly saved configuration.

The voting editor uses the shared contextual help dialog, opened from the question-mark button in the desktop and mobile voting references. The consent mode replaces relative weights and calculated shares with one consent control per participating chamber. **Approval counts** describes the base for the approval percentage. The help dialog works through the same votes under all three bases and explains abstentions and separately verified member approvals. Browser acceptance switches both methods, preserves unsaved settings when help closes, and checks the three percentages and the separate approval notice with sample votes.

The same help control covers welcome, verification, credential claim, Purpose & objectives, Founding bylaws and import review, Chambers, Review, and the founding receipt. **Help: Record founding approvals** covers both evidence forms, gives examples of decision references, and distinguishes saving the evidence from recording the setup. Browser acceptance opens and closes help with the keyboard and the Close button, verifies the compact sheet and focus return, and confirms that unsaved Review dates and references stay in place.

**Founding receipt** · [Approved fixture, viewports, and interaction details](founding-receipt-review.md)

| State | Starting data and interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Receipt | Founding administrator, completed Fractal Synapse setup, all four chambers collapsed. Read the recorded Purpose Markdown, open an objective by its title, or go to the membership directory. | [Desktop](founding-receipt-refinements/receipt-desktop.png) | [Mobile](founding-receipt-refinements/receipt-mobile.png) |
| Chamber open | Open Customers and find the six saved article titles in document order. Each starts collapsed. | [Desktop](founding-receipt-refinements/chamber-articles-desktop.png) | [Mobile](founding-receipt-refinements/chamber-articles-mobile.png) |
| Article open | Open Article II within Customers and follow §2.3. Return to the same chamber, article, and reading position. | [Desktop](founding-receipt-refinements/article-expanded-desktop.png) | [Mobile](founding-receipt-refinements/article-expanded-mobile.png) |

**Setup with reusable knowledge**

Clean claimed installation with a verified Keycloak founding account and no saved founding inputs. Use the Riverbend template Revision 2 or the Riverbend historical archive, with Test copy selected in the restore references. The archive contains four documents, five editions, and zero ballots. Taylor Reed is eligible for local administrator binding. [Historical knowledge reference renderer](knowledge-xml-mockups/render-historical.mts)

| State and interaction | Desktop | Mobile |
| --- | --- | --- |
| Continue from a verified first claim to the three setup paths. | [Desktop](knowledge-xml-mockups/setup-start-desktop.png) | [Mobile](knowledge-xml-mockups/setup-start-mobile.png) |
| Select Start from template. | [Desktop](knowledge-xml-mockups/setup-template-desktop.png) | [Mobile](knowledge-xml-mockups/setup-template-mobile.png) |
| Select Restore Historical knowledge. | [Desktop](knowledge-xml-mockups/setup-restore-desktop.png) | [Mobile](knowledge-xml-mockups/setup-restore-mobile.png) |
| Continue to select a local XML file. | [Desktop](knowledge-xml-mockups/setup-upload-desktop.png) | [Mobile](knowledge-xml-mockups/setup-upload-mobile.png) |
| Validate a Current edition file and confirm no founding data was written. | [Desktop](knowledge-xml-mockups/setup-invalid-desktop.png) | [Mobile](knowledge-xml-mockups/setup-invalid-mobile.png) |
| Validate the released template and review the source, checksum, and founding inputs. | [Desktop](knowledge-xml-mockups/setup-template-review-desktop.png) | [Mobile](knowledge-xml-mockups/setup-template-review-mobile.png) |
| Validate the archive, inspect its cutoff and checksum, and confirm Test copy and the administrator binding. | [Desktop](knowledge-xml-mockups/setup-restore-review-desktop.png) | [Mobile](knowledge-xml-mockups/setup-restore-review-mobile.png) |
| Expire the staged restore before returning and verify that it calls for another validation. | [Desktop](knowledge-xml-mockups/setup-stale-desktop.png) | [Mobile](knowledge-xml-mockups/setup-stale-mobile.png) |
| Return to the same verified claim after interrupting the confirmation. | [Desktop](knowledge-xml-mockups/setup-interrupted-desktop.png) | [Mobile](knowledge-xml-mockups/setup-interrupted-mobile.png) |
| Commit the reviewed template and open editable Purpose & objectives with its linked bylaw sections. | [Desktop](knowledge-xml-mockups/setup-template-complete-desktop.png) | [Mobile](knowledge-xml-mockups/setup-template-complete-mobile.png) |
| Complete the restore and reopen the exact destination receipt. | [Desktop](knowledge-xml-mockups/setup-restore-complete-desktop.png) | [Mobile](knowledge-xml-mockups/setup-restore-complete-mobile.png) |

### Provider-hosted sign-in and recovery

[Teamseed login](#provider-teamseed-login) · [Teamseed Keycloak credential failure](#provider-invalid-credentials) · [Platfolio login](#provider-platfolio-login) · [Teamseed Keycloak password reset](#provider-reset-credentials) · [Password setup](#provider-required-action) · [Teamseed Keycloak expired action link](#provider-expired-token) · [First broker login](#provider-first-broker-login)

#### provider-teamseed-login

**Teamseed Keycloak login** · `/realms/teamseed/protocol/openid-connect/auth` · Provider-owned fixture

Enters from [Sign in](#sign-in) or verified broker proof and returns through [Identity return](#identity-return).

When a founder signs back in, the remembered account and reauthentication notice use the same cooperative palette as the password field. Browser acceptance exercises the native prompt at wide and compact widths with a dark browser preference, then returns to the permitted setup step.

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/realms/teamseed/protocol/openid-connect/auth/index.png) | [Mobile](mockups/realms/teamseed/protocol/openid-connect/auth/mobile.png) |

#### provider-invalid-credentials

**Teamseed Keycloak credential failure** · `/realms/teamseed/login-actions/authenticate` · Provider-owned fixture

The identity provider handles failed credentials and the transition into its own [recovery flow](#provider-reset-credentials).

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Invalid credentials | [Desktop](mockups/realms/teamseed/login-actions/authenticate/invalid-credentials.png) | — |

#### provider-platfolio-login

**Platfolio Keycloak login** · `/realms/platfolio/protocol/openid-connect/auth` · Provider-owned fixture

The upstream provider owns credentials and recovery. Teamseed resumes the bound intent via [Identity return](#identity-return).

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/realms/platfolio/protocol/openid-connect/auth/index.png) | — |

#### provider-reset-credentials

**Teamseed Keycloak password reset** · `/realms/teamseed/login-actions/reset-credentials` · Provider-owned fixture

A known Teamseed provider can handle reset directly. Teamseed’s [recovery entry](#account-recovery) offers provider choice when needed.

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/realms/teamseed/login-actions/reset-credentials/index.png) | — |
| Check email | [Desktop](mockups/realms/teamseed/login-actions/reset-credentials/check-email.png) | — |

#### provider-required-action

**Teamseed Keycloak password setup** · `/realms/teamseed/login-actions/required-action` · Provider-owned fixture

First-time or recovered passwords and founding email verification are provider steps. Return to Teamseed through [Identity return](#identity-return). The [native verification states](split-phase-3-review.md#native-keycloak-verification-supplement) exercise the provider prompt and delivery through Mailpit.

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| First password | [Desktop](mockups/realms/teamseed/login-actions/required-action/first-password.png) | — |
| Update password | [Desktop](mockups/realms/teamseed/login-actions/required-action/update-password.png) | — |
| Verify email | [Desktop](split-mockups/phase-3/realms/teamseed/login-actions/required-action/verify-email-prompt.png) | [Mobile](split-mockups/phase-3/realms/teamseed/login-actions/required-action/verify-email-prompt-mobile.png) |
| Verify email after send | [Desktop](split-mockups/phase-3/realms/teamseed/login-actions/required-action/verify-email-sent.png) | [Mobile](split-mockups/phase-3/realms/teamseed/login-actions/required-action/verify-email-sent-mobile.png) |

#### provider-expired-token

**Teamseed Keycloak expired action link** · `/realms/teamseed/login-actions/action-token` · Provider-owned fixture

An expired reset link routes the visitor to the provider’s [fresh reset request](#provider-reset-credentials).

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Expired | [Desktop](mockups/realms/teamseed/login-actions/action-token/expired.png) | — |

#### provider-first-broker-login

**Teamseed Keycloak first broker login** · `/realms/teamseed/login-actions/first-broker-login` · Provider-owned fixture

Conditional profile completion or proof of an existing account. Supports [Account](#account), [Sign in](#sign-in), and [Identity return](#identity-return).

The profile-review form shows the email supplied by Platfolio as read-only while the visitor completes the missing details. If an email is missing or Keycloak asks for a correction, the field is editable.

**Backend boundary** · [Native identity surface](openapi.yaml#L174).

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Link account | [Desktop](mockups/realms/teamseed/login-actions/first-broker-login/link-account.png) | — |
| Review profile | [Desktop](mockups/realms/teamseed/login-actions/first-broker-login/review-profile.png) | — |

### Workspace and account

[Work Home](#workspace) · [Team](#team) · [Search](#search) · [Account](#account) · [Notices](#notices) · [Invitation list](#invitations) · [Review invitation](#invitation) · [Account Membership](#membership-request) · [Agent grants](#agent-grants)

#### workspace

**Home** · `/work` · `participant` / `signed_in` · [Sitemap](sitemap.yaml#L236)

Home has pending membership, agent-draft, open-ballot, and receipt variants. The first open ballot shows the candidate number and the reader’s eligible chamber and represented organization. The ballot handles selection when several capacities are eligible. The signed-in header serves [Search](#search), [Notices](#notices), [Account](#account), and [workspace export](#knowledge-export).

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/me`](openapi.yaml#L411) · `getSession` | Browser only |
| [`GET /api/v1/work`](openapi.yaml#L717) · `getWorkHome` | Browser only |
| [`GET /api/v1/teams`](openapi.yaml#L738) · `listTeams` | Browser only |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2053) · `getBallot` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/index.png) | [Mobile](mockups/work/mobile.png) |
| Agent draft ready | [Desktop](mockups/work/agent-draft-ready.png) | [Mobile](mockups/work/agent-draft-ready-mobile.png) |
| Membership pending | [Desktop](mockups/work/membership-pending.png) | [Mobile](mockups/work/membership-pending-mobile.png) |
| Vote received | [Desktop](mockups/work/vote-received.png) | [Mobile](mockups/work/vote-received-mobile.png) |
| Founder awaiting first admission | [Desktop](people-memberships-mockups/founder-home.png) | [Mobile](people-memberships-mockups/founder-home-mobile.png) |
| Member with a working group | [Desktop](people-memberships-mockups/member-home.png) | [Mobile](people-memberships-mockups/member-home-mobile.png) |

#### team

**Working group** · `/work/teams/{teamId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L250)

Carry the record scope to shared Knowledge and Search. The working group page orders its preview rows by effective date, newest first. Each row links to its exact edition in force when available. The Operations fixture includes Supplier onboarding v3, Supplier review handoff v2, and Operations incident checklist v1.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/teams/{teamId}`](openapi.yaml#L762) · `getTeam` | Browser only |
| [`GET /api/v1/documents`](openapi.yaml#L918) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L176) → [Knowledge](#knowledge) |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1095) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L282) |
| [`GET /api/v1/search`](openapi.yaml#L785) · `search` | Browser only |

**Mockups**

Fixture `/work/teams/team_operations`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/teams/team_operations/index.png) | [Mobile](mockups/work/teams/team_operations/mobile.png) |

#### search

**Search** · `/work/search` · `participant` / `signed_in` · [Sitemap](sitemap.yaml#L262)

Workspace Search is browser-only in the MCP catalog. The MCP knowledge query uses `listDocuments`, which is listed on [Knowledge](#knowledge).

The Operations result rows show their effective date and team on separate lines when the search result supplies both. The gate verifies those fields against the live search results for each document.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/search`](openapi.yaml#L785) · `search` | Browser only |
| [`GET /api/v1/teams`](openapi.yaml#L738) · `listTeams` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/search/index.png) | [Mobile](mockups/work/search/mobile.png) |
| Earlier editions | [Desktop](mockups/work/search/earlier-editions.png) | [Mobile](mockups/work/search/earlier-editions-mobile.png) |
| No results | [Desktop](mockups/work/search/no-results.png) | [Mobile](mockups/work/search/no-results-mobile.png) |
| Operations | [Desktop](mockups/work/search/operations.png) | [Mobile](mockups/work/search/operations-mobile.png) |
| Supplier onboarding | [Desktop](mockups/work/search/supplier-onboarding.png) | [Mobile](mockups/work/search/supplier-onboarding-mobile.png) |

#### account

**Account** · `/work/account` · `participant` / `signed_in` · [Sitemap](sitemap.yaml#L274)

Account owns sign-in links and notice preferences. The first eligible ballot gives the participant their eligible capacity, deadline, and a direct link to vote. Provider proof follows [Sign in](#sign-in) and [Identity return](#identity-return). [Duplicate recovery scope](#identity-and-membership-projections)

The Platfolio link starts in Sign-in methods and opens the focused proof screen. A failed connection can show an inline message. A verified duplicate-account conflict opens the focused retry state with its recovery steps. On wide screens, unlink the second Platfolio method from the inline confirmation or open its focused review with **Review details**. Compact screens go straight to the focused review. Both confirmations use the same protected unlink action.

**Review sign-in protection** opens the focused recovery guidance when Platfolio is the only method. **Overview** returns to the normal membership and sign-in controls from that view or from a completed link or unlink.

The overview shows the verified organization and exact closing time in the ballot priority, and **Progress updates** in Notice preferences. The focused sign-in views label the method used for the current session **In use**. The inline link error provides **Get help with account access**, and the verified duplicate-account conflict includes the **Verify Fractal Synapse** recovery action.

**Manage sign-in details** opens `/work/account?profile=1` for a member using the bundled identity. The focused view keeps the Account tabs. Members save usernames directly, verify a new email address with one code, and save a matching new password with strength feedback. Email and password changes use a recent cooperative sign-in or return to the editor after verifying the same account. The five operations are private to the member’s bundled browser session. [Approved states and workflow](account-settings-simplification-review.md)

The overview fixture signs in with Teamseed and verifies the second Platfolio method. Customer, Supplier, and Employee memberships appear together. The ballot snapshot gives this participant a Supplier seat. The investor variant adds an active individual Investor membership after the ballot opens.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/me`](openapi.yaml#L523) · `getSession` | Browser only |
| [`GET /api/v1/account/sign-in-details`](openapi.yaml#L583) · `getAccountSignInDetails` | Browser only |
| [`PATCH /api/v1/account/sign-in-details`](openapi.yaml#L610) · `saveAccountSignInDetails` | Browser only |
| [`POST /api/v1/account/sign-in-details/reauthenticate`](openapi.yaml#L650) · `reauthenticateAccountSignInDetails` | Browser only |
| [`POST /api/v1/account/sign-in-changes`](openapi.yaml#L690) · `beginAccountSignInChange` | Browser only |
| [`POST /api/v1/account/sign-in-changes/{changeId}/confirm`](openapi.yaml#L732) · `confirmAccountSignInChange` | Browser only |
| [`POST /api/v1/account/identity-links`](openapi.yaml#L776) · `beginIdentityLink` | Browser only |
| [`POST /api/v1/account/identity-links/{identityId}/unlink`](openapi.yaml#L810) · `unlinkIdentity` | Browser only |
| [`POST /api/v1/account/identity-recoveries/{recoveryId}/proof`](openapi.yaml#L837) · `beginIdentityRecoveryProof` | Browser only |
| [`GET /api/v1/account/notice-preferences`](openapi.yaml#L1174) · `getNoticePreferences` | Browser only |
| [`PUT /api/v1/account/notice-preferences`](openapi.yaml#L1194) · `saveNoticePreferences` | Browser only |
| [`GET /api/v1/work`](openapi.yaml#L1024) · `getWorkHome` | Browser only |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2364) · `getBallot` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/account/index.png) | [Mobile](mockups/work/account/mobile.png) |
| Investor active | [Desktop](mockups/work/account/investor-active.png) | — |
| Last sign in protected | [Desktop](mockups/work/account/last-sign-in-protected.png) | [Mobile](mockups/work/account/last-sign-in-protected-mobile.png) |
| Link conflict | [Desktop](mockups/work/account/link-conflict.png) | — |
| Link Platfolio | [Desktop](mockups/work/account/link-platfolio.png) | — |
| Link Platfolio proof | [Desktop](mockups/work/account/link-platfolio-proof.png) | [Mobile](mockups/work/account/link-platfolio-proof-mobile.png) |
| Platfolio link complete | [Desktop](mockups/work/account/platfolio-link-complete.png) | [Mobile](mockups/work/account/platfolio-link-complete-mobile.png) |
| Platfolio link conflict | [Desktop](mockups/work/account/platfolio-link-conflict.png) | [Mobile](mockups/work/account/platfolio-link-conflict-mobile.png) |
| Platfolio unlinked | [Desktop](mockups/work/account/platfolio-unlinked.png) | [Mobile](mockups/work/account/platfolio-unlinked-mobile.png) |
| Preferences saved | [Desktop](mockups/work/account/preferences-saved.png) | — |
| Unlink Platfolio | [Desktop](mockups/work/account/unlink-platfolio.png) | — |
| Unlink Platfolio review | [Desktop](mockups/work/account/unlink-platfolio-review.png) | [Mobile](mockups/work/account/unlink-platfolio-review-mobile.png) |
| Account Overview with entry under Sign-in methods | [Desktop](mockups/work/account/sign-in-details/desktop.png) | [Mobile](mockups/work/account/sign-in-details/mobile.png) |
| Sign-in details reached from Overview | [Desktop](mockups/work/account/sign-in-details/settings-desktop.png) | [Mobile](mockups/work/account/sign-in-details/settings-mobile.png) |
| Direct username save | [Desktop](mockups/work/account/sign-in-details/simplified/username-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/username-mobile.png) |
| Proposed new email address | [Desktop](mockups/work/account/sign-in-details/simplified/email-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/email-mobile.png) |
| Verify the new inbox | [Desktop](mockups/work/account/sign-in-details/simplified/verify-email-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/verify-email-mobile.png) |
| Expired email code and resend | [Desktop](mockups/work/account/sign-in-details/simplified/expired-code-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/expired-code-mobile.png) |
| Empty password form | [Desktop](mockups/work/account/sign-in-details/simplified/password-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/password-mobile.png) |
| Strong password and matching confirmation | [Desktop](mockups/work/account/sign-in-details/simplified/password-strong-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/password-strong-mobile.png) |
| Password confirmation mismatch | [Desktop](mockups/work/account/sign-in-details/simplified/password-mismatch-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/password-mismatch-mobile.png) |
| Older sign-in requires verification | [Desktop](mockups/work/account/sign-in-details/simplified/verify-sign-in-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/verify-sign-in-mobile.png) |
| Sign-in details unavailable with a retry | [Desktop](mockups/work/account/sign-in-details/unavailable-desktop.png) | [Mobile](mockups/work/account/sign-in-details/unavailable-mobile.png) |
| Password save outcome unconfirmed with recovery | [Desktop](mockups/work/account/sign-in-details/uncertain-desktop.png) | [Mobile](mockups/work/account/sign-in-details/uncertain-mobile.png) |
| Saved email above the refreshed settings | [Desktop](mockups/work/account/sign-in-details/saved-desktop.png) | [Mobile](mockups/work/account/sign-in-details/saved-mobile.png) |
| Platfolio-only Overview | [Desktop](mockups/work/account/sign-in-details/external-desktop.png) | [Mobile](mockups/work/account/sign-in-details/external-mobile.png) |

#### notices

**Notices** · `/work/account/notices` · `participant` / `signed_in` · [Sitemap](sitemap.yaml#L289)

Show delivered notices under the participant's selected topics and current record access. Open the saved target directly and handle read status on the same row. [Notice preferences](#account) · [Delivery recovery](local-development.md#verify-notice-delivery-after-restart)

The visual gate opens a supplier ballot, sends a versioned agent draft to a human reviewer, and checks a participant with no unread notices. It verifies the saved links, inline read action, and header count. The approved references show the pinned candidate number and name the agent and its sponsor. The agent review reference includes Notice preferences and one unread notice, matching the read state of the displayed rows.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/account/notices`](openapi.yaml#L816) · `listNotices` | Browser only |
| [`POST /api/v1/account/notices/{noticeId}/read`](openapi.yaml#L840) · `markNoticeRead` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/account/notices/index.png) | [Mobile](mockups/work/account/notices/mobile.png) |
| Agent proposal review notice | [Desktop](mockups/work/account/notices/agent-proposal-review-notice.png) | [Mobile](mockups/work/account/notices/agent-proposal-review-notice-mobile.png) |
| No unread | [Desktop](mockups/work/account/notices/no-unread.png) | — |

#### invitations

**Invitations** · `/work/account/invitations` · `participant` / `signed_in` · [Sitemap](sitemap.yaml#L306)

Open the investor invitation list from [Account Membership](#membership-request). Each record opens its exact [invitation review](#invitation), and direct invitation links lead to the same review.

The visual gate renders the limited applicant workspace with pending, accepted organization, and expired invitations. It pins the example expiry dates and verifies the dates returned by the API, the exact review link, the compact menu, and the separate signed-in account that cannot read the invitation.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/account/invitations`](openapi.yaml#L570) · `listInvitations` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Invitations | [Desktop](mockups/work/account/invitations/index.png) | [Mobile](mockups/work/account/invitations/mobile.png) |
| No invitations | [Desktop](mockups/work/account/invitations/empty.png) | [Mobile](mockups/work/account/invitations/empty-mobile.png) |

Individual records open in [Review invitation](#invitation). Staff manage invitations in [Admin Memberships](#admin-memberships).

The Riverbend fixture uses the recipient’s account-only workspace. Notices remain available, Search requires workspace access, and the compact Menu has a 44 px target.

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Verified recipient · `mixed-managed-invitations` | [Desktop](split-mockups/phase-2/work/account/invitations/recipient-invitations.png) | [Mobile](split-mockups/phase-2/work/account/invitations/recipient-invitations-mobile.png) |

#### invitation

**Review invitation** · `/work/account/invitations/{invitationId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L316)

The verified recipient uses the exact invitation, with a separate [Account Membership](#membership-request) state after acceptance.

The visual gate uses the Maya Ortiz applicant fixture for the verified and expired cards. It confirms expiry and the one available acceptance action against the live record, verifies the return to Account, and checks that another signed-in account gets the hidden-record response.

The Riverbend fixture verifies acceptance and retry against the exact invitation. The accepted screen confirms receipt and links to Membership for the current outcome. A different verified account gets the same unavailable view as any hidden invitation and can switch accounts to reopen the exact address.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/account/invitations/{invitationId}`](openapi.yaml#L594) · `getInvitation` | Browser only |
| [`POST /api/v1/account/invitations/{invitationId}/accept`](openapi.yaml#L617) · `acceptInvitation` | Browser only |

**Mockups**

Fixture `/work/account/invitations/inv_maya_investor`

| State | Desktop | Mobile |
| --- | --- | --- |
| Expired investor invitation | [Desktop](mockups/work/account/invitations/inv_maya_investor/expired-investor-invitation.png) | [Mobile](mockups/work/account/invitations/inv_maya_investor/expired-investor-invitation-mobile.png) |
| Verified investor invitation | [Desktop](mockups/work/account/invitations/inv_maya_investor/verified-investor-invitation.png) | [Mobile](mockups/work/account/invitations/inv_maya_investor/verified-investor-invitation-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Verified recipient · `organization-invitation` | [Desktop](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-review.png) | [Mobile](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-review-mobile.png) |
| Verified recipient · `accepted-managed-invite` | [Desktop](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-accepted.png) | [Mobile](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-accepted-mobile.png) |
| Verified recipient · `expired-managed-invite` | [Desktop](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-expired.png) | [Mobile](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-expired-mobile.png) |
| Different verified account · `hidden-invite` | [Desktop](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-unavailable.png) | [Mobile](split-mockups/phase-2/work/account/invitations/inv_delivery_northline/invite-unavailable-mobile.png) |

#### membership-request

**Membership request** · `/work/account/membership` · `participant` / `signed_in` · [Sitemap](sitemap.yaml#L327)

The product labels this page **Membership**. It shows current roles and capacities, including Platfolio activity and investor status. Verified affiliations appear separately, and affected investors can open their exact member-facing outcome. [Source-managed membership scope](#identity-and-membership-projections).

The former representative’s affiliation card shows **View your vN vote receipt** when the browser session can still read the exact receipt and ballot. Authorized Platfolio totals use the same currency, level, and cutoff formatting as the current holding. [Private receipt reader](#vote-receipt) · [Representation workflow](workflows.md#review-membership-and-representation)

**View investor invitations** is available across Membership states. The admitted investor reference also shows **Read admission decision**. The default and organization-capacities references use the same layout and identify each capacity. A delayed sync shows the last verified activity, and a former representative sees the confirmed affiliation and when their authority ended.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/me`](openapi.yaml#L411) · `getSession` | Browser only |
| [`GET /api/v1/account/memberships/{membershipId}/outcomes/{outcomeId}`](openapi.yaml#L652) · `getMembershipOutcome` | Browser only |
| [`POST /api/v1/account/membership-requests`](openapi.yaml#L683) · `requestMembership` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/account/membership/index.png) | [Mobile](mockups/work/account/membership/mobile.png) |
| Activity checked | [Desktop](mockups/work/account/membership/activity-checked.png) | [Mobile](mockups/work/account/membership/activity-checked-mobile.png) |
| Activity sync delayed | [Desktop](mockups/work/account/membership/activity-sync-delayed.png) | [Mobile](mockups/work/account/membership/activity-sync-delayed-mobile.png) |
| First activity sync | [Desktop](mockups/work/account/membership/first-activity-sync.png) | [Mobile](mockups/work/account/membership/first-activity-sync-mobile.png) |
| Investor active | [Desktop](mockups/work/account/membership/investor-active.png) | [Mobile](mockups/work/account/membership/investor-active-mobile.png) |
| Investor admission active | [Desktop](mockups/work/account/membership/investor-admission-active.png) | [Mobile](mockups/work/account/membership/investor-admission-active-mobile.png) |
| Investor admission pending | [Desktop](mockups/work/account/membership/investor-admission-pending.png) | [Mobile](mockups/work/account/membership/investor-admission-pending-mobile.png) |
| Investor admission revoked | [Desktop](mockups/work/account/membership/investor-admission-revoked.png) | [Mobile](mockups/work/account/membership/investor-admission-revoked-mobile.png) |
| Organization capacities | [Desktop](mockups/work/account/membership/organization-capacities.png) | [Mobile](mockups/work/account/membership/organization-capacities-mobile.png) |
| Platfolio not linked | [Desktop](mockups/work/account/membership/platfolio-not-linked.png) | — |
| Platfolio syncing | [Desktop](mockups/work/account/membership/platfolio-syncing.png) | — |
| Representation changed | [Desktop](mockups/work/account/membership/representation-changed.png) | [Mobile](mockups/work/account/membership/representation-changed-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Verified applicant · `pending-managed-holding` | [Desktop](split-mockups/phase-2/work/account/membership/member-pending.png) | [Mobile](split-mockups/phase-2/work/account/membership/member-pending-mobile.png) |
| Organization representative · `admitted-managed-holding` | [Desktop](split-mockups/phase-2/work/account/membership/member-outcome.png) | [Mobile](split-mockups/phase-2/work/account/membership/member-outcome-mobile.png) |

The Riverbend states use the shared Account tabs and role-appropriate workspace header. The exact outcome offers **Back to membership** and **View invitations**. The fixture checks that affiliation alone leaves the outcome hidden, the exact outcome link resumes through Keycloak for an authorized representative, and the reader exposes the member-facing explanation and its saved time.

#### agent-grants

**Agent grants** · `/work/account/agents` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L718)

A sponsor searches for documents by name and reviews the selected scope before granting access. Saved grants show authorized names and links, with stored IDs available when the document is hidden. Latest tool results appear in [the connected client](#mcp-client), and a saved candidate opens in [proposal review](#proposal-review).

The local reference uses the registered `sponsored-drafter` agent. The form shows a searchable record picker, selected documents, and **More permissions**. The sponsor can open **View agent brief** after saving and **Revoke access** from the active handoff. Previous grants show recorded revocation times. The gate checks the copied endpoint against MCP discovery, verifies the exact grant, expiry, permissions and scope, and reopens the retained candidate review after revocation.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/agent-grants`](openapi.yaml#L3746) · `listAgentGrants` | Browser only |
| [`POST /api/v1/agent-grants`](openapi.yaml#L3769) · `createAgentGrant` | Browser only |
| [`POST /api/v1/agent-grants/{grantId}/revoke`](openapi.yaml#L3803) · `revokeAgentGrant` | Browser only |
| [`GET /api/v1/teams`](openapi.yaml#L738) · `listTeams` | Browser only |
| [`GET /api/v1/documents`](openapi.yaml#L918) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L176) |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L988) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L219) |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/account/agents/index.png) | [Mobile](mockups/work/account/agents/mobile.png) |
| Draft grant | [Desktop](mockups/work/account/agents/draft-grant.png) | [Mobile](mockups/work/account/agents/draft-grant-mobile.png) |
| Grant created | [Desktop](mockups/work/account/agents/grant-created.png) | — |
| Handoff grant active | [Desktop](mockups/work/account/agents/handoff-grant-active.png) | [Mobile](mockups/work/account/agents/handoff-grant-active-mobile.png) |
| Handoff grant history | [Desktop](mockups/work/account/agents/handoff-grant-history.png) | [Mobile](mockups/work/account/agents/handoff-grant-history-mobile.png) |
| Handoff revoke | [Desktop](mockups/work/account/agents/handoff-revoke.png) | [Mobile](mockups/work/account/agents/handoff-revoke-mobile.png) |
| New grant | [Desktop](mockups/work/account/agents/new-grant.png) | [Mobile](mockups/work/account/agents/new-grant-mobile.png) |
| Revoke grant | [Desktop](mockups/work/account/agents/revoke-grant.png) | — |
| Team scope | [Desktop](mockups/work/account/agents/team-scope.png) | — |

### Knowledge and authoring

[Knowledge](#knowledge) · [New document](#document-new) · [Official document](#document) · [Exact document edition](#document-version) · [Propose revision](#document-revision)

#### knowledge

**Knowledge** · `/work/knowledge` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L333)

The catalog, shelf filters, and draft views share this route. Scope options come from the participant’s authorized teams and remain selected during search and pagination. The [export bindings](#export-and-observation-bindings) also let readers reopen a saved preview and download its file here.

The visual gate exercises the default shelves, team and draft scopes, goal filters, and signed paging with a 63-document library. Strategy cards use title and ID order across pages. The workspace manifest’s Bylaws group links to its exact included edition.

The saved preview shows its recorded scope, cutoff, and filename. **Change scope** starts a fresh snapshot. A requested download shows **Markdown download requested** and can retry the same file. The agent snapshot shows approved editions and identifies the MCP channel.

The all-documents preview starts with the first exact edition in title order. The document chooser keeps prior selections while showing the current search matches and total selected. An unavailable snapshot offers a fresh export with the reader’s current access and uses the same message for hidden or missing snapshots.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/documents`](openapi.yaml#L918) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L176) |
| [`POST /api/v1/knowledge-exports`](openapi.yaml#L1150) · `createKnowledgeExport` | [`teamseed_export_knowledge`](mcp.yaml#L638) |
| [`GET /api/v1/knowledge-exports/{exportId}`](openapi.yaml#L1187) · `getKnowledgeExport` | [`teamseed://knowledge-exports/{exportId}`](mcp.yaml#L141) |
| [`GET /api/v1/knowledge-exports/{exportId}/file`](openapi.yaml#L1216) · `downloadKnowledgeExport` | — |
| [`GET /api/v1/teams`](openapi.yaml#L738) · `listTeams` | Browser only |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L988) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L219) → [Official document](#document) |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/index.png) | [Mobile](mockups/work/knowledge/mobile.png) |
| Agent export snapshot | [Desktop](mockups/work/knowledge/agent-export-snapshot.png) | [Mobile](mockups/work/knowledge/agent-export-snapshot-mobile.png) |
| Choose documents | [Desktop](mockups/work/knowledge/choose-documents.png) | [Mobile](mockups/work/knowledge/choose-documents-mobile.png) |
| Download interrupted | [Desktop](mockups/work/knowledge/download-interrupted.png) | [Mobile](mockups/work/knowledge/download-interrupted-mobile.png) |
| Download started | [Desktop](mockups/work/knowledge/download-started.png) | [Mobile](mockups/work/knowledge/download-started-mobile.png) |
| Drafts | [Desktop](mockups/work/knowledge/drafts.png) | [Mobile](mockups/work/knowledge/drafts-mobile.png) |
| Earlier snapshot | [Desktop](mockups/work/knowledge/earlier-snapshot.png) | [Mobile](mockups/work/knowledge/earlier-snapshot-mobile.png) |
| Export | [Desktop](mockups/work/knowledge/export.png) | [Mobile](mockups/work/knowledge/export-mobile.png) |
| Export supplier onboarding | [Desktop](mockups/work/knowledge/export-supplier-onboarding.png) | [Mobile](mockups/work/knowledge/export-supplier-onboarding-mobile.png) |
| Large library | [Desktop](mockups/work/knowledge/large-library.png) | [Mobile](mockups/work/knowledge/large-library-mobile.png) |
| Operations | [Desktop](mockups/work/knowledge/operations.png) | [Mobile](mockups/work/knowledge/operations-mobile.png) |
| Selected documents preview | [Desktop](mockups/work/knowledge/selected-documents-preview.png) | [Mobile](mockups/work/knowledge/selected-documents-preview-mobile.png) |
| Snapshot access changed | [Desktop](mockups/work/knowledge/snapshot-access-changed.png) | [Mobile](mockups/work/knowledge/snapshot-access-changed-mobile.png) |
| Snapshot after public withdrawal | [Desktop](mockups/work/knowledge/snapshot-after-public-withdrawal.png) | [Mobile](mockups/work/knowledge/snapshot-after-public-withdrawal-mobile.png) |
| Snapshot before effective | [Desktop](mockups/work/knowledge/snapshot-before-effective.png) | [Mobile](mockups/work/knowledge/snapshot-before-effective-mobile.png) |
| Snapshot before publication | [Desktop](mockups/work/knowledge/snapshot-before-publication.png) | [Mobile](mockups/work/knowledge/snapshot-before-publication-mobile.png) |
| Strategies | [Desktop](mockups/work/knowledge/strategies.png) | [Mobile](mockups/work/knowledge/strategies-mobile.png) |
| Strategies by goal | [Desktop](mockups/work/knowledge/strategies-by-goal.png) | [Mobile](mockups/work/knowledge/strategies-by-goal-mobile.png) |
| Strategies page 2 | [Desktop](mockups/work/knowledge/strategies-page-2.png) | [Mobile](mockups/work/knowledge/strategies-page-2-mobile.png) |

#### knowledge-xml

**Knowledge XML export** · `/work/knowledge/exports`

Create an authorized Current edition series, reopen its exact history, and copy the stable XML link. [Approved contract](openapi.yaml) · [XML review](knowledge-xml-review.md)

**Current edition workspace**

Riverbend workspace. Taylor Reed has ordinary knowledge export and all five sample editions are readable. The access-changed state revokes access to one included edition after saving. The approved workspace PNGs use the authorized navigation, separate series URLs, and exact snapshot IDs. [Workspace reference renderer](knowledge-xml-mockups/render-workspace.mts)

| State and interaction | Desktop | Mobile |
| --- | --- | --- |
| Open Export from Knowledge with the menu focused. | [Desktop](knowledge-xml-mockups/selector-desktop.png) | [Mobile](knowledge-xml-mockups/selector-mobile.png) |
| Choose Current edition and preview all exportable documents. | [Desktop](knowledge-xml-mockups/current-all-desktop.png) | [Mobile](knowledge-xml-mockups/current-all-mobile.png) |
| Open Change scope and select Riverbend bylaws and Reliable local service. | [Desktop](knowledge-xml-mockups/current-scope-desktop.png) | [Mobile](knowledge-xml-mockups/current-scope-mobile.png) |
| Create a separate link for the two selected documents. | [Desktop](knowledge-xml-mockups/current-selected-desktop.png) | [Mobile](knowledge-xml-mockups/current-selected-mobile.png) |
| Copy the stable link and verify the clipboard and confirmation. | [Desktop](knowledge-xml-mockups/current-copied-desktop.png) | [Mobile](knowledge-xml-mockups/current-copied-mobile.png) |
| Activate the next strategy edition and reopen the stable preview. | [Desktop](knowledge-xml-mockups/current-newer-desktop.png) | [Mobile](knowledge-xml-mockups/current-newer-mobile.png) |
| Open Export history and select the December 13 cutoff. | [Desktop](knowledge-xml-mockups/current-history-desktop.png) | [Mobile](knowledge-xml-mockups/current-history-mobile.png) |
| Open the December 13 snapshot after the December 14 snapshot becomes current. | [Desktop](knowledge-xml-mockups/current-exact-desktop.png) | [Mobile](knowledge-xml-mockups/current-exact-mobile.png) |
| Interrupt the browser transfer and open the retry state for the same bytes. | [Desktop](knowledge-xml-mockups/current-interrupted-desktop.png) | [Mobile](knowledge-xml-mockups/current-interrupted-mobile.png) |
| Reopen the December 13 snapshot after the reader loses access to one edition. | [Desktop](knowledge-xml-mockups/current-denied-desktop.png) | [Mobile](knowledge-xml-mockups/current-denied-mobile.png) |

#### knowledge-xml-admin

**Knowledge backups and templates** · `/work/admin/knowledge-exports`

Manage private template revisions and their public releases. Open workspace backup status with the approved backup authority. [Approved contract](openapi.yaml) · [XML review](knowledge-xml-review.md)

**Historical knowledge administration**

Riverbend workspace. Taylor has separate workspace backup read and create authority. The retained head uses the December 13, 2026 cutoff at 10:30 a.m. ET. The denied state uses an ordinary knowledge exporter without administrative or backup authority.

| State and interaction | Desktop | Mobile |
| --- | --- | --- |
| Open Historical knowledge before creating the first backup. | [Desktop](knowledge-xml-mockups/backup-empty-desktop.png) | [Mobile](knowledge-xml-mockups/backup-empty-mobile.png) |
| Submit an authorized backup request and pause at queued. | [Desktop](knowledge-xml-mockups/backup-queued-desktop.png) | [Mobile](knowledge-xml-mockups/backup-queued-mobile.png) |
| Start the worker while the stable link still serves the exact saved snapshot. | [Desktop](knowledge-xml-mockups/backup-creating-desktop.png) | [Mobile](knowledge-xml-mockups/backup-creating-mobile.png) |
| Open the completed snapshot and verify that Copy XML link uses the stable series URL. | [Desktop](knowledge-xml-mockups/backup-ready-desktop.png) | [Mobile](knowledge-xml-mockups/backup-ready-mobile.png) |
| Fail the new request and verify its requested time and the retained head. | [Desktop](knowledge-xml-mockups/backup-failed-desktop.png) | [Mobile](knowledge-xml-mockups/backup-failed-mobile.png) |
| Retry with a new intent and verify the queued request and retained head. | [Desktop](knowledge-xml-mockups/backup-retry-desktop.png) | [Mobile](knowledge-xml-mockups/backup-retry-mobile.png) |
| Choose Historical knowledge as an ordinary exporter. | [Desktop](knowledge-xml-mockups/backup-denied-desktop.png) | [Mobile](knowledge-xml-mockups/backup-denied-mobile.png) |

**Template authoring and publication**

Riverbend workspace. Taylor Reed has template and publication authority. The template draws from Bylaws Edition 3 and Voting policy Edition 2. Administration lists the retained chambers and admission clauses by chamber name. The setup review and imported draft preserve the released file order. [Template audit fixture and verification](knowledge-xml-review.md#cooperative-template-visual-review)

| State and interaction | Desktop | Mobile |
| --- | --- | --- |
| Open Template before creating the first reusable package. | [Desktop](knowledge-xml-mockups/template-empty-desktop.png) | [Mobile](knowledge-xml-mockups/template-empty-mobile.png) |
| Select the two exact source editions and the three chambers, then save the private template. | [Desktop](knowledge-xml-mockups/template-create-desktop.png) | [Mobile](knowledge-xml-mockups/template-create-mobile.png) |
| Open private Revision 1 and verify the authenticated XML address. | [Desktop](knowledge-xml-mockups/template-private-desktop.png) | [Mobile](knowledge-xml-mockups/template-private-mobile.png) |
| Expand linked admission clauses and verify source keys. | [Desktop](knowledge-xml-mockups/template-dependencies-desktop.png) | [Mobile](knowledge-xml-mockups/template-dependencies-mobile.png) |
| Edit the portable text of § 2.2 and keep its clause identity. | [Desktop](knowledge-xml-mockups/template-edit-desktop.png) | [Mobile](knowledge-xml-mockups/template-edit-mobile.png) |
| Review the staged public projection of Revision 2. | [Desktop](knowledge-xml-mockups/template-confirm-desktop.png) | [Mobile](knowledge-xml-mockups/template-confirm-mobile.png) |
| Publish the exact reviewed projection and copy its public address. | [Desktop](knowledge-xml-mockups/template-published-desktop.png) | [Mobile](knowledge-xml-mockups/template-published-mobile.png) |
| Withdraw the public release and reopen the private template. | [Desktop](knowledge-xml-mockups/template-withdrawn-desktop.png) | [Mobile](knowledge-xml-mockups/template-withdrawn-mobile.png) |

#### document-new

**New document** · `/work/knowledge/new` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L352)

An author can save a draft or send the first edition for review from this route. Optional governing or supporting books are pinned to the visible exact edition selected by the author.

The visual gate uses the employee-author role for the empty form and filled supplier checklist. The wide case submits the checklist for review and confirms the exact v1 candidate and its pinned strategy link through the API. The compact case saves the draft and opens its exact edition. An operator can open the form. Participants without authoring capability receive a 404.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/documents`](openapi.yaml#L918) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L176) → [Knowledge](#knowledge) |
| [`POST /api/v1/documents`](openapi.yaml#L953) · `createDocument` | [`teamseed_draft_document`](mcp.yaml#L671) |
| [`POST /api/v1/documents/{documentId}/versions`](openapi.yaml#L1043) · `createDocumentVersion` | [`teamseed_draft_version`](mcp.yaml#L710) → [Propose revision](#document-revision) |
| [`POST /api/v1/proposals`](openapi.yaml#L1275) · `createProposal` | [`teamseed_draft_proposal`](mcp.yaml#L758) → [Review proposal](#proposal-review) |
| [`POST /api/v1/proposals/{proposalId}/review`](openapi.yaml#L1438) · `sendProposalForReview` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/new/index.png) | [Mobile](mockups/work/knowledge/new/mobile.png) |
| Supplier application checklist | [Desktop](mockups/work/knowledge/new/supplier-application-checklist.png) | [Mobile](mockups/work/knowledge/new/supplier-application-checklist-mobile.png) |

#### document

**Official document** · `/work/knowledge/{documentId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L363)

The route covers the edition in force, version history, visible relationships, and the goal’s Updates view with exact report links. Strategy targets show the authorized measure name and unit alongside the saved value. [Reporting scope](#progress-reporting-and-actions).

The strategy reader and Versions tab verify the open ballot against the proposal’s exact candidate before displaying voting status. The reader keeps **View ballot**, the approved measure targets, and the related goal visible. Version history links to the recorded adoption decision when it exists.

The goal reader includes **Versions**, **Copy citation**, and a collapsed **Goal text** disclosure. The Updates references show one report recorded through the API and one through MCP. The visual gate checks each channel and exact edition link, verifies the measure evidence link, and follows the exact update citation.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L988) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L219) |
| [`GET /api/v1/documents/{documentId}/versions`](openapi.yaml#L1018) · `listDocumentVersions` | [`teamseed_list_document_versions`](mcp.yaml#L250) |
| [`GET /api/v1/proposals`](openapi.yaml#L1249) · `listProposals` | [`teamseed_list_proposals`](mcp.yaml#L345) |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2053) · `getBallot` | Browser only |
| [`GET /api/v1/measures`](openapi.yaml#L2570) · `listMeasures` | — |
| [`POST /api/v1/publication-previews`](openapi.yaml#L2393) · `createPublicationPreview` | Browser only |
| [`GET /api/v1/progress/updates`](openapi.yaml#L2772) · `listProgressUpdates` | [`teamseed_list_progress_updates`](mcp.yaml#L1052) → [Progress](#progress) |
| [`GET /api/v1/documents/{documentId}/progress-updates/{updateId}`](openapi.yaml#L2842) · `getProgressUpdate` | [`teamseed://documents/{documentId}/progress-updates/{updateId}`](mcp.yaml#L159) → [Progress](#progress) |

**Mockups**

Fixture `/work/knowledge/doc_improve_supplier_participation`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/doc_improve_supplier_participation/index.png) | [Mobile](mockups/work/knowledge/doc_improve_supplier_participation/mobile.png) |
| Updates | [Desktop](mockups/work/knowledge/doc_improve_supplier_participation/updates.png) | [Mobile](mockups/work/knowledge/doc_improve_supplier_participation/updates-mobile.png) |

Fixture `/work/knowledge/doc_supplier_onboarding`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/index.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/mobile.png) |
| Versions | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions-mobile.png) |
| Versions after adoption | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions-after-adoption.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions-after-adoption-mobile.png) |

#### document-version

**Document edition** · `/work/knowledge/{documentId}/versions/{versionId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L395)

Exact citations, version comparisons, and approved public preview entry use this route. The Updates view filters reports to this edition of a goal or strategy. The effective-strategy export shortcut opens the [workspace export preview](#knowledge-export) with that document selected.

The reader distinguishes the edition in force from the first effective edition that replaced the one on screen. The historical v3 and current v4 Supplier onboarding references show **Updates** and **Changes** for that exact edition, its saved measure target, and its linked goal. The saved v5 candidate shows **Copy citation**, its own target, and its linked goal. The gate verifies the links and copies the candidate's exact citation at both widths.

The Supplier onboarding references use the shared XML Export menu. The historical, current, and candidate readers show Document editions help beside the citation. The comparison and sponsor fixtures preserve their authorized record links and use the same workspace header.

The policy reader states the inclusive thresholds and opens the full approved text. The [voting policy reader](voting-policy-reader-review.md) separates the ordinary, chamber, and amendment rules. The comparison shows computed changes to the wording and structured targets. The gate checks the replacement date, all six affected sections, the exact adoption decision, and the option to select an earlier authorized base.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1403) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L314) · [`teamseed://documents/{documentId}/versions/{versionId}`](mcp.yaml#L123) |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L1296) · `getDocument` for current-edition context | [`teamseed_get_document`](mcp.yaml#L251) |
| [`GET /api/v1/documents/{documentId}/versions`](openapi.yaml#L1326) · `listDocumentVersions` for the comparison selector | [`teamseed_list_document_versions`](mcp.yaml#L282) |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}/comparison`](openapi.yaml#L1429) · `compareDocumentVersions` | [`teamseed_compare_versions`](mcp.yaml#L345) |
| [`GET /api/v1/measures`](openapi.yaml#L2885) · `listMeasures` | — |
| [`POST /api/v1/publication-previews`](openapi.yaml#L2708) · `createPublicationPreview` | Browser only |
| [`GET /api/v1/proposals`](openapi.yaml#L1557) · `listProposals` | [`teamseed_list_proposals`](mcp.yaml#L377) → [Proposals](#proposals) |
| [`GET /api/v1/progress/updates`](openapi.yaml#L3307) · `listProgressUpdates` | [`teamseed_list_progress_updates`](mcp.yaml#L1186) → [Progress](#progress) |
| [`GET /api/v1/documents/{documentId}/progress-updates/{updateId}`](openapi.yaml#L3386) · `getProgressUpdate` | [`teamseed://documents/{documentId}/progress-updates/{updateId}`](mcp.yaml#L159) → [Progress](#progress) |

**Mockups**

Seeded Fractal Synapse operator · `/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1`

| State | Desktop | Mobile |
| --- | --- | --- |
| Weighted policy · Four saved chamber shares | [Desktop](mockups/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/index.png) | [Mobile](mockups/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/mobile.png) |

Retained Draft 4 Fractal Synapse founding administrator · exact approved policy linked from the private founding receipt. [Fixture and strict gate](voting-policy-reader-review.md#approved-visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Founding consent · All disclosures closed | [Desktop](mockups/work/knowledge/founding-voting-policy/consent-desktop.png) | [Mobile](mockups/work/knowledge/founding-voting-policy/consent-mobile.png) |
| Founding consent · Employee details, Bylaw amendments, and Full document open | [Desktop](mockups/work/knowledge/founding-voting-policy/details-desktop.png) | [Mobile](mockups/work/knowledge/founding-voting-policy/details-mobile.png) |

Fixture `/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3/index.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3/mobile.png) |

Fixture `/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/index.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/mobile.png) |
| Comparison | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/comparison.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/comparison-mobile.png) |

Fixture `/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5`

| State | Desktop | Mobile |
| --- | --- | --- |
| Candidate reader | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/candidate-reader.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/candidate-reader-mobile.png) |
| Private agent draft · recorded sponsor · **Propose this draft** | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/sponsor-draft-desktop.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/sponsor-draft-mobile.png) |

The sponsored fixture has governing v4 and a private v5 with a recorded sponsor and no proposal. At 1440 × 900 and 390 × 844, check the saved wording, the exact comparison link, and **Propose this draft**. After creation, the browser-only handoff points to **Open proposal** when that exact review is authorized. The MCP result keeps its existing fields. [Draft and help acceptance](governance-workflow-review.md#sponsor-handoff)

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Authorized member · `policy-edition-after-rename` | [Desktop](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_2/policy-exact.png) | [Mobile](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_2/policy-exact-mobile.png) |

#### document-revision

**Propose revision** · `/work/knowledge/{documentId}/revise` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L411)

The strategy and cooperative voting-policy editors use the same route pattern. A revision saves candidate content, including structured strategy target changes, before handoff. The author can reopen the private wording by `draftVersionId` and the recorded handoff by adding `proposalId`. These reads never repeat the write.

For a saved edition, the authorized author or sponsor can choose **Propose this draft**. The handoff uses `getDocumentVersion` with the saved edition ID and follows the returned authorization. Add a title and rationale, compare against the pinned base, and choose **Send for review**. The browser calls `createProposal` with `reuseCandidateProposal` followed by `sendProposalForReview` for a new private proposal. An existing proposal opens at its exact review. Leaving the form preserves the saved draft.

| Saved draft handoff fixture | Desktop | Mobile |
| --- | --- | --- |
| Recorded sponsor · Supplier onboarding v5 against governing v4 · enter rationale without submitting | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/sponsor-handoff-desktop.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/sponsor-handoff-mobile.png) |

When the governing base changes, the recovery screen shows the original base, the edition in force, and the author’s wording side by side on wide screens. A saved draft links to its exact private edition. **Compare official** opens the edition in force against the original base in the [exact edition reader](#document-version).

Starting from the new base carries forward deliberate changes to a measure’s amount or comparison rule and inherits fields the author left alone. The recovery check verifies that the saved wording and target both agree with the new edition while the author’s unrelated wording survives.

The policy editor shows the current policy citation and the proposed rule, with separate panels for the decision rule, participation and disclosure, and chamber rules. Relative chamber weights determine the resulting shares, which the editor displays separately. Switching between weighted shares and chamber consent keeps the in-session settings for both methods. **Policy document text** opens the section editor, and **Test draft with sample votes** evaluates either decision rule in the sandbox. **Send for review** saves the exact edition and opens its review handoff. The policy in force still governs the amendment ballot.

In the retained editor, **Bylaw amendments** appears in **Participation and disclosure** in both ordinary voting modes. In the focused editor it appears under **Voting settings**. The six approved replacements cover those retained voting modes at both widths and the sponsor handoff at both widths. The earlier PNGs were superseded at the existing reference paths. The revision gate checks 18 retained states and four Riverbend states. [Expanded amendment controls](#approved-amendment-mockups)

The policy editor identifies the governing version while the amendment is unsaved. The sandbox shares the signed-in workspace navigation, uses **Test draft rules** for unsaved amendments, and includes **Edit sample votes**. The editor displays a candidate edition number once the draft has been saved.

The Riverbend editor puts the working controls in **Draft voting rules** and the resulting shares or required chambers in **Chambers in this draft**. **Add active chamber** offers active chambers absent from the draft, and **Chamber to edit** selects an included chamber. **Voting settings**, **Selected chamber settings**, **Sections and document details**, and **Review handoff** expand where needed. The shared navigation marks Knowledge and shows **Voting policy** as the return link for operators who can read policy administration.

For a goal revision, the comparison shows the original and proposed success criteria and links each primary parent to its exact edition. The gate saves the draft and verifies that its criterion and objective edition match the preview.

The strategy gate opens the target editor from the linked value in the wording with both pointer and keyboard, checks the link to the measure, applies the target, and builds the six-section revision through the section controls. Before saving, the comparison shows the computed wording changes, the governing edition link, and the exact before-and-after target with a link to the measure in the affected section. The gate checks navigation from the desktop and compact outlines. A separate check changes the comparison rule at the same numeric target, verifies both rules in the comparison, and confirms the wording stays unchanged. The gate verifies the submitted candidate and reopens the saved review handoff. The stale-base case saves v5 against v3, then reopens it after v4 takes effect and verifies a new draft based on v4.

The linked editor focuses the target amount on open and returns focus to the value in the wording on cancel or apply. Enter in the amount field applies a valid edit to the in-session draft.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L1296) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L251) → [Official document](#document) |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1403) · `getDocumentVersion` | [`teamseed://documents/{documentId}/versions/{versionId}`](mcp.yaml#L131) → [Exact document edition](#document-version) |
| [`GET /api/v1/proposals/{proposalId}`](openapi.yaml#L1649) · `getProposal` | [`teamseed_get_proposal`](mcp.yaml#L409) → [Proposal](#proposal) |
| [`GET /api/v1/documents`](openapi.yaml#L1226) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L208) → [Knowledge](#knowledge) |
| [`GET /api/v1/measures`](openapi.yaml#L2885) · `listMeasures` | — |
| [`POST /api/v1/documents/{documentId}/versions`](openapi.yaml#L1351) · `createDocumentVersion` | [`teamseed_draft_version`](mcp.yaml#L742) |
| [`POST /api/v1/proposals`](openapi.yaml#L1583) · `createProposal` | [`teamseed_draft_proposal`](mcp.yaml#L790) → [Review proposal](#proposal-review) |
| [`POST /api/v1/proposals/{proposalId}/review`](openapi.yaml#L1746) · `sendProposalForReview` | Browser only |
| [`GET /api/v1/measures/{measureId}/observations/{observationId}`](openapi.yaml#L3057) · `getObservation` | [`teamseed://measures/{measureId}/observations/{observationId}`](mcp.yaml#L158) → [Measure](#measure) |
| [`POST /api/v1/voting-policy-evaluations`](openapi.yaml#L2306) · `evaluateVotingPolicy` | Browser only |
| [`GET /api/v1/chambers`](openapi.yaml#L2205) · `listChambers` | Browser only |

**Mockups**

Fixture `/work/knowledge/doc_cooperative_voting_policy/revise`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/doc_cooperative_voting_policy/revise/index.png) | [Mobile](mockups/work/knowledge/doc_cooperative_voting_policy/revise/mobile.png) |
| Chamber consent | [Desktop](mockups/work/knowledge/doc_cooperative_voting_policy/revise/chamber-consent.png) | [Mobile](mockups/work/knowledge/doc_cooperative_voting_policy/revise/chamber-consent-mobile.png) |
| Sample test | [Desktop](mockups/work/knowledge/doc_cooperative_voting_policy/revise/sample-test.png) | [Mobile](mockups/work/knowledge/doc_cooperative_voting_policy/revise/sample-test-mobile.png) |

Fixture `/work/knowledge/doc_supplier_onboarding/revise`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/index.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/mobile.png) |
| Comparison | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/comparison.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/comparison-mobile.png) |
| Edit target | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/edit-target.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/edit-target-mobile.png) |
| In review | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/in-review.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/in-review-mobile.png) |
| Stale base | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/stale-base.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/stale-base-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Policy editor · `five-weighted-chambers` | [Desktop](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/revise/policy-weighted.png) | [Mobile](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/revise/policy-weighted-mobile.png) |
| Policy editor · `five-consent-chambers` | [Desktop](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/revise/policy-consent.png) | [Mobile](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/revise/policy-consent-mobile.png) |

### Governance pages

[Governance](#governance) · [Proposals](#proposals) · [Proposal](#proposal) · [Proposal review](#proposal-review) · [Ballots](#ballots) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) · [Decisions](#decisions) · [Decision detail](#decision) · [Chambers](#chambers) · [Chamber detail](#chamber)

#### governance

**Governance** · `/work/governance` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L411)

The mockups prioritize eligible ballots, then proposals and decisions. The discussion rows use the authorized document type and exact candidate number returned by the proposal list.

The browser acceptance scenario opens the supplier onboarding v4 ballot with a frozen Supplier capacity. It then adds Avery’s other active capacities so **Your chambers** lists all four chambers while the ballot still permits one Supplier vote. The scenario checks the proposal and adoption links and confirms that voting replaces **Review ballot** with the exact **View vote receipt** link at both reference widths.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/proposals`](openapi.yaml#L1249) · `listProposals` | [`teamseed_list_proposals`](mcp.yaml#L345) → [Proposals](#proposals) |
| [`GET /api/v1/ballots`](openapi.yaml#L2028) · `listBallots` | Browser only |
| [`GET /api/v1/decisions`](openapi.yaml#L2281) · `listDecisions` | [`teamseed_list_decisions`](mcp.yaml#L577) → [Decisions](#decisions) |
| [`GET /api/v1/chambers`](openapi.yaml#L1897) · `listChambers` | Browser only |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2053) · `getBallot` | Browser only |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1095) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L282) → [Document edition](#document-version) · [`teamseed://documents/{documentId}/versions/{versionId}`](mcp.yaml#L123) → [Document edition](#document-version) |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/index.png) | [Mobile](mockups/work/governance/mobile.png) |
| Vote received | [Desktop](mockups/work/governance/vote-received.png) | [Mobile](mockups/work/governance/vote-received-mobile.png) |

#### proposals

**Proposals** · `/work/governance/proposals` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L418)

Rows show the authorized exact candidate, submitter, ballot close or decision date when available. The named document picker and stage filter reset pagination when changed.

The list requests eight records per page. The visual gate checks Avery’s own draft on page one, the next eight archived records, and the cursor reset when stage or document changes. It verifies that Jordan can open the exact submitted candidate from **Review proposal** and reach **Administration** from the workspace navigation. An unrelated supplier cannot see the submission.

The list and detail show **Voting** while a ballot is scheduled, open, or awaiting finalization. **Review ballot** opens the exact ballot, where the member can see its current status. The gate checks the same stage label for both scheduled and open ballots.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/proposals`](openapi.yaml#L1249) · `listProposals` | [`teamseed_list_proposals`](mcp.yaml#L345) |
| [`GET /api/v1/proposals/document-options`](openapi.yaml#L1307) · `listProposalDocumentOptions` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/proposals/index.png) | [Mobile](mockups/work/governance/proposals/mobile.png) |
| In review | [Desktop](mockups/work/governance/proposals/in-review.png) | [Mobile](mockups/work/governance/proposals/in-review-mobile.png) |
| Page 2 | [Desktop](mockups/work/governance/proposals/page-2.png) | [Mobile](mockups/work/governance/proposals/page-2-mobile.png) |

#### proposal

**Proposal** · `/work/governance/proposals/{proposalId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L447)

Comparison, full text, arguments, earlier discussion, and moderation are views of one proposal route. The candidate header shows its authorized ballot close. The stance counts preserve the current search and passage across both sides and pages. Readers see registered names when disclosed on the exact argument, revision, or comment. After a candidate replaces one already in deliberation, the overview can compare it with the governing edition or the preceding candidate. The earlier discussion and its exact argument revisions stay available to authorized readers. [Discussion scope](#discussion-and-moderation).

The browser scenarios open an independent supplier onboarding ballot and deliberate on the exact candidate wording. They exercise the comparison and its leading arguments, the full reader, opposing stance links, modal focus and scroll restoration, and visibility changes. Argument cards excerpt the saved wording. Search shows a result count and a clear link, and a side with no matches shows its own empty state. Browser and MCP checks search by a disclosed author name. A name withheld after restriction stays out of name search. Selecting wording in the full reader offers both stances beside the passage and opens an argument composer with the pinned edition and quote. Section numbers stay outside the saved quote. In the argument reader, the selection action opens a comment for the exact revision. Both have a manual passage selector.

Authorized moderators open the visibility form from the reader header, including when the argument is outside the current search results. Their ranked list retains the restricted argument with its author label withheld. The member ranking excludes it. After a visibility change, the reader refreshes its byline and comment attribution and discards previously opened replies. The gate reopens those replies and checks the restricted author labels. When an exact argument opens outside the current filters, closing the reader returns focus to the Arguments heading and preserves the filters. The confirmation shows the returned recording time and links to the argument’s authorized audit history.

The proposal header uses **Voting** for the proposal stage. The leading arguments show **Deliberation is closed for this candidate.** after deliberation closes. The candidate toolbar links to **Candidate history**. The overview computes changes from the two exact editions and shows a linked measure’s old and new targets within the affected section. The proposal rationale appears above the comparison. A target change that cannot be placed in one section appears with the governing data above the text comparison.

On wide screens the comparison shows a persistent section outline. On compact screens **Jump to a section** closes after the reader chooses a section and moves keyboard focus to the changed wording. The v5 references show the changed target against the governing edition. The comparison against v4 shows only the wording differences because the target carried forward unchanged.

**Full document** opens the numbered candidate wording and its contents. Members can select the candidate text directly, use **Choose a passage**, or open **Read and select from governing base** to cite the exact governing edition. The gate opens **Changes only** from the full document and verifies the exact base and candidate links and the structured target change.

**Argue for**, **Argue against**, and a passage selection open the same composer above the argument list. The composer identifies the candidate and the member posting. A passage also shows its exact document edition and section. The optional evidence picker offers the exact candidate and governing edition. **Cancel** restores focus to the original stance control or returns to the selected section.

The author opens **Revise your argument** below the discussion and edits the saved title and wording. The published argument shows its saved revision number and links to its previous wording above the text. It shows the comments saved on that revision. The full-screen and revised readers retain the saved passage citation. **Choose a passage** stays available in full screen. With more than two revisions, **Argument revisions** lists the full history. The gate checks that a failed save keeps the draft, retries publication, follows the exact earlier link, and verifies which discussion is readable and where members can upvote.

The upvoted reference shows the reader positioned at the vote and the expanded discussion. Passage references show native text selection. The compact current reader, earlier reader, and passage-comment references use the native dialog. The reply editor appears below the threads at the full discussion width and identifies the reply’s recipient and argument revision. **Cancel** returns to the discussion inside the reader. The browser proof submits a reply and reads it back under the intended parent.

The moderation receipt shows the returned recording time. **View argument audit history** opens Audit filtered to that argument. A cited section uses its saved heading and edition number. The restricted reader withholds a member’s name when the response withholds `authorLabel`. A restricted revision with zero readable comments shows **No comments on this revision.** The visual gate checks that cancelling the form returns focus to **Manage visibility**. It records visibility changes against the reference fixture times and checks the receipt against each live response. [Moderation result](openapi.yaml#L5162) · [Audit](#admin-audit) · [Proposal rules](sitemap.yaml#L405)

The Riverbend moderation fixture posts the argument before the chamber rename and opens restriction review on revision 1. Both viewports show **Delivery partners** in the byline, while the live composer uses the current **Logistics partners** label. The gate confirms applicant denial, member and scoped MCP visibility, and the original chamber label on the authorized audit event. [Review artwork](split-mockups/phase-2.html?state=moderation)

**Restrict thread** opens the confirmation beside its root comment. The form explains the scope and requires an audit reason. **Keep thread visible** returns focus to the thread control. The gate checks restriction, restoration, continued access to the argument, and the member view when the response contains zero readable comments. [Thread moderation](openapi.yaml#L1800)

Nine Proposal detail references have approved rendering exceptions. Each requires the exact reference and decoded capture, the recorded browser scenario, and passing interactions. An exact match also passes when a reference has an approved alternate. [Approved exceptions](https://github.com/fractalsynapse/teamseed/blob/main/tests/visual/exceptions.json)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/proposals/{proposalId}`](openapi.yaml#L1649) · `getProposal` | [`teamseed_get_proposal`](mcp.yaml#L409) |
| [`GET /api/v1/proposals/{proposalId}/candidates`](openapi.yaml#L1679) · `listProposalCandidates` | [`teamseed_list_proposal_candidates`](mcp.yaml#L477) → [Review proposal](#proposal-review) |
| [`GET /api/v1/measures`](openapi.yaml#L2885) · `listMeasures` | — |
| [`GET /api/v1/proposals/{proposalId}/arguments`](openapi.yaml#L1867) · `listArguments` | [`teamseed_list_arguments`](mcp.yaml#L440) |
| [`POST /api/v1/proposals/{proposalId}/arguments`](openapi.yaml#L1901) · `postArgument` | Browser only |
| [`GET /api/v1/proposals/{proposalId}/arguments/{argumentId}`](openapi.yaml#L1936) · `getArgument` | [`teamseed_get_argument`](mcp.yaml#L509) |
| [`GET /api/v1/proposals/{proposalId}/arguments/{argumentId}/revisions`](openapi.yaml#L2002) · `listArgumentRevisions` | [`teamseed_list_argument_revisions`](mcp.yaml#L541) |
| [`POST /api/v1/proposals/{proposalId}/arguments/{argumentId}`](openapi.yaml#L1966) · `reviseArgument` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/arguments/{argumentId}/upvote`](openapi.yaml#L2031) · `setArgumentUpvote` | Browser only |
| [`GET /api/v1/proposals/{proposalId}/arguments/{argumentId}/comments`](openapi.yaml#L2067) · `listArgumentComments` | [`teamseed_list_argument_comments`](mcp.yaml#L574) |
| [`POST /api/v1/proposals/{proposalId}/arguments/{argumentId}/comments`](openapi.yaml#L2099) · `postArgumentComment` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/arguments/{argumentId}/moderation`](openapi.yaml#L2172) · `moderateArgument` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/arguments/{argumentId}/comments/{commentId}/moderation`](openapi.yaml#L2135) · `moderateArgumentThread` | Browser only |

**Mockups**

Fixture `/work/governance/proposals/pr_supplier_onboarding_v4`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/index.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/mobile.png) |
| Argue against | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argue-against.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argue-against-mobile.png) |
| Argue for | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argue-for.png) | — |
| Argument from passage | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-from-passage.png) | — |
| Argument fullscreen | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-fullscreen.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-fullscreen-mobile.png) |
| Argument highlight | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-highlight.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-highlight-mobile.png) |
| Argument original | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-original.png) | — |
| Argument reader | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-reader.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-reader-mobile.png) |
| Argument reply | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-reply.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-reply-mobile.png) |
| Argument restored | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-restored.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-restored-mobile.png) |
| Argument restricted | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-restricted.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-restricted-mobile.png) |
| Argument revise | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-revise.png) | — |
| Argument revised | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-revised.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-revised-mobile.png) |
| Argument thread reply | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-thread-reply.png) | — |
| Argument upvoted | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-upvoted.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/argument-upvoted-mobile.png) |
| Arguments against | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-against.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-against-mobile.png) |
| Arguments both | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-both.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-both-mobile.png) |
| Arguments for | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-for.png) | — |
| Arguments search | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-search.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-search-mobile.png) |
| Arguments v5 | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-v5.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/arguments-v5-mobile.png) |
| Candidate v5 | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5-mobile.png) |
| Candidate v5 delta | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5-delta.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5-delta-mobile.png) |
| Comment moderation entry | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/comment-moderation-entry.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/comment-moderation-entry-mobile.png) |
| Comment thread restricted | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/comment-thread-restricted.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/comment-thread-restricted-mobile.png) |
| Earlier argument reader v4 | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/earlier-argument-reader-v4.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/earlier-argument-reader-v4-mobile.png) |
| Earlier arguments v4 | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/earlier-arguments-v4.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/earlier-arguments-v4-mobile.png) |
| Full document | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/full-document.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/full-document-mobile.png) |
| Member arguments after restriction | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/member-arguments-after-restriction.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/member-arguments-after-restriction-mobile.png) |
| Moderation entry | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/moderation-entry.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/moderation-entry-mobile.png) |
| Overview deliberation | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/overview-deliberation.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/overview-deliberation-mobile.png) |
| Proposal passage | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/proposal-passage.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/proposal-passage-mobile.png) |
| Restore argument | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/restore-argument.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/restore-argument-mobile.png) |
| Restrict argument | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/restrict-argument.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/restrict-argument-mobile.png) |
| Restrict comment thread | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/restrict-comment-thread.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/restrict-comment-thread-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Moderator · `argument-after-rename` | [Desktop](split-mockups/phase-2/work/governance/proposals/prop_delivery/moderation.png) | [Mobile](split-mockups/phase-2/work/governance/proposals/prop_delivery/moderation-mobile.png) |

#### proposal-review

**Review proposal** · `/work/governance/proposals/{proposalId}/review` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L463)

This page receives the exact agent or human candidate, supports reviewer notes and replacement, and prepares a ballot. The replacement editor links the governing base, can pin an exact related book, and shows either the note or the discussion for the exact candidate being replaced. On compact screens the context comes before the editing controls. A saved replacement reopens with its original proposal and candidate. When the review or ballot pins a different or uneditable candidate, the author can read the saved replacement and reopen the pinned record. `teamseed_draft_proposal` names this as its handoff route. The sitemap binds its HTTP operation `createProposal` to [New document](#document-new) and [Propose revision](#document-revision).

The review fixture uses the exact supplier onboarding v4 candidate and the v5 follow-up. It checks the review note against its original candidate and compares the resubmission against v4 and the v3 edition in force. When the author can replace a returned candidate, **Edit candidate** leads to that workflow. **Full document** opens the exact candidate's wording and **Changes only** shows governing-data changes and edition links.

| Contextual help fixture | Desktop | Mobile |
| --- | --- | --- |
| Supplier Operations reviewer · v4 in review · default | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-closed-desktop.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-closed-mobile.png) |
| Same reviewer · open **Help: From proposal to decision** with the keyboard | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-open-desktop.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-open-mobile.png) |

The help captures use Chromium with partial raster disabled at 1440 × 900 and 390 × 844. Escape closes the modal and returns focus to the help button. The candidate and selected review view stay in place.

The author can save a private draft or use **Send for review** to save, replace, and submit the candidate. If submission fails after replacement, **Open saved candidate** takes the author to the exact version so they can retry.

Ballot preparation checks the displayed dates, both opening modes, the pinned policy, and the electorate projected from seeded memberships. Returning from **Open now** to **Schedule for later** preserves the entered opening time. A pinned v4 scheduled ballot can be opened alongside the separately saved v5. Prepare ballot and Agent draft submitted use the governance operator with the Administration link. Default review, Full document, and Request changes use a reviewer delegated authority for Supplier Operations.

The reviewer can see their own name on a review note. The author sees **Reviewer** above the note in review and in the replacement editor. **Candidate history** sits with the edition controls, or with **Proposal versions** when a link opens an earlier candidate. Review comparisons show computed wording differences and structured target values. Agent draft provenance shows the recorded IDs and save time, the sponsor's display name to the sponsor, and the handoff audit link to authorized reviewers.

The two **Request changes** references have approved exceptions for exact captures with differences at rounded panel corners. The gate still verifies the scoped reviewer, viewport, interaction, and exact screenshot. [Visual exceptions](https://github.com/fractalsynapse/teamseed/blob/main/tests/visual/exceptions.json)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/proposals/{proposalId}`](openapi.yaml#L1649) · `getProposal` | [`teamseed_get_proposal`](mcp.yaml#L409) → [Proposal](#proposal) |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1403) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L314) → [Exact document edition](#document-version) |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2365) · `getBallot` | Browser only → [Ballot](#ballot) |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L1296) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L251) |
| [`GET /api/v1/documents`](openapi.yaml#L1226) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L208) |
| [`GET /api/v1/proposals/{proposalId}/candidates`](openapi.yaml#L1679) · `listProposalCandidates` | [`teamseed_list_proposal_candidates`](mcp.yaml#L477) |
| [`GET /api/v1/measures`](openapi.yaml#L2885) · `listMeasures` | — |
| [`GET /api/v1/proposals/{proposalId}/review-notes`](openapi.yaml#L1778) · `listProposalReviewNotes` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/review/changes`](openapi.yaml#L1803) · `requestProposalChanges` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/deliberation`](openapi.yaml#L1835) · `openDeliberation` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/candidate`](openapi.yaml#L1708) · `replaceProposalCandidate` | [`teamseed_revise_draft_proposal`](mcp.yaml#L830) |
| [`POST /api/v1/documents/{documentId}/versions`](openapi.yaml#L1351) · `createDocumentVersion` | [`teamseed_draft_version`](mcp.yaml#L742) → [Propose revision](#document-revision) |
| [`POST /api/v1/proposals/{proposalId}/review`](openapi.yaml#L1746) · `sendProposalForReview` | Browser only |
| [`GET /api/v1/voting-policies`](openapi.yaml#L2255) · `listVotingPolicies` | Browser only |
| [`GET /api/v1/voting-policies/{policyVersionId}`](openapi.yaml#L2283) · `getVotingPolicy` | Browser only |
| [`GET /api/v1/proposals/{proposalId}/ballot/preview`](openapi.yaml#L2388) · `previewBallot` | Browser only |
| [`POST /api/v1/proposals/{proposalId}/ballot`](openapi.yaml#L2421) · `openBallot` | Browser only |
| [`POST /api/v1/voting-policy-evaluations`](openapi.yaml#L2306) · `evaluateVotingPolicy` | Browser only |

**MCP handoff** · [`teamseed_draft_proposal`](mcp.yaml#L790) uses [`POST /api/v1/proposals`](openapi.yaml#L1583) · `createProposal` and returns here.

**Mockups**

Fixture `/work/governance/proposals/pr_supplier_onboarding_v4/review`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/index.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/mobile.png) |
| Agent draft review | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-review.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-review-mobile.png) |
| Agent draft submitted | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-submitted.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-submitted-mobile.png) |
| Agent link earlier candidate | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-earlier-candidate.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-earlier-candidate-mobile.png) |
| Agent link unavailable | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-unavailable.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-unavailable-mobile.png) |
| Ballot pinned | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/ballot-pinned.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/ballot-pinned-mobile.png) |
| Changes requested | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/changes-requested.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/changes-requested-mobile.png) |
| Deliberation | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/deliberation.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/deliberation-mobile.png) |
| Edit candidate | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/edit-candidate.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/edit-candidate-mobile.png) |
| Edit during deliberation | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/edit-during-deliberation.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/edit-during-deliberation-mobile.png) |
| Full document | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/full-document.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/full-document-mobile.png) |
| Open now | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/open-now.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/open-now-mobile.png) |
| Prepare ballot | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/prepare-ballot.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/prepare-ballot-mobile.png) |
| Replace candidate | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/replace-candidate.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/replace-candidate-mobile.png) |
| Request changes | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/request-changes.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/request-changes-mobile.png) |
| Resubmitted | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted-mobile.png) |
| Resubmitted against current | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted-against-current.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted-against-current-mobile.png) |

| State | Desktop | Mobile |
| --- | --- | --- |
| `binding-ballot` | [Desktop](split-mockups/phase-3/work/governance/proposals/prop_workshop_booking/review/binding-ballot.png) | [Mobile](split-mockups/phase-3/work/governance/proposals/prop_workshop_booking/review/binding-ballot-mobile.png) |

#### ballots

**Ballots** · `/work/governance/ballots` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L468)

The list groups open, scheduled, and past ballots. It distinguishes eligible, view-only, and recorded participation using the actor’s own ballot detail. A recorded vote links to that actor’s private receipt. A finalized ballot links to the recorded decision. Filtering resets pagination, and paging through the archive preserves the selected filter.

The visual gate checks a supplier before and after a recorded vote, an empty Cancelled filter, and two pages of historical records. The fixture uses the exact candidate numbers, scheduled dates, and linked decisions shown in the references. Each state is verified at both widths with the same supplier identity. An account without ballot access receives the unavailable page.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/ballots`](openapi.yaml#L2028) · `listBallots` | Browser only |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2053) · `getBallot` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/ballots/index.png) | [Mobile](mockups/work/governance/ballots/mobile.png) |
| No results | [Desktop](mockups/work/governance/ballots/no-results.png) | [Mobile](mockups/work/governance/ballots/no-results-mobile.png) |
| Page 2 | [Desktop](mockups/work/governance/ballots/page-2.png) | [Mobile](mockups/work/governance/ballots/page-2-mobile.png) |
| Vote received | [Desktop](mockups/work/governance/ballots/vote-received.png) | [Mobile](mockups/work/governance/ballots/vote-received-mobile.png) |

#### ballot

**Review ballot** · `/work/governance/ballots/{ballotId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L496)

Member, operator, state, finalization, cancellation, and representation cases use this route. The back link goes to the [proposal](#proposal). The voting policy link shows the pinned title and edition number returned by `getBallot`. The pinned candidate card shows the affected-section total and the counts of changed, added, removed, and moved sections from the same authorized comparison as the proposal. The comparison link opens Changes on the pinned candidate and stays available if the tally cannot be read. The ballot opens only the reader’s exact receipt and an independently readable decision. A late representation shows its recorded authorization and the frozen opening time. Cancellation shows its recorded time. [Cooperative policy selection](#cooperative-voting-policy).

The member can reopen the same receipt facts on the ballot or follow the private receipt link. The gate exercises supplier eligibility, Northline Systems in two capacities, live vote confirmation, and a new representative who can read the ballot after opening. It verifies the receipt from the live cast before assigning the fixture’s reference ID and reopening that private receipt. The no-quorum fixture records a Supplier vote and enough votes for the other three chambers to meet quorum. Operator views distinguish projected and frozen slots and keep the candidate and policy pinned through cancellation and finalization.

The ballot header identifies the pinned candidate by its document title. The management and cancellation views keep the exact voting-policy link in the pinned candidate panel. The finalization view displays it with the edition and effective date for the decision to record.

The Riverbend ballot keeps a two-panel layout with shared Governance navigation and a link back to the proposal. The pinned candidate panel shows the closing time, scheduled opening when applicable, and links to the exact policy, full candidate, comparison, and discussion. The operator checks projected or frozen eligibility and can open cancellation review. The representative sees the vote's own weight beside the chamber's share, selects a choice to enable **Cast vote**, and can open **How votes count** for the full rule.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2365) · `getBallot` | Browser only |
| [`GET /api/v1/ballots/{ballotId}/receipts/{receiptId}`](openapi.yaml#L2497) · `getVoteReceipt` | Browser only → [Vote receipt](#vote-receipt) |
| [`GET /api/v1/decisions/{decisionId}`](openapi.yaml#L2655) · `getDecision` | [`teamseed_get_decision`](mcp.yaml#L640) → [Decision](#decision) |
| [`POST /api/v1/ballots/{ballotId}/cast`](openapi.yaml#L2461) · `castVote` | Browser only |
| [`POST /api/v1/ballots/{ballotId}/cancel`](openapi.yaml#L2522) · `cancelBallot` | Browser only |
| [`POST /api/v1/ballots/{ballotId}/finalize`](openapi.yaml#L2557) · `finalizeBallot` | Browser only |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}/comparison`](openapi.yaml#L1429) · `compareDocumentVersions` | [`teamseed_compare_versions`](mcp.yaml#L345) → [Document edition](#document-version) |

**Mockups**

Fixture `/work/governance/ballots/ballot_supplier_onboarding_v4`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/index.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/mobile.png) |
| Cancel review | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/cancel-review.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/cancel-review-mobile.png) |
| Cancelled | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/cancelled.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/cancelled-mobile.png) |
| Choice selected | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/choice-selected.png) | — |
| Choose chamber | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/choose-chamber.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/choose-chamber-mobile.png) |
| Closed | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/closed.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/closed-mobile.png) |
| Finalize | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalize.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalize-mobile.png) |
| Finalized | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalized.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalized-mobile.png) |
| Finalized no quorum | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalized-no-quorum.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalized-no-quorum-mobile.png) |
| Finalized rejected | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalized-rejected.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/finalized-rejected-mobile.png) |
| Ineligible | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/ineligible.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/ineligible-mobile.png) |
| New representative ballot | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/new-representative-ballot.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/new-representative-ballot-mobile.png) |
| Open member | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/open-member.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/open-member-mobile.png) |
| Open operator | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/open-operator.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/open-operator-mobile.png) |
| Scheduled | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/scheduled.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/scheduled-mobile.png) |
| Scheduled operator | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/scheduled-operator.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/scheduled-operator-mobile.png) |
| Vote received | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/vote-received.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/vote-received-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Ballot operator · `scheduled-five-chamber-ballot` | [Desktop](split-mockups/phase-2/work/governance/ballots/ballot_delivery/ballot-scheduled.png) | [Mobile](split-mockups/phase-2/work/governance/ballots/ballot_delivery/ballot-scheduled-mobile.png) |
| Ballot operator · `frozen-five-chamber-ballot` | [Desktop](split-mockups/phase-2/work/governance/ballots/ballot_delivery/ballot-manage.png) | [Mobile](split-mockups/phase-2/work/governance/ballots/ballot_delivery/ballot-manage-mobile.png) |
| Representative · `frozen-five-chamber-ballot` | [Desktop](split-mockups/phase-2/work/governance/ballots/ballot_delivery/ballot-open.png) | [Mobile](split-mockups/phase-2/work/governance/ballots/ballot_delivery/ballot-open-mobile.png) |

#### vote-receipt

**Vote receipt** · `/work/governance/ballots/{ballotId}/receipts/{receiptId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L508)

The header identifies the candidate by its pinned document title. The private result repeats the authorized candidate, capacity, received time, and receipt ID from the ballot. The gate reopens a sandbox vote and a binding vote recorded through the API and checks the generic browser 404 for four other roles. The API returns 403 to the applicant who lacks the ballot capability and 404 to the authorized ballot participants who cannot read another voter’s receipt. The gate also checks that cancellation leaves the voter’s own receipt available.

The Riverbend receipt uses the shared workspace header and Governance tabs. Its full-width panel presents the saved fields in one column and links to the pinned candidate and exact ballot. The chamber label remains the opening label after a registry rename.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/ballots/{ballotId}/receipts/{receiptId}`](openapi.yaml#L2189) · `getVoteReceipt` | Browser only |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2059) · `getBallot` | Browser only |

**Mockups**

Fixture `/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/index.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/mobile.png) |
| Binding vote | [Desktop](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/binding-vote.png) | [Mobile](mockups/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/binding-vote-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Voter · `receipt-after-rename` | [Desktop](split-mockups/phase-2/work/governance/ballots/ballot_delivery/receipts/vote_delivery_maya/historic-receipt.png) | [Mobile](split-mockups/phase-2/work/governance/ballots/ballot_delivery/receipts/vote_delivery_maya/historic-receipt-mobile.png) |

#### decisions

**Decisions** · `/work/governance/decisions` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L503)

Each row uses the pinned document title and candidate edition. The list shows recorded dates separately from effective dates. The gate records the Supplier onboarding v4 adoption, pins the decision archive, and checks adopted, rejected, and no-quorum rows across the first two pages. Choosing a named document from page two clears the cursor and returns the authorized decision for that document.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/decisions`](openapi.yaml#L2281) · `listDecisions` | [`teamseed_list_decisions`](mcp.yaml#L577) |
| [`GET /api/v1/decisions/document-options`](openapi.yaml#L2307) · `listDecisionDocumentOptions` | Browser only |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1095) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L282) → [Document edition](#document-version) · [`teamseed://documents/{documentId}/versions/{versionId}`](mcp.yaml#L123) → [Document edition](#document-version) |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/decisions/index.png) | [Mobile](mockups/work/governance/decisions/mobile.png) |
| Page 2 | [Desktop](mockups/work/governance/decisions/page-2.png) | [Mobile](mockups/work/governance/decisions/page-2-mobile.png) |
| Supplier onboarding | [Desktop](mockups/work/governance/decisions/supplier-onboarding.png) | [Mobile](mockups/work/governance/decisions/supplier-onboarding-mobile.png) |

#### decision

**Decision** · `/work/governance/decisions/{decisionId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L534)

Outcome, effective date, and visible chamber totals belong to the decision. If adoption is pending or the outcome did not adopt an edition, link the authorized exact edition in force. The record links the exact candidate, finalized ballot, and pinned policy. A publisher can preview the public decision separately from the adopted edition. Public visitors use the [published record](#public-edition).

The visual gate finalizes three independent v4 candidates against the same v1 voting policy in the disposable stack. The operator sees the pending adoption with both publication links. A supplier sees the rejected and Supplier quorum shortfall results and can copy each exact decision citation. An applicant receives the unavailable-record page.

The Riverbend fixture finalizes an adopted v2 after a chamber rename. The authorized representative opens the exact evidence and expands **See vote totals** without leaving the decision. The summary and totals both retain the chamber names frozen at opening. The gate also confirms applicant denial and compares the exact HTTP and scoped MCP records.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/decisions/{decisionId}`](openapi.yaml#L2655) · `getDecision` | [`teamseed_get_decision`](mcp.yaml#L640) · [`teamseed://decisions/{decisionId}`](mcp.yaml#L132) |
| [`POST /api/v1/publication-previews`](openapi.yaml#L2708) · `createPublicationPreview` | Browser only |
| [`GET /api/v1/ballots/{ballotId}`](openapi.yaml#L2365) · `getBallot` | Browser only |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L1296) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L251) → [Official document](#document) |

**Mockups**

Fixture `/work/governance/decisions/dec_supplier_onboarding_v4`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/decisions/dec_supplier_onboarding_v4/index.png) | [Mobile](mockups/work/governance/decisions/dec_supplier_onboarding_v4/mobile.png) |
| No quorum | [Desktop](mockups/work/governance/decisions/dec_supplier_onboarding_v4/no-quorum.png) | [Mobile](mockups/work/governance/decisions/dec_supplier_onboarding_v4/no-quorum-mobile.png) |
| Rejected | [Desktop](mockups/work/governance/decisions/dec_supplier_onboarding_v4/rejected.png) | [Mobile](mockups/work/governance/decisions/dec_supplier_onboarding_v4/rejected-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Authorized member · `decision-after-rename` | [Desktop](split-mockups/phase-2/work/governance/decisions/dec_delivery/historic-decision.png) | [Mobile](split-mockups/phase-2/work/governance/decisions/dec_delivery/historic-decision-mobile.png) |
| Authorized member · `decision-totals-after-rename` | [Desktop](split-mockups/phase-2/work/governance/decisions/dec_delivery/historic-decision-totals.png) | [Mobile](split-mockups/phase-2/work/governance/decisions/dec_delivery/historic-decision-totals-mobile.png) |

#### chambers

**Chambers** · `/work/governance/chambers` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L524)

The desktop and mobile references pin an employee with a personal investor membership and verified customer and supplier capacities for Northline Systems. The gate opens all four linked chambers and checks the supplier-only, no-membership, and unauthorized views separately.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/chambers`](openapi.yaml#L1897) · `listChambers` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/chambers/index.png) | [Mobile](mockups/work/governance/chambers/mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

The reusable cooperative directory lists active chambers in saved-name order. The member’s verified capacities appear in the matching rows. Chamber descriptions are specific to the released Fractal Synapse fixtures.

| State | Desktop | Mobile |
| --- | --- | --- |
| Representative · `renamed-chamber` | [Desktop](split-mockups/phase-2/work/governance/chambers/member-directory.png) | [Mobile](split-mockups/phase-2/work/governance/chambers/member-directory-mobile.png) |

#### chamber

**Chamber** · `/work/governance/chambers/{chamberId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L547)

Customer, Supplier, Employee, and Investor use the same route pattern. The membership or representative determines the person’s capacity.

The activity rows display the exact candidate number supplied for the readable record. Open ballots and recorded decisions show the frozen chamber label when returned. The exact archived reader uses the recorded archive time. The visual gate opens the four scoped examples and checks the links, the reader’s own capacity, and roster access. The released Supplier example identifies the chamber at ballot opening and uses the membership operator’s shared Administration navigation.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/chambers/{chamberId}`](openapi.yaml#L1921) · `getChamber` | Browser only |

**Mockups**

Fixture `/work/governance/chambers/chamber_customer`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/chambers/chamber_customer/index.png) | [Mobile](mockups/work/governance/chambers/chamber_customer/mobile.png) |

Fixture `/work/governance/chambers/chamber_employee`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/chambers/chamber_employee/index.png) | [Mobile](mockups/work/governance/chambers/chamber_employee/mobile.png) |

Fixture `/work/governance/chambers/chamber_investor`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/chambers/chamber_investor/index.png) | [Mobile](mockups/work/governance/chambers/chamber_investor/mobile.png) |

Fixture `/work/governance/chambers/chamber_supplier`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/governance/chambers/chamber_supplier/index.png) | [Mobile](mockups/work/governance/chambers/chamber_supplier/mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Representative · `renamed-chamber` | [Desktop](split-mockups/phase-2/work/governance/chambers/chamber_delivery-partners/member-chamber.png) | [Mobile](split-mockups/phase-2/work/governance/chambers/chamber_delivery-partners/member-chamber-mobile.png) |
| Representative · `archived-launch` | [Desktop](split-mockups/phase-2/work/governance/chambers/chamber_launch/member-archived.png) | [Mobile](split-mockups/phase-2/work/governance/chambers/chamber_launch/member-archived-mobile.png) |

### Progress pages

[Progress](#progress) · [Measures](#measures) · [Measure detail](#measure) · [Strategy progress](#strategy-progress) · [Projects](#projects) · [New project](#project-new) · [Project detail](#project)

#### progress

**Progress** · `/work/progress` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L540)

The overview displays recent strategy and goal updates and measures to review. The measures request filters actionable results before pagination. Update rows link to the pinned edition and show the original reporting channel. [Reporting scope](#progress-reporting-and-actions).

The visual fixture records the Supplier onboarding v4 update through HTTP and the Improve supplier participation v1 update through MCP. It opens the cited update and observation in the browser, and verifies that an in-target measure is excluded before pagination.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/measures`](openapi.yaml#L2570) · `listMeasures` | — |
| [`GET /api/v1/progress/updates`](openapi.yaml#L2772) · `listProgressUpdates` | [`teamseed_list_progress_updates`](mcp.yaml#L1052) |

**Project integration mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Progress Overview · /work/progress | [Desktop](project-integration-mockups/work/progress/overview-with-projects.png) | [Mobile](project-integration-mockups/work/progress/overview-with-projects-mobile.png) |

#### measures

**Measures** · `/work/progress/measures` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L550)

The visual fixtures show December observations for Supplier onboarding v4 and the self-hosted deployment strategy. The browser checks the exact observation links, the Strategy picker's empty-result state, and cursor reset when selecting or clearing a strategy. The live MCP check resolves a visible strategy with no measures by its exact ID.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/measures`](openapi.yaml#L2570) · `listMeasures` | — |
| [`GET /api/v1/progress/strategy-options`](openapi.yaml#L2536) · `listMeasureStrategyOptions` | [`teamseed_list_measure_strategies`](mcp.yaml#L839) |

**Project integration mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Measures · /work/progress/measures | [Desktop](project-integration-mockups/work/progress/measures/with-projects.png) | [Mobile](project-integration-mockups/work/progress/measures/with-projects-mobile.png) |
| Measures · Supplier onboarding filter | [Desktop](project-integration-mockups/work/progress/measures/supplier-onboarding-with-projects.png) | [Mobile](project-integration-mockups/work/progress/measures/supplier-onboarding-with-projects-mobile.png) |

#### measure

**Measure** · `/work/progress/measures/{measureId}` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L563)

Compare the current official target with immutable observation evidence. **How it’s measured** shows the registered instructions. Observation history and exact citations show the original reporting channel. Backend reporting writes through the authorized API or MCP binding. An [exact-observation read](#export-and-observation-bindings) opens cited evidence on this page using `observationId`, including when the observation is outside the current page. **Use in revision** carries the exact citation to the proposal rationale.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/measures/{measureId}`](openapi.yaml#L2605) · `getMeasure` | [`teamseed_get_measure`](mcp.yaml#L909) |
| [`GET /api/v1/measures/{measureId}/observations`](openapi.yaml#L2672) · `listObservations` | [`teamseed_list_observations`](mcp.yaml#L939) |
| [`POST /api/v1/measures/{measureId}/observations`](openapi.yaml#L2701) · `recordObservation` | [`teamseed_record_observation`](mcp.yaml#L971) |
| [`GET /api/v1/measures/{measureId}/observations/{observationId}`](openapi.yaml#L2742) · `getObservation` | [`teamseed://measures/{measureId}/observations/{observationId}`](mcp.yaml#L150) |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1095) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L282) → [Document edition](#document-version) · [`teamseed://documents/{documentId}/versions/{versionId}`](mcp.yaml#L123) → [Document edition](#document-version) |

**Mockups**

Fixture `/work/progress/measures/measure_supplier_feedback_response`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/progress/measures/measure_supplier_feedback_response/index.png) | [Mobile](mockups/work/progress/measures/measure_supplier_feedback_response/mobile.png) |

Fixture `/work/progress/measures/measure_supplier_review_duration`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/progress/measures/measure_supplier_review_duration/index.png) | [Mobile](mockups/work/progress/measures/measure_supplier_review_duration/mobile.png) |
| Agent observation | [Desktop](mockups/work/progress/measures/measure_supplier_review_duration/agent-observation.png) | [Mobile](mockups/work/progress/measures/measure_supplier_review_duration/agent-observation-mobile.png) |
| Late observation | [Desktop](mockups/work/progress/measures/measure_supplier_review_duration/late-observation.png) | [Mobile](mockups/work/progress/measures/measure_supplier_review_duration/late-observation-mobile.png) |

The employee comparison pins seven application-review observations. The Dec 11 result was recorded through MCP after v4 took effect and retains the v3 target of 15 business days. The exact observation remains readable beyond the first history page and can be cited from **Propose revision** by an authorized author. The pending feedback measure shows its registered instructions before it has a target.

#### strategy-progress

**Strategy progress** · `/work/knowledge/{documentId}/progress` · `participant` / `record_policy` · [Sitemap](sitemap.yaml#L581)

Use the strategy document ID as the API strategy ID. Readers see commitments in force, measures, and reports with their exact editions. [Reporting scope](#progress-reporting-and-actions).

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/documents/{documentId}`](openapi.yaml#L988) · `getDocument` | [`teamseed_get_document`](mcp.yaml#L219) → [Official document](#document) |
| [`GET /api/v1/strategies/{strategyId}/progress`](openapi.yaml#L2870) · `getStrategyProgress` | [`teamseed_get_progress`](mcp.yaml#L877) |
| [`GET /api/v1/progress/updates`](openapi.yaml#L2772) · `listProgressUpdates` | [`teamseed_list_progress_updates`](mcp.yaml#L1052) → [Progress](#progress) |
| [`GET /api/v1/documents/{documentId}/progress-updates/{updateId}`](openapi.yaml#L2842) · `getProgressUpdate` | [`teamseed://documents/{documentId}/progress-updates/{updateId}`](mcp.yaml#L159) → [Progress](#progress) |

Fixture `/work/knowledge/doc_supplier_onboarding/progress`

The employee acceptance check uses Supplier onboarding v4 in force as of Dec 29. The commitments retain both exact targets when the measure list moves to another page. The reports link their saved edition and evidence, and **Open exact update** focuses the cited report. The supplier can open an exact report, while an applicant and a goal URL are denied access to this strategy view.

**Project integration mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Strategy progress · /work/knowledge/doc_supplier_onboarding/progress | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/with-projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/with-projects-mobile.png) |
| Strategy Progress · Projects | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects-mobile.png) |
| Strategy Progress · Reader | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects-reader.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects-reader-mobile.png) |
| Strategy Progress · No links | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-linked-projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-linked-projects-mobile.png) |
| Strategy Progress · Link project | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/link-project.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/link-project-mobile.png) |
| Strategy Progress · No picker results | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-matching-projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-matching-projects-mobile.png) |
| Strategy Progress · New profile selected | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/created-project-selected.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/created-project-selected-mobile.png) |
| Strategy Progress · Project linked | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-linked.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-linked-mobile.png) |
| Strategy Progress · Manage link | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/manage-link.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/manage-link-mobile.png) |
| Strategy Progress · Review unlink | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/unlink-project.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/unlink-project-mobile.png) |
| Strategy Progress · Project unlinked | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-unlinked.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-unlinked-mobile.png) |
| Strategy Progress · Empty project filter | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-project-updates.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-project-updates-mobile.png) |
| Strategy Progress · Exact update | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-update.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-update-mobile.png) |

The exact update fixture uses an operator so the desktop navigation includes Administration as shown in the reference. The Projects reader and empty project filter fixtures use the scoped reader.

#### projects

**Projects** · `/work/progress/projects` · `participant` / `record_policy`

Filter active or archived workspace projects through `listProjects` and `teamseed_list_projects`. The directory opens the stable project profile and exposes creation to the authorized manager. [Directory desktop PNG](project-integration-mockups/work/progress/projects/index.png) · [Directory mobile PNG](project-integration-mockups/work/progress/projects/index-mobile.png) · [Navigation and directory states](project-integration-review.md#progress-navigation-and-directory)

**Project integration mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Projects · /work/progress/projects | [Desktop](project-integration-mockups/work/progress/projects/index.png) | [Mobile](project-integration-mockups/work/progress/projects/index-mobile.png) |
| Projects · Empty registry | [Desktop](project-integration-mockups/work/progress/projects/empty.png) | [Mobile](project-integration-mockups/work/progress/projects/empty-mobile.png) |
| Projects · No search results | [Desktop](project-integration-mockups/work/progress/projects/no-matches.png) | [Mobile](project-integration-mockups/work/progress/projects/no-matches-mobile.png) |
| Projects · Archived filter | [Desktop](project-integration-mockups/work/progress/projects/archived.png) | [Mobile](project-integration-mockups/work/progress/projects/archived-mobile.png) |

#### project-new

**New project** · `/work/progress/projects/new` · `operator` / `authorized_operator`

Create a profile with `createProject`. Use `listTeams` for the optional owning team and `getDocument` and `listProjects` to return to the authorized strategy picker. Create and edit share the Markdown editor. [Create desktop PNG](project-integration-mockups/work/progress/projects/new/index.png) · [Create mobile PNG](project-integration-mockups/work/progress/projects/new/index-mobile.png) · [Creation and validation states](project-integration-review.md#profile-creation-and-management)

**Project integration mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| New project · /work/progress/projects/new | [Desktop](project-integration-mockups/work/progress/projects/new/index.png) | [Mobile](project-integration-mockups/work/progress/projects/new/index-mobile.png) |
| New project · Tracker validation | [Desktop](project-integration-mockups/work/progress/projects/new/validation.png) | [Mobile](project-integration-mockups/work/progress/projects/new/validation-mobile.png) |

#### project

**Project** · `/work/progress/projects/{projectId}` · `participant` / `record_policy`

Show the profile, Markdown overview, linked strategies, and reports through `getProject`, `listProjectStrategies`, `listProgressUpdates`, and `getProgressUpdate`. Request `order=link_added` for linked strategies and resolve readable measure evidence titles with `getMeasure`. Browser management uses `updateProject` and `listTeams`. Agents use the project detail and relationship tools and the stable project resource. [Profile desktop PNG](project-integration-mockups/work/progress/projects/project_application_intake/index.png) · [Profile mobile PNG](project-integration-mockups/work/progress/projects/project_application_intake/index-mobile.png) · [Profile, roles, and management states](project-integration-review.md#profile-creation-and-management)

**Project integration mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Project created · /work/progress/projects/project_supplier_guide | [Desktop](project-integration-mockups/work/progress/projects/project_supplier_guide/created.png) | [Mobile](project-integration-mockups/work/progress/projects/project_supplier_guide/created-mobile.png) |
| Project detail · /work/progress/projects/project_application_intake | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/index.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/index-mobile.png) |
| Project detail · Overview omitted | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/no-overview.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/no-overview-mobile.png) |
| Project detail · Reader | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/reader.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/reader-mobile.png) |
| Project detail · Reporting setup | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/reporting-setup.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/reporting-setup-mobile.png) |
| Project detail · Edit | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/edit.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/edit-mobile.png) |
| Project detail · Stale edit | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/stale-edit.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/stale-edit-mobile.png) |
| Project detail · Review archive | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/archive.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/archive-mobile.png) |
| Project detail · Archived | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/archived.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/archived-mobile.png) |
| Project detail · Restored | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/restored.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/restored-mobile.png) |
| Project detail · Unavailable | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/unavailable.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/unavailable-mobile.png) |

The Project detail reader has scoped progress read access in Operations and membership administration authority. The comparison checks the Administration link shown in the desktop reference and requires the profile to stay read-only.

### People & memberships

The [review packet](people-memberships-review.md) pins the synthetic Riverbend founder and later membership states, the required interactions, and the route and operation mapping. The [approved contract patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/people-memberships-contract.patch) is pinned by the contract lock. Run the [Riverbend gate](local-development.md#verify-mockup-parity) for these 22 references.

| Page | Approved states | Browser operations |
| --- | --- | --- |
| [Work Home](#workspace) | [First member next action and assigned working group](people-memberships-review.md#desktop-and-mobile-review) | `getWorkHome`, `listTeams` |
| [People & memberships](#admin-memberships) | [Fresh directory and populated directory](people-memberships-review.md#desktop-and-mobile-review) | `listMembershipSubjects`, `listMemberships`, `listManagedInvitations`, `createInvitation` |
| [Person or organization](#admin-membership-subject) | [Exact person, first admission, and existing person admission](people-memberships-review.md#desktop-and-mobile-review) | `getMembershipSubject`, `listDirectAdmissionOptions`, `recordDirectMembershipAdmission`, `listDecisions`, `getDecision` |
| [Chamber settings](#admin-chamber) | [Configure first-admission authority](people-memberships-review.md#desktop-and-mobile-review) | `getManagedChamber`, `updateChamber` |
| [Membership review](#admin-member) | [Admission receipt, end membership, end representation](people-memberships-review.md#desktop-and-mobile-review) | `getMembership`, `decideMembership`, `listRepresentations`, `revokeRepresentation` |

Keep human-only operations out of MCP discovery. The existing connected-source eligibility binding is [`teamseed_record_chamber_eligibility`](mcp.yaml). Working groups retain the existing [Working group route](#team), record authorization, and query keys.

Admission reviews, receipts, and [member outcomes](#membership-request) show the ordinal of the exact readable bylaw edition. The operator receipt also shows the recorded reviewer and saved authority when returned. [Approved follow-up copy](people-memberships-review.md#approved-copy-changes)

#### admin-membership-subject

**Person or organization** · `/work/admin/membership-subjects/{holderKind}/{holderId}` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml)

Open an exact holder from People. Show personal or organization holdings separately from representation. To record an admission, select a chamber, read the exact rule, and review the holder’s eligibility and acceptance. On a conflict, reopen the saved holding or refresh the chamber requirements. The four operations are browser-only.

| State | Desktop | Mobile |
| --- | --- | --- |
| Verified person | [Desktop](people-memberships-mockups/person-detail.png) | [Mobile](people-memberships-mockups/person-detail-mobile.png) |
| Record first admission | [Desktop](people-memberships-mockups/first-admission.png) | [Mobile](people-memberships-mockups/first-admission-mobile.png) |
| Add existing person | [Desktop](people-memberships-mockups/existing-admission.png) | [Mobile](people-memberships-mockups/existing-admission-mobile.png) |

### Administration pages

[Administration](#administration) · [Organization settings](#admin-organization) · [Admin Memberships](#admin-memberships) · [Membership record](#admin-member) · [Authority](#admin-authority) · [Identity connections](#admin-identity) · [Voting policy](#admin-policies) · [Publications](#admin-publications) · [Preview public edition](#publication-preview) · [Audit](#admin-audit)

#### administration

**Administration** · `/work/admin` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L611)

An operator with `membership:admin` sees the oldest pending admission above the destination grid when one is available. Fractal Synapse prioritizes investor admissions. Other cooperatives show the chamber returned with the managed holding. **Review membership** opens the [exact holding](#admin-member). **Chambers** opens [the registry](#admin-chambers) for authorized operators. **Publications** opens the citable list, and **Manage publication records** opens the operator’s management view.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/me`](openapi.yaml#L412) · `getSession` | Browser only |
| [`GET /api/v1/admin/memberships`](openapi.yaml#L3202) · `listMemberships` with `state=pending&order=oldest_pending&limit=1`. Fractal Synapse also sends `class=investor`. | Browser only |

The operator comparisons pin the oldest pending holding in each profile. Fractal Synapse uses Maya Ortiz’s investor membership. Riverbend uses Northline Logistics’ Delivery partners membership. The checks follow the exact holding, the Chambers directory, and publication management, and confirm that the destinations stay available when the queue is empty. A Riverbend authority administrator sees only their assigned destinations and no admission shortcut. An applicant receives the unavailable page in either profile. Fractal Synapse also checks an employee without administration authority.

The [Phase 1 visual matrix](split-review.md#phase-1-image-review) preserves the earlier Administration artwork for the migration record. The Phase 2 references below include Chambers and use the shared header and the 44 px compact Menu in both profiles.

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Operator · `riverbend` | [Desktop](split-mockups/phase-2/work/admin/admin-neutral.png) | [Mobile](split-mockups/phase-2/work/admin/admin-neutral-mobile.png) |
| Operator · `fractal` | [Desktop](split-mockups/phase-2/work/admin/admin-legacy.png) | [Mobile](split-mockups/phase-2/work/admin/admin-legacy-mobile.png) |

#### admin-organization

**Organization settings** · `/work/admin/organization` · Workspace-wide authority administrator · [Sitemap](sitemap.yaml#L617)

Edit the saved cooperative name and reader choice. Display the deployed origins and the currently selected public address. Preserve pending input through an unavailable response or a revision conflict. [Manage the organization profile and public reader](workflows.md#manage-the-organization-profile-and-public-reader)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/organization`](openapi.yaml#L3022) · `getOrganizationSettings` | Browser only |
| [`PUT /api/v1/admin/organization`](openapi.yaml#L3041) · `saveOrganizationSettings` | Browser only |
| [`PUT /api/v1/admin/organization/branding/{asset}`](openapi.yaml#L3904) · `saveOrganizationBrandAsset` | Browser only |
| [`DELETE /api/v1/admin/organization/branding/{asset}`](openapi.yaml#L3942) · `removeOrganizationBrandAsset` | Browser only |
| [`GET /api/v1/public/workspace/brand/{asset}/{digest}`](openapi.yaml#L372) · `getPublicBrandAsset` | — |
| [`GET /api/v1/admin/organization/sign-in`](openapi.yaml#L3971) · `getSignInSettings` | Browser only |
| [`PUT /api/v1/admin/organization/sign-in`](openapi.yaml#L3990) · `saveSignInSettings` | Browser only |

Sign-in options uses the broker operations listed under [Identity connections](#admin-identity). Verify the Branding and Sign-in options tabs against the [branding references](#branding-and-sign-in-verification).

Verify the Profile tab in both Riverbend fixtures. The [Profile visual matrix](split-review.md#phase-1-image-review) pins full-page references for the built-in reader, saved external reader, unavailable external origin, concurrent update, and retryable save.

#### admin-chambers

**Chambers** · `/work/admin/chambers` · Workspace-wide authority administrator · [Sitemap route](sitemap.yaml#L638)

Open registered active and archived chambers. Create a chamber with an admission rule and follow the saved stable address. Creation does not enable ballot eligibility until the governing policy includes it. The list names the edition when the operator can read it. Both widths use the shared workspace header, including the compact Menu. [Set up a chamber](workflows.md#set-up-a-chamber)

| HTTP operation | MCP binding |
| --- | --- |
| `GET /api/v1/admin/chambers` · `listManagedChambers` | Browser only |
| `POST /api/v1/admin/chambers` · `createChamber` | Browser only |

| State | Desktop | Mobile |
| --- | --- | --- |
| Active and archived chambers | [Desktop](split-mockups/phase-2/work/admin/chambers/registry.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/registry-mobile.png) |
| New chamber | [Desktop](split-mockups/phase-2/work/admin/chambers/create.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/create-mobile.png) |
| Missing name | [Desktop](split-mockups/phase-2/work/admin/chambers/validation.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/validation-mobile.png) |

#### admin-chamber

**Chamber settings** · `/work/admin/chambers/{chamberId}` · Workspace-wide authority administrator · [Sitemap route](sitemap.yaml#L649)

Review the saved settings, rename the chamber, or update the admission rule for new holdings. The archive review shows the exact titles, edition numbers, and recorded effective times for readable policy blockers. When access is withheld, it shows the blocker type and count. An archived chamber remains readable at its existing address. [Archive a chamber](workflows.md#archive-a-chamber)

| HTTP operation | MCP binding |
| --- | --- |
| `GET /api/v1/admin/chambers/{chamberId}` · `getManagedChamber` | Browser only |
| `PATCH /api/v1/admin/chambers/{chamberId}` · `updateChamber` | Browser only |

The edition links open the [exact document reader](#document-version). Their metadata comes from the chamber read and update projections.

For a chamber with a saved founding provision, **Manage admissions** opens the focused editor at `?view=admissions`. **Cancel** returns to the chamber settings. The editor uses the same chamber revision and opens the exact bylaw sections.

| State | Desktop | Mobile |
| --- | --- | --- |
| Created | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/created.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/created-mobile.png) |
| Settings | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/settings.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/settings-mobile.png) |
| Concurrent update | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/stale.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/stale-mobile.png) |
| Saved rename | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/saved.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/saved-mobile.png) |
| Archive blockers | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/archive-blocked.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_delivery-partners/archive-blocked-mobile.png) |
| Confirm archive | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_launch/archive-ready.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_launch/archive-ready-mobile.png) |
| Archived | [Desktop](split-mockups/phase-2/work/admin/chambers/chamber_launch/archived.png) | [Mobile](split-mockups/phase-2/work/admin/chambers/chamber_launch/archived-mobile.png) |
| First-admission authority | [Desktop](people-memberships-mockups/first-admission-authority.png) | [Mobile](people-memberships-mockups/first-admission-authority-mobile.png) |

#### admin-memberships

**People & memberships** · `/work/admin/memberships` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L658)

Memberships and invitations appear here. A review or representation change for one membership opens the [membership record](#admin-member). The Fractal Synapse directory keeps its investor invitation actions and class and status filters. The Riverbend directory follows the locked record order with a chamber filter. Organization invitations use a searchable picker, with issuance available after selecting or saving an eligible organization. The receipt can be reopened to check delivery, copy the exact invitation address, or retry account setup with the saved expiration.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/memberships`](openapi.yaml#L3202) · `listMemberships` | Browser only |
| [`GET /api/v1/admin/invitations/chambers`](openapi.yaml#L3395) · `listInvitationChambers` | Browser only |
| [`GET /api/v1/admin/invitations/organization-options`](openapi.yaml#L3423) · `listInvitationOrganizationOptions` | Browser only |
| [`POST /api/v1/admin/membership-organizations`](openapi.yaml#L3128) · `createMembershipOrganization` | Browser only |
| [`POST /api/v1/admin/invitations`](openapi.yaml#L3298) · `createInvitation` | Browser only |
| [`GET /api/v1/admin/invitations`](openapi.yaml#L3334) · `listManagedInvitations` | Browser only |
| [`POST /api/v1/admin/invitations/{invitationId}/account-setup`](openapi.yaml#L3358) · `retryInvitationAccountSetup` | Browser only |
| [`POST /api/v1/admin/invitations/{invitationId}/revoke`](openapi.yaml#L3458) · `revokeInvitation` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/memberships/index.png) | [Mobile](mockups/work/admin/memberships/mobile.png) |
| Investor invitation created | [Desktop](mockups/work/admin/memberships/investor-invitation-created.png) | [Mobile](mockups/work/admin/memberships/investor-invitation-created-mobile.png) |
| Investor invitation revoked | [Desktop](mockups/work/admin/memberships/investor-invitation-revoked.png) | [Mobile](mockups/work/admin/memberships/investor-invitation-revoked-mobile.png) |
| Investor invitations entry | [Desktop](mockups/work/admin/memberships/investor-invitations-entry.png) | [Mobile](mockups/work/admin/memberships/investor-invitations-entry-mobile.png) |
| Managed investor invitations | [Desktop](mockups/work/admin/memberships/managed-investor-invitations.png) | [Mobile](mockups/work/admin/memberships/managed-investor-invitations-mobile.png) |
| New investor invitation | [Desktop](mockups/work/admin/memberships/new-investor-invitation.png) | [Mobile](mockups/work/admin/memberships/new-investor-invitation-mobile.png) |
| Revoke investor invitation | [Desktop](mockups/work/admin/memberships/revoke-investor-invitation.png) | [Mobile](mockups/work/admin/memberships/revoke-investor-invitation-mobile.png) |

The default and invitation-entry references use the same operator, record set, and layout. The browser checks both entry destinations, searches available organizations, copies the exact invitation link, and checks the saved revocation against the named recipient.

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Membership administrator · `managed-holdings` | [Desktop](split-mockups/phase-2/work/admin/memberships/memberships.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/memberships-mobile.png) |
| Membership administrator · `individual-recipient` | [Desktop](split-mockups/phase-2/work/admin/memberships/invite-individual.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/invite-individual-mobile.png) |
| Membership administrator · `organization-recipient` | [Desktop](split-mockups/phase-2/work/admin/memberships/invite-organization.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/invite-organization-mobile.png) |
| Membership administrator · `new-organization` | [Desktop](split-mockups/phase-2/work/admin/memberships/register-organization.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/register-organization-mobile.png) |
| Membership administrator · `setup-email-sent` | [Desktop](split-mockups/phase-2/work/admin/memberships/invite-sent.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/invite-sent-mobile.png) |
| Membership administrator · `setup-needs-review` | [Desktop](split-mockups/phase-2/work/admin/memberships/invite-retry.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/invite-retry-mobile.png) |
| People before first admission | [Desktop](people-memberships-mockups/people-first.png) | [Mobile](people-memberships-mockups/people-first-mobile.png) |
| People directory | [Desktop](people-memberships-mockups/people-directory.png) | [Mobile](people-memberships-mockups/people-directory-mobile.png) |

#### admin-member

**Membership review** · `/work/admin/memberships/{membershipId}` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L674)

This route contains source, membership status and date, authorized admission outcomes, and person-by-person representation. Admission, decline, and revocation have separate review states on the same route. The supplier representation review explains the opening snapshot and links to each independently readable open ballot that contains the holding. Operator grants use [Authority](#admin-authority).

The exact review response includes verified affiliates, current and former representatives, independent holdings, and frozen ballot impact. For a chamber requiring a recorded governance decision, the picker shows each eligible decision’s pinned document title. **Read selected decision** opens the exact record without discarding the review. Verifying the decision saves the authorized outcome before the operator can apply it. The member-facing explanation remains separate from the private reason. A Teamseed-managed organization records affiliation separately from representative authority.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/memberships/{membershipId}`](openapi.yaml#L3236) · `getMembership` | Browser only |
| [`POST /api/v1/admin/memberships/{membershipId}/decision`](openapi.yaml#L3259) · `decideMembership` | Browser only |
| [`POST /api/v1/admin/memberships/{membershipId}/admission-evidence`](openapi.yaml#L3089) · `recordMembershipAdmissionEvidence` | Browser only |
| [`POST /api/v1/admin/membership-organizations/{organizationId}/affiliations`](openapi.yaml#L3164) · `recordOrganizationAffiliation` | Browser only |
| [`GET /api/v1/admin/representations`](openapi.yaml#L3525) · `listRepresentations` | Browser only |
| [`POST /api/v1/admin/representations`](openapi.yaml#L3549) · `createRepresentation` | Browser only |
| [`POST /api/v1/admin/representations/{representationId}/revoke`](openapi.yaml#L3586) · `revokeRepresentation` | Browser only |
| [`GET /api/v1/admin/memberships/{membershipId}/representative-options`](openapi.yaml#L3490) · `listRepresentativeOptions` | Browser only |
| [`GET /api/v1/decisions`](openapi.yaml#L2288) · `listDecisions` | [`teamseed_list_decisions`](mcp.yaml#L584) |
| [`GET /api/v1/decisions/{decisionId}`](openapi.yaml#L2347) · `getDecision` | [`teamseed_get_decision`](mcp.yaml#L615) and [decision resource](mcp.yaml#L139) |

**Mockups**

Fixture `/work/admin/memberships/mem_avery_employee`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/memberships/mem_avery_employee/index.png) | [Mobile](mockups/work/admin/memberships/mem_avery_employee/mobile.png) |

Fixture `/work/admin/memberships/mem_juniper_investor`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/memberships/mem_juniper_investor/index.png) | [Mobile](mockups/work/admin/memberships/mem_juniper_investor/mobile.png) |

Fixture `/work/admin/memberships/mem_maya_investor`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/memberships/mem_maya_investor/index.png) | [Mobile](mockups/work/admin/memberships/mem_maya_investor/mobile.png) |
| Admission recorded | [Desktop](mockups/work/admin/memberships/mem_maya_investor/admission-recorded.png) | [Mobile](mockups/work/admin/memberships/mem_maya_investor/admission-recorded-mobile.png) |
| Investor decline recorded | [Desktop](mockups/work/admin/memberships/mem_maya_investor/investor-decline-recorded.png) | [Mobile](mockups/work/admin/memberships/mem_maya_investor/investor-decline-recorded-mobile.png) |
| Investor decline review | [Desktop](mockups/work/admin/memberships/mem_maya_investor/investor-decline-review.png) | [Mobile](mockups/work/admin/memberships/mem_maya_investor/investor-decline-review-mobile.png) |
| Investor revocation review | [Desktop](mockups/work/admin/memberships/mem_maya_investor/investor-revocation-review.png) | [Mobile](mockups/work/admin/memberships/mem_maya_investor/investor-revocation-review-mobile.png) |

Fixture `/work/admin/memberships/mem_northline_customer`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/memberships/mem_northline_customer/index.png) | [Mobile](mockups/work/admin/memberships/mem_northline_customer/mobile.png) |

Fixture `/work/admin/memberships/mem_northline_supplier`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/memberships/mem_northline_supplier/index.png) | [Mobile](mockups/work/admin/memberships/mem_northline_supplier/mobile.png) |
| Add representative | [Desktop](mockups/work/admin/memberships/mem_northline_supplier/add-representative.png) | [Mobile](mockups/work/admin/memberships/mem_northline_supplier/add-representative-mobile.png) |
| Representation updated | [Desktop](mockups/work/admin/memberships/mem_northline_supplier/representation-updated.png) | [Mobile](mockups/work/admin/memberships/mem_northline_supplier/representation-updated-mobile.png) |
| Review representation impact | [Desktop](mockups/work/admin/memberships/mem_northline_supplier/review-representation-impact.png) | [Mobile](mockups/work/admin/memberships/mem_northline_supplier/review-representation-impact-mobile.png) |
| Revoke representative | [Desktop](mockups/work/admin/memberships/mem_northline_supplier/revoke-representative.png) | [Mobile](mockups/work/admin/memberships/mem_northline_supplier/revoke-representative-mobile.png) |
| Source sync exception | [Desktop](mockups/work/admin/memberships/mem_northline_supplier/source-sync-exception.png) | [Mobile](mockups/work/admin/memberships/mem_northline_supplier/source-sync-exception-mobile.png) |

The operator comparisons use source-linked decisions for Maya Ortiz’s admission and Juniper Circuit Fund. The separate decline fixture has no returned decision link. Northline’s supplier and customer records use the same organization and separate holdings. In the supplier sequence, the browser pins the open ballot at v4, checks that granting Robin leaves Avery authorized, then verifies a separate revocation. Delayed activity retains its last verified totals and an independent path to review representation.

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Membership administrator · `administrator-review` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_robin/admin-admission.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_robin/admin-admission-mobile.png) |
| Membership administrator · `missing-decision` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/governance-evidence.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/governance-evidence-mobile.png) |
| Membership administrator · `recorded-decision` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/governance-admission.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/governance-admission-mobile.png) |
| Membership administrator · `admitted-managed-holding` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/admission-saved.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/admission-saved-mobile.png) |
| Membership administrator · `additional-affiliate` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/verify-affiliation.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/verify-affiliation-mobile.png) |
| Membership administrator · `verified-affiliate` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/grant-representation.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/grant-representation-mobile.png) |
| Membership administrator · `granted-managed-holding` | [Desktop](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/representative-granted.png) | [Mobile](split-mockups/phase-2/work/admin/memberships/mem_delivery_northline/representative-granted-mobile.png) |
| Direct admission recorded | [Desktop](people-memberships-mockups/admission-recorded.png) | [Mobile](people-memberships-mockups/admission-recorded-mobile.png) |
| End a membership | [Desktop](people-memberships-mockups/end-membership.png) | [Mobile](people-memberships-mockups/end-membership-mobile.png) |
| End representation | [Desktop](people-memberships-mockups/end-representation.png) | [Mobile](people-memberships-mockups/end-representation-mobile.png) |

#### admin-authority

**Authority** · `/work/admin/authority` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L643)

Manage scoped permissions for people and teams. The add and revoke reviews appear above the filtered grant list and retain its selection. Organization representation is reviewed separately on the [membership record](#admin-member). Delegable choices come from the selected scope. Proposal review is team-scoped and publication management is workspace-scoped.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/authority-grants`](openapi.yaml#L3299) · `listAuthorityGrants` | Browser only |
| [`POST /api/v1/admin/authority-grants`](openapi.yaml#L3323) · `createAuthorityGrant` | Browser only |
| [`POST /api/v1/admin/authority-grants/{grantId}/revoke`](openapi.yaml#L3433) · `revokeAuthorityGrant` | Browser only |
| [`GET /api/v1/admin/authority-grants/participant-options`](openapi.yaml#L3398) · `listAuthorityParticipantOptions` | Browser only |
| [`GET /api/v1/teams`](openapi.yaml#L738) · `listTeams` | Browser only |
| [`GET /api/v1/admin/authority-grants/delegation-options`](openapi.yaml#L3363) · `getAuthorityDelegationOptions` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/authority/index.png) | [Mobile](mockups/work/admin/authority/mobile.png) |
| Add grant | [Desktop](mockups/work/admin/authority/add-grant.png) | [Mobile](mockups/work/admin/authority/add-grant-mobile.png) |
| Revoke grant | [Desktop](mockups/work/admin/authority/revoke-grant.png) | [Mobile](mockups/work/admin/authority/revoke-grant-mobile.png) |

The operator comparison uses four saved grants. The Operations form displays all delegable permissions for that scope and selects both proposal-review permissions. The browser switches scopes, verifies the saved grant and revocation, and confirms that choosing a participant from a later result page resets pagination.

#### admin-identity

**Identity connections** · `/work/admin/identity` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L705)

This route configures, tests, and disables provider connections. Editing uses provisioned issuer, client, and credential choices. The saved revision is checked again on submission. Disable opens a focused review above the provider record. A failed or disabled connection keeps the independent Teamseed sign-in available. The page lists available recovery cases for operator review. [Identity recovery scope](#identity-and-membership-projections)

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/identity-connections`](openapi.yaml#L4028) · `listIdentityConnections` | Browser only |
| [`PUT /api/v1/admin/identity-connections/{connectionId}`](openapi.yaml#L4085) · `saveIdentityConnection` | Browser only |
| [`POST /api/v1/admin/identity-connections/{connectionId}/verify`](openapi.yaml#L4121) · `verifyIdentityConnection` | Browser only |
| [`POST /api/v1/admin/identity-connections/{connectionId}/disable`](openapi.yaml#L4156) · `disableIdentityConnection` | Browser only |
| [`GET /api/v1/admin/identity-recoveries`](openapi.yaml#L4191) · `listIdentityRecoveryCases` | Browser only |
| [`GET /api/v1/admin/identity-connections/{connectionId}/options`](openapi.yaml#L4056) · `listIdentityConnectionOptions` | Browser only |
| [`GET /api/v1/admin/organization/sign-in`](openapi.yaml#L3971) · `getSignInSettings` | Browser only |
| [`PUT /api/v1/admin/organization/sign-in`](openapi.yaml#L3990) · `saveSignInSettings` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/identity/index.png) | [Mobile](mockups/work/admin/identity/mobile.png) |
| Broker disabled | [Desktop](mockups/work/admin/identity/broker-disabled.png) | [Mobile](mockups/work/admin/identity/broker-disabled-mobile.png) |
| Broker test failed | [Desktop](mockups/work/admin/identity/broker-test-failed.png) | [Mobile](mockups/work/admin/identity/broker-test-failed-mobile.png) |
| Disable connection | [Desktop](mockups/work/admin/identity/disable-connection.png) | [Mobile](mockups/work/admin/identity/disable-connection-mobile.png) |
| Edit connection | [Desktop](mockups/work/admin/identity/edit-connection.png) | [Mobile](mockups/work/admin/identity/edit-connection-mobile.png) |
| Test sign in | [Desktop](mockups/work/admin/identity/test-sign-in.png) | [Mobile](mockups/work/admin/identity/test-sign-in-mobile.png) |

The browser compares the saved loopback issuer and recorded test times. It exercises a successful broker check, a failed check, disabling Platfolio, and the independent Teamseed sign-in. A separate editor fixture aligns the app’s configured issuer with Keycloak’s discovery issuer and verifies a save using the provisioned option and expected revision. [Keycloak hostname configuration](https://www.keycloak.org/server/hostname)

#### admin-identity-recovery

**Identity recovery review** · `/work/admin/identity/recoveries/{recoveryId}` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L665)

Review fresh proof for each account and all four impact categories before recording the disposition. While proof is missing or expired, show the records checklist and each provider’s proof status. Once both proofs are current, ballot impact shows whether either account has a frozen participation record in the workspace. The review displays category presence and keeps both participant records and their authority independent.

Only a fresh proof for the exact participant unlocks the account summary. The identity administrator also needs membership authority for holdings and organization labels.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/identity-recoveries/{recoveryId}`](openapi.yaml#L3646) · `getIdentityRecoveryCase` | Browser only |
| [`POST /api/v1/admin/identity-recoveries/{recoveryId}/disposition`](openapi.yaml#L3668) · `recordIdentityRecoveryDisposition` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Identity recovery review | [Desktop](mockups/work/admin/identity/identity-recovery-review.png) | [Mobile](mockups/work/admin/identity/identity-recovery-review-mobile.png) |

The visual gate pins a recovery with one fresh Teamseed proof and one pending Platfolio proof. The operator sees the verified investor holding, the saved proof and expiry times, and all four impact categories. The live checks also exercise expiry, verification of the second account, and recording a disposition that preserves both accounts separately.

#### admin-policies

**Voting policies** · `/work/admin/policies` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L721)

The product presents one cooperative-wide voting policy and its editions. The heading uses the exact version’s ordinal when the reader can open that edition. Start an amendment in the [policy editor](#document-revision), or evaluate a sample ballot. [Policy selection scope](#cooperative-voting-policy).

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/voting-policies`](openapi.yaml#L1949) · `listVotingPolicies` | Browser only |
| [`GET /api/v1/voting-policies/{policyVersionId}`](openapi.yaml#L1977) · `getVotingPolicy` | Browser only |
| [`POST /api/v1/voting-policy-evaluations`](openapi.yaml#L2000) · `evaluateVotingPolicy` | Browser only |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1100) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L289) → [Exact document edition](#document-version) |
| [`GET /api/v1/chambers`](openapi.yaml#L1902) · `listChambers` | Browser only |
| [`GET /api/v1/voting-policy/caretaker`](openapi.yaml#L2783) · `getBylawAmendmentCaretaker` | Browser only |
| [`POST /api/v1/voting-policy/caretaker/commencement`](openapi.yaml#L2809) · `recordBylawAmendmentCommencement` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/policies/index.png) | [Mobile](mockups/work/admin/policies/mobile.png) |
| Sample outcome | [Desktop](mockups/work/admin/policies/sample-outcome.png) | [Mobile](mockups/work/admin/policies/sample-outcome-mobile.png) |

The visual fixture pins the operator to the designated policy's first edition and shows its inclusive approval and quorum thresholds. The browser tests the sample with all four chambers and exercises the rejected and below-quorum outcomes. Each evaluation preserves the exact stored edition.

The Riverbend exact policy card opens the saved v2 and gives authorized operators **Test with sample votes**. That sandbox uses the edition in force and its five saved chamber labels, including a label preserved across a registry rename. Unsaved amendments have their own test entry in the [policy editor](#document-revision). The gate checks that adjusting sample counts leaves the saved edition intact and that a verified applicant cannot open policy administration.

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Policy operator · `adopted-five-chamber-policy` | [Desktop](split-mockups/phase-2/work/admin/policies/policy-current.png) | [Mobile](split-mockups/phase-2/work/admin/policies/policy-current-mobile.png) |
| Policy operator · `five-chamber-sample` | [Desktop](split-mockups/phase-2/work/admin/policies/policy-sandbox.png) | [Mobile](split-mockups/phase-2/work/admin/policies/policy-sandbox-mobile.png) |

#### admin-publications

**Publications** · `/work/admin/publications` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L689)

The default list links directly to citable editions. **Manage publication records** from [Administration](#administration) opens the management view. Operators select the exact source, create a private preview, or review a permitted withdrawal. The review and receipt distinguish the edition being withdrawn, an earlier exact link that remains citable, and the official edition that stays in force. Visitors use [public readers](#public-edition).

The withdrawal review displays the exact public address before asking for the reason. The confirmation and refreshed row show the recorded UTC withdrawal time. The visual fixture pins the v3 and v4 publication dates and tests both the exact withdrawal and continued access to the earlier citable edition. It also checks that a publisher with preview authority alone cannot open the withdrawal form.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/publications`](openapi.yaml#L2364) · `listPublications` | Browser only |
| [`POST /api/v1/publication-previews`](openapi.yaml#L2393) · `createPublicationPreview` | Browser only |
| [`POST /api/v1/publications/{publicationId}/withdraw`](openapi.yaml#L2501) · `withdrawEdition` | Browser only |
| [`GET /api/v1/documents`](openapi.yaml#L918) · `listDocuments` | [`teamseed_search_knowledge`](mcp.yaml#L176) → [Knowledge](#knowledge) |
| [`GET /api/v1/decisions`](openapi.yaml#L2281) · `listDecisions` | [`teamseed_list_decisions`](mcp.yaml#L577) → [Decisions](#decisions) |
| [`GET /api/v1/decisions/{decisionId}`](openapi.yaml#L2340) · `getDecision` | [`teamseed_get_decision`](mcp.yaml#L608) → [Decision](#decision) · [`teamseed://decisions/{decisionId}`](mcp.yaml#L132) → [Decision](#decision) |
| [`GET /api/v1/documents/{documentId}/versions/{versionId}`](openapi.yaml#L1095) · `getDocumentVersion` | [`teamseed_get_document_version`](mcp.yaml#L282) → [Document edition](#document-version) · [`teamseed://documents/{documentId}/versions/{versionId}`](mcp.yaml#L123) → [Document edition](#document-version) |

**Mockups**

The Riverbend withdrawal review shows the exact configured external public address. [Phase 1 visual matrix](split-review.md#phase-1-image-review)

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/publications/index.png) | [Mobile](mockups/work/admin/publications/mobile.png) |
| Edition management | [Desktop](mockups/work/admin/publications/edition-management.png) | [Mobile](mockups/work/admin/publications/edition-management-mobile.png) |
| Edition withdrawn | [Desktop](mockups/work/admin/publications/edition-withdrawn.png) | [Mobile](mockups/work/admin/publications/edition-withdrawn-mobile.png) |
| Publication queue | [Desktop](mockups/work/admin/publications/publication-queue.png) | [Mobile](mockups/work/admin/publications/publication-queue-mobile.png) |
| Select decision | [Desktop](mockups/work/admin/publications/select-decision.png) | [Mobile](mockups/work/admin/publications/select-decision-mobile.png) |
| Select document | [Desktop](mockups/work/admin/publications/select-document.png) | [Mobile](mockups/work/admin/publications/select-document-mobile.png) |
| Withdraw edition | [Desktop](mockups/work/admin/publications/withdraw-edition.png) | [Mobile](mockups/work/admin/publications/withdraw-edition-mobile.png) |

#### publication-preview

**Preview public edition** · `/work/admin/publications/previews/{previewId}` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L701)

Current, blocked, expired, renewed, and published are states of this route. A document and its adoption decision can each have a distinct publication. Expiry recovers the exact source and reviewed slug. A valid preview reopens and distinguishes the current or earlier public edition after refresh. A document preview shows the exact edition number beside its public address and in the visitor view. The decision preview shows the recorded decision date and typed edition link only while its exact saved relationship is publicly readable.

The visual fixture sets the v4 effective time, creates an expiring preview, and renews it against the same source and public address. Withdrawing the related bylaws produces a `projection_changed` response. The refreshed and published references use the saved projection without the withdrawn link. The decision preview is created after v4 is published so it can cite that exact public edition, and the live checks cover the loss of that citation after withdrawal.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/public/workspace`](openapi.yaml#L194) · `getPublicWorkspaceProfile` | — |
| [`GET /api/v1/publication-previews/{previewId}`](openapi.yaml#L2427) · `getPublicationPreview` | Browser only |
| [`POST /api/v1/publication-previews/{previewId}/publish`](openapi.yaml#L2462) · `publishEdition` | Browser only |

**Mockups**

The Riverbend published receipt and visitor view use the exact external address. [Phase 1 visual matrix](split-review.md#phase-1-image-review)

Fixture `/work/admin/publications/previews/preview_supplier_onboarding_v4`

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/index.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/mobile.png) |
| Preview changed | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/preview-changed.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/preview-changed-mobile.png) |
| Preview expired | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/preview-expired.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/preview-expired-mobile.png) |
| Published | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/published.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/published-mobile.png) |
| Waiting | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/waiting.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4/waiting-mobile.png) |

Fixture `/work/admin/publications/previews/preview_supplier_onboarding_v4_decision`

| State | Desktop | Mobile |
| --- | --- | --- |
| Decision preview | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4_decision/decision-preview.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4_decision/decision-preview-mobile.png) |

Fixture `/work/admin/publications/previews/preview_supplier_onboarding_v4_renewed`

| State | Desktop | Mobile |
| --- | --- | --- |
| Preview renewed | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-renewed.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-renewed-mobile.png) |
| Preview updated projection | [Desktop](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-updated-projection.png) | [Mobile](mockups/work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-updated-projection-mobile.png) |

#### admin-audit

**Audit** · `/work/admin/audit` · `operator` / `authorized_operator` · [Sitemap](sitemap.yaml#L776)

Audit shows permitted actor, sponsor, and target labels with access to the stored IDs. Reviewers can open event details, follow an exact candidate’s agent handoff from [proposal review](#proposal-review), or open an argument’s visibility history from [deliberation](#proposal). These views filter the operator’s authorized audit results.

The focused moderation view links the readable candidate edition and opens the exact original argument revision. It shows the previous visibility when recorded. The authorized proposal, candidate, and argument filters apply before pagination.

The Riverbend moderation record uses the shared Audit layout. It shows the actor’s authorized workspace name, the originally recorded chamber label, the exact revision ID and candidate link, the time, the visibility change, and the reason. The gate checks that an audit reader without moderation authority cannot read a restricted argument’s events or receive its recorded chamber name. [Review artwork](split-mockups/phase-2.html?state=audit)

The visual fixture pins the recent event order, the expanded decision, two handoff events, and both visibility transitions. It verifies the exact edition and stored IDs, follows the original argument revision, and exercises role denial and cursor navigation. A publication event opens its public permalink while that record is available and opens the authorized publication record after withdrawal.

| OpenAPI operation | MCP binding |
| --- | --- |
| [`GET /api/v1/admin/audit`](openapi.yaml#L4021) · `listAuditEvents` | Browser only |

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Default | [Desktop](mockups/work/admin/audit/index.png) | [Mobile](mockups/work/admin/audit/mobile.png) |
| Agent handoff events | [Desktop](mockups/work/admin/audit/agent-handoff-events.png) | [Mobile](mockups/work/admin/audit/agent-handoff-events-mobile.png) |
| Argument visibility event | [Desktop](mockups/work/admin/audit/argument-visibility-event.png) | [Mobile](mockups/work/admin/audit/argument-visibility-event-mobile.png) |
| Event details | [Desktop](mockups/work/admin/audit/event-details.png) | [Mobile](mockups/work/admin/audit/event-details-mobile.png) |

[Phase 2 role, fixture, and interaction](split-phase-2-review.md#visual-references)

| State | Desktop | Mobile |
| --- | --- | --- |
| Audit operator · `moderation-after-rename` | [Desktop](split-mockups/phase-2/work/admin/audit/audit.png) | [Mobile](split-mockups/phase-2/work/admin/audit/audit-mobile.png) |

### Connected and external surfaces

[MCP client walkthroughs](#mcp-client) · [Employee system](#employee-recruiting)

#### mcp-client

**MCP client and HTTP walkthroughs** · `/mcp` · Native transport and external client studies

`POST /mcp` is the protocol transport. The mockups show an external client and example HTTP or MCP responses. Follow [grants](#agent-grants), [exact editions](#document-version), [proposal review](#proposal-review), and [measure reporting](#measure) for operation-level bindings. [Export result](#knowledge-export).

The maintainer approved a visual exception for the eight external client images. The gate still requires live discovery, access denial, exact draft handoff, safe retry, and export checks. [Approved exceptions](https://github.com/fractalsynapse/teamseed/blob/main/tests/visual/exceptions.json)

**Protocol** · [MCP transport and authorization](mcp.yaml#L10) · [MCP tool catalog](mcp.yaml#L259).

##### MCP resource templates

Each template addresses individual records by ID. Teamseed checks access on every resource read. [Resource access policy](mcp.yaml#L252).

| Resource URI template | Resolves to | Page |
| --- | --- | --- |
| `teamseed://knowledge-xml/series/{seriesId}` | The authorized current XML link and preview. [Resource binding](mcp.yaml#L178) | [Knowledge XML](#knowledge-xml) |
| `teamseed://knowledge-xml/snapshots/{snapshotId}` | Metadata for an exact XML snapshot. [Resource binding](mcp.yaml#L188) | [Knowledge XML](#knowledge-xml) |
| `teamseed://documents/{documentId}/versions/{versionId}` | The exact edition of a document. [Resource binding](mcp.yaml#L198) | [Document edition](#document-version) |
| `teamseed://decisions/{decisionId}` | A recorded governance decision. [Resource binding](mcp.yaml#L207) | [Decision detail](#decision) |
| `teamseed://knowledge-exports/{exportId}` | The complete saved knowledge pack and its edition manifest. [Resource binding](mcp.yaml#L216) | [Knowledge](#knowledge) |
| `teamseed://measures/{measureId}/observations/{observationId}` | The exact observation with its recorded strategy edition and target. [Resource binding](mcp.yaml#L225) | [Measure detail](#measure) |
| `teamseed://documents/{documentId}/progress-updates/{updateId}` | An attributed report pinned to one goal or strategy edition. [Resource binding](mcp.yaml#L234) | [Goal Updates](#document) · [Strategy progress](#strategy-progress) |
| `teamseed://projects/{projectId}` | The authorized project profile and its optional overview Markdown. [Resource binding](mcp.yaml#L244) | [Project detail](#project) |

The tool catalog also gives authorized agents access to [proposals and arguments](#proposal) and [measure reporting](#measure). Follow the [export and observation bindings](#export-and-observation-bindings) for the corresponding HTTP operations.

**Mockups**

| State | Desktop | Mobile |
| --- | --- | --- |
| Draft access denied | [Desktop](mockups/mcp/draft-access-denied.png) | [Mobile](mockups/mcp/draft-access-denied-mobile.png) |
| Draft handoff | [Desktop](mockups/mcp/draft-handoff.png) | [Mobile](mockups/mcp/draft-handoff-mobile.png) |
| Draft status unknown | [Desktop](mockups/mcp/draft-status-unknown.png) | [Mobile](mockups/mcp/draft-status-unknown-mobile.png) |
| Knowledge export result | [Desktop](mockups/mcp/knowledge-export-result.png) | [Mobile](mockups/mcp/knowledge-export-result-mobile.png) |

#### employee-recruiting

**Employee recruitment and provisioning** · External service boundary

The recruiting page and résumé handling belong to the employee workflow. Teamseed uses the provisioned account and shows [employee membership](#membership-request).

**Mockups** · External workflow. The portal handoff is represented by [Teamseed login](#provider-teamseed-login) and [Account Membership](#membership-request).

## Knowledge export

The signed-in header opens export on [Knowledge](#knowledge). The workspace snapshot uses authorized approved editions in force at one cutoff. Retain each pack for the lifetime of its workspace and recheck access on every read. Teamseed applies no size limit to the pack or its MCP response. The authenticated download streams the complete saved Markdown. **Export knowledge** on the public library streams current publications from all or selected shelves at the time of download. [Workspace export policy](mcp.yaml#L78) · [Export workflow](workflows.md#export-current-approved-knowledge) · [Export states](mockups/README.md#export-approved-knowledge)

### Export and observation bindings

| Workflow and page | HTTP operation | MCP binding | Review mockups |
| --- | --- | --- | --- |
| [Export approved knowledge](workflows.md#export-current-approved-knowledge) from [Work Home](#workspace), [Knowledge](#knowledge), or an [effective strategy edition](#document-version) | [`POST /api/v1/knowledge-exports`](openapi.yaml#L1150) · `createKnowledgeExport` | [`teamseed_export_knowledge`](mcp.yaml#L638) | [Workspace export](mockups/work/knowledge/export.png) · [MCP result](mockups/mcp/knowledge-export-result.png) |
| Reopen a snapshot on [Knowledge](#knowledge) or in the [MCP client](#mcp-client) | [`GET /api/v1/knowledge-exports/{exportId}`](openapi.yaml#L1187) · `getKnowledgeExport` | [`teamseed://knowledge-exports/{exportId}`](mcp.yaml#L141) returns the full manifest and Markdown. | [Earlier snapshot](mockups/work/knowledge/earlier-snapshot.png) · [Access changed](mockups/work/knowledge/snapshot-access-changed.png) |
| Stream that snapshot’s full Markdown from [Knowledge](#knowledge) or an authorized client | [`GET /api/v1/knowledge-exports/{exportId}/file`](openapi.yaml#L1216) · `downloadKnowledgeExport` | The streamed file matches the Markdown and checksum from the export resource. | [Interrupted download](mockups/work/knowledge/download-interrupted.png) |
| Download current publications as Markdown | [`GET /api/v1/public/knowledge-export`](openapi.yaml#L236) · `downloadPublicKnowledgeExport` | Public HTTP download | [Public library and current export workflow](#public-record) |
| [Use results to change direction](workflows.md#use-results-to-change-direction) by following a citation to [Measure detail](#measure) | [`GET /api/v1/measures/{measureId}/observations/{observationId}`](openapi.yaml#L2742) · `getObservation` | [`teamseed://measures/{measureId}/observations/{observationId}`](mcp.yaml#L150) | [Agent observation](mockups/work/progress/measures/measure_supplier_review_duration/agent-observation.png) · [Late observation](mockups/work/progress/measures/measure_supplier_review_duration/late-observation.png) |

### Progress reporting and Actions

The P8.2 contract authorizes connected reporters, adds version-pinned narrative updates, and retires Actions. Project trackers handle operational tasks. A strategy target takes effect with its edition. Each observation preserves the historical target that applied at the time. [Approved P8.2 revision](p8-progress-reporting-contract-review.md)

| Workflow | HTTP operation | MCP binding | Page or result |
| --- | --- | --- | --- |
| Register a measure with progress management authority | [`POST /api/v1/strategies/{strategyId}/measures`](openapi.yaml#L2632) · `createMeasure` | [`teamseed_create_measure`](mcp.yaml#L1012) | [Strategy progress](#strategy-progress) lists the new measure, with any authored instructions visible on its [measure page](#measure). Set the target in [Propose revision](#document-revision). |
| Report evidence against a goal or strategy edition | [`POST /api/v1/documents/{documentId}/progress-updates`](openapi.yaml#L2803) · `recordProgressUpdate` | [`teamseed_record_progress_update`](mcp.yaml#L1081) | The response carries an exact citation and the [goal reader](#document) or [strategy report](#strategy-progress) link. |
| Review reports | [`GET /api/v1/progress/updates`](openapi.yaml#L2772) · `listProgressUpdates` | [`teamseed_list_progress_updates`](mcp.yaml#L1052) | [Progress](#progress), [Strategy progress](#strategy-progress), [Goal Updates](#document), or [exact edition](#document-version). |
| Reopen an exact report | [`GET /api/v1/documents/{documentId}/progress-updates/{updateId}`](openapi.yaml#L2842) · `getProgressUpdate` | [`teamseed://documents/{documentId}/progress-updates/{updateId}`](mcp.yaml#L159) | Open the saved report through its browser link and follow the cited edition and evidence. |

### Project integration · Proposed

The [project workflow](workflows.md#link-projects-and-report-their-progress--proposed) links external delivery work to an existing strategy and attributes exact progress updates to a project. The [review packet](project-integration-review.md) maps the full fixture, interaction, role, and viewport matrix for the [approved contracts](contract-lock.json). The [implementation plan](project-integration-plan.md) sets the build and live acceptance order.

| Proposed page or state | HTTP operations | MCP binding | Review references |
| --- | --- | --- | --- |
| [Progress Overview](#progress) and [Measures](#measures) · Projects navigation | Existing `listMeasures`, `listProgressUpdates`, and `listMeasureStrategyOptions` | Existing progress tools | [Progress navigation states](project-integration-review.md#progress-navigation-and-directory) |
| Projects under Progress · `/work/progress/projects` | `listProjects` | `teamseed_list_projects` | [Directory, empty, search, and archived states](project-integration-review.md#progress-navigation-and-directory) |
| New project and optional Markdown overview · `/work/progress/projects/new` | `createProject`, `listTeams`, `getDocument`, `listProjects` | Project creation and MDXEditor are browser surfaces. The contextual return uses the document read and project list. | [Creation and validation states](project-integration-review.md#profile-creation-and-management) |
| Project profile, rendered overview, reporting, edit, archive, and restore · `/work/progress/projects/{projectId}` | `getProject`, `listProjectStrategies` with `order=link_added`, `listProgressUpdates`, `getProgressUpdate`, `getMeasure`, `updateProject`, `listTeams` | `teamseed_get_project` and `teamseed://projects/{projectId}` return the overview Markdown when saved. `teamseed_list_project_strategies` and existing progress reads provide related records. Profile edits are browser operations. | [Profile, reader, and management states](project-integration-review.md#profile-creation-and-management) |
| [Strategy progress](#strategy-progress) · Projects view | `getDocument`, `getStrategyProgress`, `listProjects` with `order=link_added`, `getProject`, `createProject`, `saveStrategyProjectLink` | `teamseed_list_projects` with `strategyId` and optional `order`, `teamseed_get_project`. Link mutations are browser operations. | [Strategy and link states](project-integration-review.md#strategy-projects-and-reports) |
| Strategy updates and exact project-attributed report | `recordProgressUpdate`, `listProgressUpdates`, `getProgressUpdate` | Optional `projectId` on existing record and list tools. Exact update URI and operation stay stable. | [Strategy reporting states](project-integration-review.md#strategy-projects-and-reports) |

## Contract gaps and proposed behavior

These entries identify the implemented contract scope and the remaining external dependencies or review items.

The [remaining mockup parity review](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/remaining-mockup-parity-contract-draft.md) records the approved behavior and links its patch and lock.

The [remaining parity gap review](mockup-parity-gap-review.md) maps the two approved patches to page and mockup evidence. The [contract lock](contract-lock.json) records the exact approved revision.

### Sponsored draft handoff and governance help

The [governance workflow review](governance-workflow-review.md) shows how a saved edition reaches [Proposal review](#proposal-review), [Ballot](#ballot), and [Decision](#decision). It includes the [proposed exact draft handoff](governance-workflow-review.md#proposed-sponsor-handoff) from [Document edition](#document-version) and the [contextual help mockups](governance-workflow-review.md#proposed-help-in-the-application). The proposed references are pending review.

### OGSM goal books

The [Governance documents](#public-record) and [Knowledge](#knowledge) mockups show a Goals shelf, parent links, and Strategies filtered by goal. The [public reader](#public-edition) and [workspace reader](#document) show the saved success criterion and authorized relationships. The locked contracts define goals as versioned books and specify how objectives, goals, and strategies link and filter. [OpenAPI OGSM rules](openapi.yaml#L84) · [MCP knowledge bindings](mcp.yaml#L173) · [Contract lock](contract-lock.json)

### Public inquiries and investor entry

The [Get involved](#get-involved) and [investor](#investor-inquiries) forms share the approved inquiry operation. The local stack routes durable delivery to Mailpit. The [prospectus](#investor-prospectus) is public and the [invitation and admission](#admin-memberships) steps have their own protected operations. [Inquiry states](mockups/README.md#round-20--public-inquiries)

### Discussion and moderation

The locked [proposal](#proposal) supports ranked arguments, revision history, passage anchors, comments and replies, and thread-level moderation. [Audit](#admin-audit) retains the affected record and revision IDs alongside authorized moderation evidence. [Discussion workflow](workflows.md#make-a-case-for-or-against) · [Comment moderation studies](mockups/README.md#proposed-comment-moderation)

### Identity and membership projections

The locked contract includes account identity links, admission, representation, provider handoffs, and the [duplicate-account review](#admin-identity-recovery). Local fixtures exercise [membership](#membership-request) effective dates, activity, and sync state. Production Platfolio activity and employee [recruiting and provisioning](#employee-recruiting) depend on their respective source systems. The [invitation list](#invitations) has populated and empty mockups at desktop and mobile widths.

The locked former-representative contract adds optional fields to the exact holding in `getSession`. The receipt shortcut requires the participant’s own readable receipt from frozen participation on that holding. The totals require independent source authorization and a verified snapshot. The [operator admission evidence](#admin-member) link requires the admissions source to associate the holding with the exact recorded decision. [Contract lock](contract-lock.json)

The [Account](#account) navigation has four primary tabs. People with limited access retain Overview and Membership. Open investor invitations from [Account Membership](#membership-request).

### Measures strategy picker and status

The [Measures picker](#measures) lists all strategies the participant may use as a filter, including ones without measures. The selected strategy resolves by exact ID. Selecting or clearing it starts at the first measure page. [Approved UI parity scope](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/ui-parity-contract-draft.md) · [Contract lock](contract-lock.json)

The strategy edition owns the target and comparison. The measure shows the latest observation against the target in force. The exact observation keeps its original target, comparison, result, and saved reporting-source label. The current contract provides the measure’s unit and source label and the observation’s authenticated actor and evidence. The approved [measurement instructions and observation channel contract](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/measure-instructions-and-observation-channel-draft.md) supplies the method text and first-write channel for the measure reader. [Measure detail](#measure) · [Strategy target workflow](workflows.md#use-results-to-change-direction)

### Workspace notice count

The workspace header reads the participant’s total unread count through `getSession`. The [notices list](#notices) shows the individual read states. Marking a notice read or saving preferences refreshes the header. [Session operation](openapi.yaml#L383)

### Document and participant pickers

[Proposals](#proposals) and [Decisions](#decisions) resolve their document filters by title across pages. [Authority](#admin-authority) looks up people under separate filter and grant purposes. [Membership detail](#admin-member) lists people with current role proof from the organization’s designated source. The write rechecks eligibility after selection. [Named lookup contract](openapi.yaml#L118)

### Cooperative voting policy

The design uses one policy for the cooperative and versions its amendments. [Ballot preparation](#proposal-review) presents the version in force, and the [ballot](#ballot) keeps its pinned version. The locked API lists and reads policy versions and checks that the supplied policy is allowed. Treat the organization-wide selection rule as part of the implementation review. [Voting policy editor and ballot states](mockups/README.md#round-15--voting-policy-and-ballot-lifecycle)

The [ballot page](#ballot) links the pinned policy title and edition number to its exact edition. The number comes from the same edition as the rules in `getBallot` and stays pinned when a newer edition takes effect.

### Source cleanup

Some surviving guides still reference the retired `docs/teamseed/` material. This index follows the current repository layout. The [workflow review decisions](workflows.md#decisions-from-the-workflow-review) and [contract lock](contract-lock.json) provide the current review context.

## Acceptance walkthroughs

Use the [service guide review rubric](workflows.md#walkthroughs-for-review) and the [sitemap acceptance checkpoints](sitemap.yaml#L718). Vary the role, starting link, and viewport. Verify the version, authority, and completion evidence on each page in the path.

Run the [visual acceptance gate](local-development.md#verify-mockup-parity) through the single-stack runner. The gate reads the page catalog in order and requires fresh evidence for every indexed screen. A scenario signs in as the named role, prepares the fixture, performs the relevant interaction, and compares the resulting browser image with the linked mockup at its reference width. A page stays open when a scenario is missing, a comparison differs, or an exception still needs approval.

| Review scenario | Page path | Key invariant |
| --- | --- | --- |
| Visitor seeks a way to participate | [Public Home](#home) · [Purpose](#purpose) · [Current public reader](#public-edition) · [Get involved](#get-involved) | A visitor reaches the objective and next action without signing in to read. |
| Supplier arrives from Platfolio and wants to vote | [Sign in](#sign-in) · [Platfolio login](#provider-platfolio-login) · [Identity return](#identity-return) · [Ballot detail](#ballot) · [Proposal](#proposal) · [Vote receipt](#vote-receipt) | The target survives sign-in and the receipt matches the ballot candidate. |
| Customer wants to check membership level | [Public Membership](#membership) · [Sign in](#sign-in) · [Account](#account) · [Account Membership](#membership-request) | The linked account displays the activity source, or gives a route to verify the link. |
| Prospective investor wants to learn more | [Public Membership](#membership) · [Investor page](#investor-inquiries) | The prospectus is available before inquiry. Name and reply email suffice. |
| Employee revises a strategy after a recent observation | [Measure detail](#measure) · [Official document](#document) · [Exact document edition](#document-version) · [Propose revision](#document-revision) · [Proposal review](#proposal-review) | Recover from a changed base while preserving text, source, and review identity. |
| Investor or representative checks their ballot capacity | [Account Membership](#membership-request) · [Chambers](#chambers) · [Chamber detail](#chamber) · [Ballot detail](#ballot) · [Vote receipt](#vote-receipt) | Respect multiple capacities and closed-ballot state under the pinned voting rule. |
| Governance operator and publisher adopt a change | [Ballot detail](#ballot) · [Decision detail](#decision) · [Exact document edition](#document-version) · [Preview public edition](#publication-preview) · [Exact public reader](#public-version) | Verify the sandbox tally separately. In the binding example, adoption, effective time, and public release each have their own transition. |
| Reader or agent exports approved knowledge | [Work Home](#workspace) · [Knowledge](#knowledge) · [Exact document edition](#document-version) · [Governance documents](#public-record) · [MCP client walkthroughs](#mcp-client) | Split internal and public projections by the same cutoff. Browser, HTTP, and MCP use the same artifact for a given authorized snapshot. |
| Reopen supplier onboarding before and after v4 takes effect | [Knowledge](#knowledge) · [Exact document edition](#document-version) · [Governance documents](#public-record) | The earlier pack still contains v3 and its 15-business-day target. A new pack at or after the effective instant contains v4 and its 10-business-day target. Public export follows publication timing. |
| Retry a timed-out or interrupted large export | [Knowledge](#knowledge) · [MCP client walkthroughs](#mcp-client) | An equivalent creation retry recovers the same receipt and cutoff. Reusing the key with a different selection conflicts. Every eligible book appears in the manifest, full MCP resource, and streamed file. The download retry matches the saved checksum. |
| Reopen a historical pack after later exports or a change in access | [Knowledge](#knowledge) · [Agent grants](#agent-grants) · [MCP client walkthroughs](#mcp-client) | The pack URI keeps its exact contents for the workspace lifetime. Revocation or loss of access to any included edition withholds the pack on read or replay. A fresh export reflects current scope. |
| Reopen cited evidence after the strategy changes | [Measure detail](#measure) · [Exact document edition](#document-version) · [Proposal review](#proposal-review) | A late observation made under v3 still shows target 15. An observation at v4’s effective instant shows target 10. The exact read can open a result beyond the first page. A mismatched measure ID is unavailable. |
| Reporting integration posts evidence | [MCP client walkthroughs](#mcp-client) · [Strategy progress](#strategy-progress) · [Measure detail](#measure) · [Progress](#progress) · [Official document](#document) | Preserve attribution, edition, and target at the observation time. |
| Administrator revokes a grant or membership | [Agent grants](#agent-grants) · [Membership record](#admin-member) · [Authority](#admin-authority) · [Ballot detail](#ballot) · [Audit](#admin-audit) | Recheck current authority without losing permitted history. |
| Agent reads and drafts using MCP | [Agent grants](#agent-grants) · [MCP client walkthroughs](#mcp-client) · [Exact document edition](#document-version) · [Proposal review](#proposal-review) · [Audit](#admin-audit) | An authorized draft links to the exact human review. Out-of-scope reads stay unavailable. |

## Shared design assets

| Asset | Used by |
| --- | --- |
| [Fractal Synapse wordmark](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/mockups/assets/fractalsynapse-wordmark.png) | [Public site and sign-in](#public-site-and-sign-in) |
| [Platfolio wordmark](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/mockups/assets/platfolio-wordmark.png) | [What we do](#what-we-do) |
| [Teamseed logo](../packages/ui/src/assets/teamseed-logo.png) | Default logo and browser favicon on Workspace, sign-in, the built-in reader, and the bundled Keycloak theme. |
| [Teamseed color palette](color-palette.png) | [Visual language](design.md#visual-language) |
| [Investor copy](mockups/cooperative/membership/investors/copy.md) · [Mini prospectus PDF](mockups/cooperative/membership/investors/mini-prospectus.pdf) | [Investor page](#investor-inquiries) |
| [Original mockup index](mockups/README.md) | Review rounds, approved baseline, and scenario notes |

## Knowledge XML acceptance

**Approved XML references.** The old Markdown export files and bookmarked snapshots remain available. The XML flow uses the [workflow](workflows.md#xml-knowledge-export-and-import) and [exact contract patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/knowledge-xml-contract.patch).

Use Chromium with partial raster disabled, light mode, device scale 1, English (US), and America/New_York. Desktop uses 1440 × 900. Mobile uses 390 × 844. Capture the full page after the specified interaction. Pin the fixture clock to December 13, 2026 at 10:30 a.m. ET, then advance to the shown December 14 cutoff for changed-head states. Export previews show aggregate totals and snapshot metadata. Verify the record graph against the downloaded XML. Use decoded clipboard text and exact wire bytes as interaction evidence.

[Current edition](#knowledge-xml) · [Backup and template administration](#knowledge-xml-admin) · [Founding import](#founding-setup) · [Public XML](#public-record)
