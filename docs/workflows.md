# TeamSeed workflow inventory

This guide describes the cooperative profile in [TeamSeed 0.1.3](https://github.com/fractalsynapse/teamseed/releases/tag/0.1.3), which uses TreeSeed `0.1.0-beta.19`. TeamSeed records who has authority, how members deliberate and vote, which text is in force, what can be made public, and what evidence informs the next decision. The [design index](design-index.md) maps these workflows to pages and mockups. The locked [sitemap](sitemap.yaml), [OpenAPI](openapi.yaml), and [MCP catalog](mcp.yaml) define the approved interfaces.

1. [Discover Teamseed and get access](#1-discover-teamseed-and-get-access)
2. [Find, read, and cite official knowledge](#2-find-read-and-cite-official-knowledge)
3. [Propose and deliberate](#3-propose-and-deliberate)
4. [Vote and record a decision](#4-vote-and-record-a-decision)
5. [Publish and distribute the record](#5-publish-and-distribute-the-record)
6. [Use measures as governance evidence](#6-use-measures-as-governance-evidence)
7. [Manage membership and authority](#7-manage-membership-and-authority)
8. [Repeat and automate work safely](#8-repeat-and-automate-work-safely)
9. [Use HTTP and MCP](#9-use-http-and-mcp)
10. [Operate a cooperative installation](#10-operate-a-cooperative-installation)

[Ownership split](#where-the-split-lies) · [Founding and organization settings](#repository-split-workflows-for-review) · [Chamber admission](#custom-chambers-and-admission-for-review) · [Interaction targets](#interaction-targets) · [Walkthroughs for review](#walkthroughs-for-review)

## Where the split lies

TreeSeed’s `trsd` builds and launches TeamSeed and integrates its Cordis plugins. The `cooperative` profile inherits the TreeSeed `publication` bundle, disables the standalone site and standalone transfer, account, branding, search, and notice plugins, and supplies cooperative bindings for those workflows. TreeSeed retains the runtime, gateways, shared edition and release services, and the shared UI and storage used by the bindings. TeamSeed owns its product catalog, page composition, cooperative records, and decision rules. [Cooperative profile](../profiles/cooperative/cordis.yml) · [Route ownership audit](page-ownership-audit.md) · [Remaining extraction audit](https://github.com/fractalsynapse/treeseed/blob/main/docs/extension-ownership-audit.md) · [Standalone TreeSeed workflows](https://github.com/fractalsynapse/treeseed/blob/main/docs/workflows.md) · [Mockup ownership](mockups/README.md#which-application-owns-the-artwork)

| Entry in TeamSeed | Implementation inherited from TreeSeed | Cooperative behavior supplied by TeamSeed |
| --- | --- | --- |
| **Sign in**, **Setup**, **Account**, **Notices** | Browser session and single-use OIDC handoff storage, Keycloak account-change controls, recovery proof storage, and reusable notice controls. | Local and configured broker choice, exact authorized continuations, founding claim and approval, participant linking, recovery disposition, and the cooperative choices and events shown in Account and Notices. |
| **Organization settings**, **People & memberships**, **Authority**, **Agent access** | Branding validation and settings controls, participant and grant storage, signed paging, invitation review components, and scoped access primitives. | Cooperative identity, chamber settings and admission rules, holder and representative eligibility, invitation issuance and acceptance, grants, grant scope, and proof of authority. The member is admitted to a chamber under its rules. |
| **Work**, **Team**, **Search**, **Knowledge** | Workspace shell, scoped query and cursor primitives, linked document editions, reader, citations, comparison, and editing components. | TeamSeed’s work queues and scopes, purpose, objective, goal, strategy, bylaw and policy kinds, authorized search projections, governing-edition selection, and proposal handoff. A TeamSeed team scopes work. A chamber supplies membership or voting capacity. |
| **Governance**, **Proposals**, **Ballots**, **Decisions**, **Policies** | Transaction, edition history, comparison, and effective-edition persistence. | Candidate and argument workflows, amendment and caretaker rules, electorate and private receipts, simulated and binding ballots, recorded decisions, and adoption evidence. |
| **Publications** and **Governance documents** | Release persistence, preview and withdrawal primitives, public reader components, exact citations, and download handling. | Publication eligibility, audience and field selection, the edition or decision being published, TeamSeed addresses, and the built-in or external reader choice. Adoption, effect, and publication each have their own transition. |
| **Knowledge exports**, **Historical knowledge**, **Setup import** | XML parsing, scoped snapshots, review transactions, signed paging, artifact storage, and identity restore operations. | The approved cooperative export formats, authority and record projections, backup graph, sanitized founding templates, setup import and recovery modes, and the reviewed administrator binding. |
| **Progress**, **Measures**, **Projects**, **Audit** | Project records and editor, generic record rows and pagers, audit directory projections, and signed pagination. | Strategy links, target interpretation, dated evidence, recorded reporting provenance, and permission-filtered audit events and labels. |
| **HTTP**, **MCP**, and **CLI** | Both gateways, shared operation dispatch, launch and readiness, and command registration. | TeamSeed’s HTTP contract and authenticated agent tools, the cooperative operation and authority bindings, and the `trsd setup credential` command. |

For the same authoring task, a TreeSeed editor saves a book edition, then a publisher can add that exact edition to a collection release. In TeamSeed, an author prepares a candidate, a reviewer opens deliberation, and eligible members can vote on it. The recorded decision can make that edition effective. An authorized publisher then reviews its public projection. TreeSeed collection releases are read at `/read/{slug}/{release}`. TeamSeed exact publications use `/record/{slug}/versions/{versionId}`. [TeamSeed publication states](design-index.md#publication-preview)

## Repository split workflows for review

These workflows cover organization configuration, public handoffs, and the founding sequence in the released profile. The first review packet preserves their earlier design decisions. [Split ownership and first review packet](split-review.md)

### Manage the organization profile and public reader

An operator with workspace-wide authority administration opens **Administration → Organization settings**. Show the saved cooperative name, Teamseed origin, and where public records are currently read. Edit the name and choose the built-in reader or the configured independent website. Show the destination beside the choice. Operator authority over a single team gives no access to these settings.

Save from the same screen and show the recorded result and current public reader address. Retain the edits and the current saved address if saving fails. Offer a retry with the same request key when the result is unknown. When another operator has saved a newer revision, ask the operator to reload the saved settings before applying their changes. The public name appears on the next eligible workspace and sign-in read. **Done when** the operator can verify the saved settings and open the intended public library.

### Set cooperative branding and sign-in options

An authorized administrator opens **Organization settings → Branding**, selects a PNG, and saves the previewed slot. A concurrent change preserves the selected file and offers **Review current settings** before retry. A separate favicon takes precedence over the logo. With no wordmark, the header shows the cooperative name.

An identity administrator opens **Sign-in options** to edit the page heading, labels, guidance, and order. A connection uses the credentials provisioned in Keycloak for its stable provider key. Test the exact connection before enabling it. Sign-in always offers the local account path. [Branding and sign-in design](branding-split-review.md)

When editing a broker, show its approved HTTPS issuer, saved client ID, provisioned credential label, and current verification state. Saving returns to Sign-in options with a receipt and clears verification for the changed connection. The local HTTP demo remains available for its configured user journey and shows its current state with a return link in the editor.

### Follow a public record and return to the member portal

A visitor opens the current library, a pinned edition, or a public citation. The built-in reader serves Teamseed’s published projection. With a separate website, the same relative record paths resolve on the configured public origin. The website reads the current or exact publication from Teamseed. It displays a public 404 for a hidden or withdrawn edition and a retryable unavailable state for a temporary service failure.

A member follows a portal link into Teamseed. Teamseed verifies the session or resumes an allowlisted record after sign-in. Publishing, withdrawal, and public export recheck the same publication visibility. Saved workspace exports keep the bytes and citations previously recorded. **Done when** an exact citation reaches the same edition and a member deep link resumes the authorized task.

### Open the Fractal Synapse website from Teamseed

From sign-in, use **Public site** or the wordmark to visit the corporate homepage. In linked-account recovery, **Contact Fractal Synapse** opens the website’s contact form with the account access topic selected. From Account Membership, **Learn about investor membership** opens the website’s prospectus and inquiry page when the link is available for that member. These handoffs apply to Fractal Synapse with external reader mode selected and the corresponding site paths configured. With the built-in reader, the masthead points to the public library. Provider verification and membership authority remain in TeamSeed. **Done when** each configured link opens its expected page and the recipient can return to the original TeamSeed task. [Contract and reference map](split-review.md#phase-4-website-handoffs)

### Establish the cooperative and invite members

Start with a short statement of why the cooperative exists. Use Teamseed to develop its objectives, draft its bylaws, define its chambers, and test and refine its voting rules. Record approval evidence at the final Review step, when the exact drafts are ready to ratify.

Use the question-mark button beside the heading for help at each step, from sign-in and verification through the founding receipt. The help opens over the current step. Closing it leaves your unsaved entries in place.

The operator runs `trsd setup credential` in the installation and provisions a bundled Keycloak account if the founder needs one. Open **Set up Teamseed**, sign in, and send the native verification email if the account is unverified. Open the provider’s link and return to setup. Check the displayed account and claim the installation with the one-use credential. An expired sign-in returns to bundled verification. An unused expired credential can be replaced by the operator. A claim in another account directs the visitor to sign in with the account that started setup. [First-run instructions](local-development.md) · [Provider verification states](split-phase-3-review.md#native-keycloak-verification-supplement)

Active editing, setup requests, and saves renew the one-hour inactivity window. A signed-in setup session lasts at most eight hours from verification. Sign in again to return to the same permitted step or exact private reader. Saved drafts remain available after sign-in.

Save the cooperative name, purpose, and ordered core objectives. Open objective editors from their title bars. Draft **Founding bylaws** as one book. Select an article or section, use **Edit** or **Changes**, and use the same icon to enter or leave full screen. Import a Markdown file through **Import bylaws (.md)** and confirm the detected book before saving. Add a section after the current one or reorder sections in the working copy. **Save and continue** makes one exact save and opens **Chambers**. Use **Draft history** to reopen and compare earlier saves.

Add the chamber names and link each chamber to sections in the exact saved bylaws. Read the sections in place and resolve changed or removed citations. In each chamber set up human review, plan a connected system, or defer admission settings. Continue to **Voting policy**, configure the organization-wide rules from those chambers, and test with sample votes. The test evaluates the policy tally and identifies separate approvals for the authorized body to check.

Open **Help: Configure the voting policy** beside the page title for examples of weighted shares and chamber consent and an explanation of each control. For chamber consent, choose the participating chambers and mark at least one chamber’s consent as required. Each required chamber must meet its own quorum and approval threshold. Use **Test with sample votes** before saving. Closing help preserves unsaved edits.

**Save draft** keeps incomplete rules and lists what still needs attention. Use **Require consent** beside each chamber whose approval the bylaws require. Leave it unchecked for participating chambers whose approval is optional. When the configuration is complete, **Save and continue** opens Review to record approval evidence for that exact version. Review links back to any saved configuration that still needs work.

Use **Offer abstention** to let members cast an abstention in any chamber. A cast abstention contributes to turnout. A skipped ballot adds no turnout. Each chamber’s **Approval counts** setting determines how abstentions affect its approval percentage. Under **Separate member approvals**, link any bylaw clauses that require an additional approval, such as a separate patron-member tally. The sample result shows which references still need separate verification.

Under **Abstentions, ties, and members in multiple chambers**, set how many votes a person with more than one eligible capacity can cast, who can see the finalized chamber totals, and when an adopted edition takes effect. The field hints explain what each choice controls. The voting help walks through the options, including the separate publication review and what happens if a scheduled date passes before the ballot is finalized.

Open **Bylaw amendments** in the voting participation settings to configure consent separately for revisions of the governing bylaws. Choose the required chambers, their voting weights and quorum, and an approval threshold strictly greater than half of counted voting power. Run the ordinary and amendment samples independently. Only the initial founding policy can enable caretaker activation.

The founder can request scoped bylaw suggestions after saving the purpose, or structured rule suggestions after saving the bylaws and chambers. Issue a grant for the saved draft and revoke it when the task ends. Compare suggestions with the pinned base and current values. Carry selected wording or rules into the working copy and save as the founder. A stale save preserves the edits for review. Sign-in resumes the permitted step or the exact private record.

If Review reports drafting notes, open the flagged section directly in the bylaws editor. Resolve any wording that belongs in the bylaws and remove the notes from the working copy before saving. The earlier draft, with its notes, remains available in Draft history. Confirm any separate approval citations against the current draft and record evidence against the exact reviewed versions. When all prerequisites are met, confirm the exact founding setup before recording.

In **Review**, verify the saved purpose and objectives, exact bylaws, chamber citations, and exact voting configuration. Open **Help: Record founding approvals** for examples of the dates and source references to enter. Use the actual decision dates and identify the records that approved those exact versions. If one record covers both approvals, cite the applicable item for each. If an approval is pending, leave its evidence blank and return after the decision. Saving evidence records the source. **Record founding setup** initializes the cooperative after you confirm the exact inputs. An interrupted save resumes at the first incomplete step. A lost completion response recovers the same receipt. The receipt links the exact official records and source drafts. **Done when** the founder can reopen the receipt and an admitted member can participate in a regular binding ballot under the initial policy. [Setup workflow and recovery](founding-setup-redesign-review.md#workflow)

On the completed receipt, read the full recorded wording in **Purpose** and open objectives by title from the separate Objectives panel. Open the saved bylaws and voting policy from their own panels. Open **Approval reference** on either governing record to see the saved evidence. A chamber row shows its recorded admission status and opens a list of linked article titles. Open an article to see its exact section links. Returning from a section restores the chamber, article, and reading position. Use **Manage people & memberships** to start first admission or **Invite a member** if an invitation chamber is available. [Founding receipt states](founding-receipt-review.md)

An authorized operator opens Memberships to invite an individual or organization representative into a selected chamber. The recipient verifies their account and accepts the invitation. The chamber’s admission rule determines whether the operator can approve it or must record a governing decision. A representative gets capacity through separate verified authority. **Done when** the member sees the admitted holding and the next eligible ballot explains their chamber and capacity.

### Run a bylaw amendment ballot

An operator prepares a revision from the governing bylaws and opens **Prepare ballot** after deliberation. The preview identifies required and exempt chambers and their projected eligibility. At opening, the ballot freezes the pinned policy, required chambers, and eligible slots. During caretaker, a chamber becomes required once it reaches the founding minimum of distinct eligible voting members. An organization counts once. The requirement stays after members leave. When no chamber is required, the ballot cannot meet quorum.

A workspace administrator uses **Administration → Voting policy** to inspect the start, activation, and sunset. Record the actual commencement of business once, with an evidence reference, before beginning business. The exception ends when all configured chambers activate or on the first anniversary of commencement, whichever is earlier. The saved record preserves the evidence on ballots that already opened.

After the ballot closes, each required chamber must meet quorum and exceed half of its counted voting power or meet the exact stricter threshold. The authorized finalizer of a passing binding amendment confirms the required separate member approvals and cites their evidence before recording the decision. **Done when** the decision opens the pinned record and authorized readers can see the frozen consent result. The private approval evidence is available to authorized human finalizers. Agent tools can suggest voting rules during setup and read authorized decision evidence under existing grants.

## Custom chambers and admission for review

The maintainer approved these Phase 2 workflows. Riverbend Cooperative uses **Delivery partners** to exercise a custom chamber beyond the four legacy identifiers. [Review packet and contract revision](split-phase-2-review.md)

### Set up a chamber

An operator with workspace-wide `authority:admin` opens **Administration → Chambers → New chamber**. Enter a display name and choose **Administrator review** or **Recorded governance decision**. Teamseed assigns the stable identifier on save. The new chamber can receive invitations. It becomes eligible for a ballot when the cooperative’s adopted policy covers it. The same detail page lets the operator rename the chamber or change its admission rule. If another operator saved first, show the current record beside the unsaved changes before allowing a retry. The saved revision and the policy-in-force link give the operator evidence of completion.

The member directory shows active chambers by name. The Fractal Synapse compatibility profile keeps the released order of its four legacy entries. Other entries are ordered by name, with the stable key to break ties.

### Archive a chamber

From the chamber detail, select **Review archive**. Show blockers for active holdings, unexpired pending invitations, and any current or future-effective voting policy that names the chamber. Link to the permitted records or lists that resolve each blocker. On readable policy blockers, include the exact title, edition number, and recorded effective time. The operator can return without saving. Retry after resolving the blockers and reviewing the current revision. After archival, the exact chamber reader shows when the archive was recorded and keeps readable activity under its saved opening label. The chamber drops out of new invitation and voting-policy choices.

### Invite an individual or organization representative

A workspace-wide membership administrator opens **Memberships → New invitation**, selects a Teamseed-managed chamber, and enters the intended recipient’s email. For an organization holding, select the existing organization or record a new organization in the same workflow. Enter an independently checked affiliation reference if the recipient has no current verified affiliation. Show the destination, expiry, selected chamber, and separate affiliation requirements before issuance. Copy the saved invitation link. A retry returns the same issued invitation for the same intent.

For an eligible first-time recipient, the issued invitation queues a bundled Keycloak email to verify the destination address and set a password. The issuer can see the delivery state and retry from the saved invitation if delivery needs review. The recipient resumes the exact invitation after sign-in and verification. A wrong account can switch accounts, an expired or revoked invitation offers a return to the inviter, and an unverified organization affiliation remains unresolved. Accept the invitation to create or reopen the pending holding. Reopen an accepted invitation to confirm acceptance and follow its Membership link for the current admission outcome. For organizations, verified affiliation records who belongs to the organization. A separate grant from the membership administrator determines who can act for the holding.

### Record an admission outcome

A membership administrator opens the exact pending holding from Memberships. The record shows the rule saved when the pending holding was created. A later chamber rule change applies to new holdings. For **Administrator review**, record the admit or decline outcome, private reason, and optional member-facing explanation. For **Recorded governance decision**, open and verify the exact adopted decision that authorizes the outcome for this holding, then attach it and record the outcome. The applicant can see the pending state. The individual holder or a verified current representative of an organization holding can reopen the immutable member-facing outcome. Held or unreadable decision evidence leaves the request pending. An organization’s representative authority requires a separate grant. A changed revision requires the operator to review the current state before trying again.

Fractal Synapse keeps Platfolio customer and supplier activity, externally provisioned employee holdings, and its investor admission workflow. Existing member links, proof sources, exact outcomes, and the investor review shortcut remain usable.

### Adopt a policy that includes a chamber

An authorized editor opens the single cooperative voting policy, proposes its next edition, and selects active registry entries for the chamber rules. Either existing aggregation model can include custom chambers. Test the draft with sample votes for the selected chambers and inspect the exact rules. Submit the amendment through normal human deliberation and voting under the existing policy. The adopted edition governs subsequent eligible ballots at its effective time. A scheduled ballot shows the pinned rules and projected electorate. At opening, freeze the labels, eligible slots, and weights for every chamber in that ballot, including chambers with zero eligible slots. A later rename changes the current directory and leaves the opened ballot, receipt, decision, and recorded moderation or audit attribution readable under their saved labels.

## What the service must make easy

A visitor can tell what Fractal Synapse does and how to participate. A member can see which version is in force, how to influence the next version, and what their vote applies to. A team can export its governing strategy and cite the approved direction in its project issue tracker. A publisher can expose the authorized public edition of the same record. Agents can export, read, and cite approved knowledge and prepare proposals for human review.

The **public site** explains Fractal Synapse and serves authorized public editions. The **workspace** organizes official knowledge, member decisions, and evidence for strategy review. A person's **account** establishes identity. Their **memberships, representation, and grants** determine what they can do. One person can act in several capacities.

| Participant | Typical entry | What they need to finish |
| --- | --- | --- |
| Visitor, prospect, or reader of a shared link | Home, published record, or invitation | Understand the organization, cite a public edition, or reach the relevant participation path |
| Employee | Provisioned Fractal Synapse account or governance link | Find and export operating direction, contribute to a proposal, and vote if eligible |
| Customer | Platfolio sign-in or a decision link | Confirm membership status, find a strategy affecting customers, contribute, and vote if eligible |
| Supplier | Platfolio sign-in or a supplier proposal | Find the supplier objective and measure, debate the change, and participate in the relevant chamber |
| Prospective investor | Public Membership | Read or download the mini prospectus and send an inquiry if interested |
| Investor member | Provisioned Fractal Synapse account or governance link | See applicable records and rules, review a proposal, and participate in the applicable investor capacity |
| Organizational representative or multi-role member | Membership link or eligible ballot | Confirm the represented organization or chamber, and act only in the capacity offered by the applicable rules |
| Author, reviewer, or governance operator | Official record, review queue, or ballot | Revise, compare, moderate, open or finalize a ballot, and verify its outcome as authorized |
| Publisher or authorized reader | Decision, document, or **Export** | Publish a public edition or download approved documents within the allowed scope |
| Membership or identity administrator | Authorized administration queue | Resolve admission, role, identity, representative, or integration changes |
| Human sponsor and AI agent | Agent grant or scoped request | Export authoritative context, draft a proposal, or record an authorized observation |

An unclaimed installation starts at setup. A founded workspace can run binding ballots under its recorded rules. The local sandbox runs simulated ballots. Fractal Synapse and Riverbend references represent different installation and identity settings, so the same workflow can have different entry links or admission requirements. [Delivery and verification](architecture.md#development-and-review-sequence)

### Shared rules for every journey

- **Start with the target in hand.** A document, ballot, invitation, or decision opens directly. Session recovery returns to the same authorized destination. Apply the relevant access check after every scope change and sign-in.
- **Ask once.** Carry the document, version, chamber, and known account data into the next step. Ask a user to choose a capacity only when there is an actual choice. Request missing prerequisites at the point of use and resume when they are verified.
- **Keep the decision and its evidence together.** A member can read a diff, arguments, or the voting rule without losing the selected candidate or leaving the task. An authorized editor or publisher can review the exact output and commit from that review.
- **Preserve interrupted work.** Recover safe text and the intended target when a session expires or a request fails. If a write may already have succeeded, read its receipt or operation status before retrying. Retry the same intent with the same request key.
- **Make completion visible.** A draft reference, confirmed receipt, recorded decision, effective date, public permalink, or observation proves the corresponding outcome. Show waiting states and next steps in the same place.
- **Keep access scoped.** Filter search, previews, links, notices, and agent reads by the same authorization rules. For a hidden record, keep the return path safe and the message generic. [OpenAPI authorization rules](openapi.yaml)

## 1. Discover Teamseed and get access

The TeamSeed application serves the login, recovery, account, member portal, and governance record workflows in this section. The Fractal Synapse website serves the corporate pages, contact forms, investor prospectus, and inquiries when configured. The separate employee system owns recruiting and provisioning. These external journeys are included to show how a person reaches TeamSeed and who receives the work at each handoff. [External surfaces and visual references](design-index.md#connected-and-external-surfaces)

### Understand Fractal Synapse and choose a path

From Home or a shared public record, explain what Fractal Synapse builds, its purpose, and how the cooperative directs the company. **Get involved** leads with Platfolio and offers paths to check membership or contact Fractal Synapse about a project or supplier relationship. **Done when** the visitor can understand the organization, open a record, or continue to the relevant contact or participation path in a single action from the selected content.

### Browse and share governance documents

Open **Governance documents** to find published objectives, bylaws, strategies, decisions, or reports. Show the publication date and the edition being read. A shared edition link opens that edition directly, and **Copy citation** uses its version-specific address where available. Expose related records from the same public audience. **Done when** the reader can explain what edition they saw and share a link that opens it without authentication.

If a public address is missing, hidden, or withdrawn, use the unavailable page to return to the public library and search for an available edition. In external reader mode the website handles the public fallback. A temporary upstream outage offers retry on the website while TeamSeed remains the source of the published record. [Public fallback states](design-index.md#public-fallback)

### Contact Fractal Synapse

Open **Contact Fractal Synapse** on Get involved. A visitor arriving from the supplier card or linked-account recovery lands on the form with the appropriate topic selected. Enter a name, reply email, and message, then choose **Send message**. Fix validation errors beside the affected field. If the response is interrupted, retry the same submission with the entries preserved. Show confirmation when intake has recorded the inquiry. **Done when** the visitor can verify receipt and staff receive the inquiry through the appropriate channel. [General contact mockups](mockups/README.md#general-contact)

### Reuse a signed-in session or continue with Platfolio

An existing member opens a saved record, ballot, or public participation link. With a valid session, open the permitted destination. If sign-in is needed, a customer or supplier chooses **Continue with Platfolio**. Carry the original destination through the provider and use the account linked to the Platfolio identity. When a person becomes a Platfolio user, provision the linked account through the identity integration. If they already have a separate Fractal Synapse account, verify control before linking the two identities. **Done when** an eligible member reaches the target without registering a second account or repeating navigation.

To end the session, choose **Sign out** from the workspace. To resume a saved private link later, use the configured bundled or broker sign-in. An expired continuation offers a fresh sign-in, and a protected link is available after return only if the current account has access. [Sign-in and return states](design-index.md#sign-in)

### Start an investor conversation

A visitor follows **Learn about investor membership** from Membership. The mini prospectus downloads immediately. On mobile, **Jump to inquiry** reaches the form directly. To request a conversation, enter a name and reply email, optionally add a message, and choose **Send inquiry**. Keep entries after a recoverable error. **Done when** the visitor has the brief or sees confirmation that their inquiry was received. Staff follow up by email. Any invitation and admission follow the authorized membership workflow. [Investor inquiry mockups](mockups/README.md#investor-inquiries)

### Check a Platfolio membership

Open **Membership** to see the outcome of the activity check, membership status, and level derived from verified Platfolio activity. Eligible totals include spend, income, or public contributions as applicable under the membership rules. For an organization, show who holds the membership and what capacity the signed-in person has. Distinguish a first sync in progress from checked activity that has yet to qualify. If a sync is delayed, date the last verified totals and direct the operator to the source. Check ballot eligibility on the exact ballot. If an existing account needs to be linked, send the user directly to provider verification. **Done when** the participant can see how their status was determined and can open a chamber when eligible. [Platfolio membership mockups](mockups/README.md#platfolio-activity-and-member-capacities)

### Recruit and provision employees

A candidate uses a separate employee recruiting page to make contact and upload a résumé. The internal employee system owns acceptance, account provisioning, and membership updates. After provisioning, the employee signs in with their Fractal Synapse account and opens their work or checks the resulting membership status. **Done when** the employee can use the authorized workspace and see their employee membership. The recruiting page, hiring actions, and résumé handling belong to the employee workflow outside the account portal.

### Check your account or chamber

Use **Account** for sign-in methods and your own membership states. Each active customer, supplier, employee, or investor membership shows your capacity and links directly to its chamber when authorized. **Governance → Chambers** is the alternate entry. The chamber shows activity open for participation and recent decisions within your access. Open the exact proposal to contribute or the exact ballot to see your eligibility and voting rule. Show a roster when authorized. Where notices are enabled, keep each notice linked to the exact record that prompted it. **Done when** the participant can identify their role, open the relevant record, and see whether they can act.

### Manage notices and resume work

Open **Notices** from the signed-in header. Filter to unread notices, open the linked proposal, ballot, decision, or other available record, or mark the notice read from the list. Use **Account** to select the topics to receive. Work Home summarizes the actions that apply to the signed-in participant, including pending admission, a candidate to review, a ballot, or a readable receipt. The application checks access again when opening a notice target. [Notice states](design-index.md#notices) · [Work Home states](design-index.md#workspace)

## 2. Find, read, and cite official knowledge

### Resume governance or open a team

**Home** brings together eligible ballots, proposal reviews, and personal drafts. Open a row directly. After voting, use the ballot’s place on Home to reopen the private receipt. A pending account points to the relevant Membership status. Open **Operations** from **Your teams** and carry that scope into **Search** or **Knowledge**. **Done when** the person can resume the exact governance step or find the team’s documents. [Workspace mockups](mockups/README.md#round-12--workspace)

### Browse Knowledge or search across the workspace

Browse the governance shelves and supporting documents in **Knowledge**. From a shelf preview, open the full results and use **Previous** or **Next**. In Strategies, choose a goal to narrow the results. Keep parent links inside goal and strategy cards. Use the edition filter to find drafts or earlier versions. Use workspace **Search** to find authorized records across document, governance, and progress areas. Search opens the exact result and preserves the query, scope, and filters when you return. **Done when** the reader can reach the relevant record with its edition and scope clear. [Workspace mockups](mockups/README.md#round-12--workspace)

### Open the governing version

A reader opens a source link, searches from the workspace shell, or browses **Knowledge**. A document-level link opens the edition in force and an exact-version link opens the cited edition. Put the title, version, effective date, and status near the top. Show a current-version link for a historical edition. **Done when** the reader can say which text governs and why the edition on screen applies.

### Follow related records and copy a citation

From a strategy, use the visible **Objective**, **Governed by**, or **Measure** link. Provide direct permitted links to adoption decisions and version history. **Copy citation** includes the edition identifier. A recipient with access lands directly on the cited version. **Done when** a person can reconstruct the source from the citation without repeating a search.

### Compare editions and return to a task

Open **Versions** from the record to see the edition in force, dated historical editions, and the proposal for an open candidate. Select an edition to read its exact wording and follow the adoption decision where available. Compare the previous edition in one step or select an earlier visible edition for a longer comparison. A proposal shows **Changes only** for its pinned pair. Jump to a change by section name or use **Full document** to read the candidate in context. A member opening the comparison from a ballot returns to the same candidate and permitted ballot state. **Done when** the reader can identify what changed and when it took effect, then return to the original task. [Version history mockups](mockups/README.md#round-7--document-history-and-comparison)

## 3. Propose and deliberate

### Draft a new document or revise one in force

An authorized author uses **New document** from Knowledge or **Propose revision** from the official document. Reuse the document type, version, text, and eligible relationships. Let the author edit and enter a concise rationale in one flow. Save resumable draft work. Keep the comparison beside the editor on wide screens and below it on compact screens. **Send for review** sits with that comparison and hands off the exact candidate. **Done when** the author and reviewer can open the same draft proposal and identify the text under review.

In the supplier example, the application checklist starts at v1 and links back to the strategy. In the Supplier onboarding strategy, select the linked value inside **Onboarding commitment** to edit the draft’s Application review time target. Applying the change updates the displayed wording in the draft. The comparison highlights 15 to 10 business days once in that section. Opening the comparison and returning to the editor preserves the draft and selected section. Once submission succeeds, the author can open the review or copy its scoped link. [Authoring mockups](mockups/README.md#round-9--authoring-and-proposal-review)

### Review a proposal and open deliberation

A reviewer opens the exact draft from Work home or its handoff link. Read the candidate, change summary, evidence, and applicable permission. Open deliberation with one explicit action when ready. If the draft needs changes, send notes on that candidate and preserve the review link. If the base has changed, show the new effective version and reopen comparison with the author's text intact. **Done when** the exact candidate is open for deliberation or the author has an actionable review request.

On **Review proposal**, use **Changes only** for the comparison and **Full document** for the candidate in reading order. **Open deliberation** opens the proposal overview for the reviewed candidate. **Request changes** keeps the note with the reviewed candidate. The author opens the note, edits a new candidate, and sends it for review. The reviewer sees changes since the returned candidate first and can switch to the comparison against the edition in force. [Revision mockups](mockups/README.md#proposal-revision)

A saved document draft needs a proposal before reviewers or voters can act. From the exact draft, an authorized author or recorded sponsor chooses **Propose this draft**, checks the governing base, and enters a title and rationale. **Send for review** keeps the original edition and opens its review. **Open proposal** resumes the exact review if one exists, including after a retry. If another edition takes effect before submission, the saved draft stays readable and the handoff links to a revision of the governing edition. An agent with a scoped grant can still prepare a private proposal and give its exact review link to the sponsor. [Step-by-step guide](governance-workflow-review.md#run-a-proposal-through-voting)

Use **Help: From proposal to decision** to see the remaining stages without leaving the review. The ballot and decision also offer help about the pinned policy, participation, and when an adopted version takes effect.

### Make a case for or against

An eligible participant opens **Proposal overview** from a shared proposal link or the work queue. Read the rationale and review the pinned document in **Changes only** or **Full document**. The comparison leads into the most upvoted argument on each side. Choose **View arguments** for the complete lists. Search or filter there, then choose **Read argument** to open its popup. Use **Full screen** for longer reading. **Upvote** and the discussion follow the complete text and citations. Closing the reader restores the list’s search, filters, scroll position, and focus. To explore the other side, follow its browse link or switch sides from the list. A member can open the formal ballot separately.

Use **Add a comment** for the full argument, select a passage and choose **Comment on selection** for specific wording, or use **Reply** to continue a thread. The composer shows the exact quote and the argument revision it addresses. An author can publish a new argument revision after considering the discussion. Show the revised wording, a link to the earlier version, and the discussion with its original revision labels.

**Argue for** or **Argue against** opens the composer with that position already selected. To argue about specific wording, first select a passage in the proposal or its source document. The composer keeps the quote and source edition with the target candidate, then accepts the argument and any additional evidence. **Done when** a reader can trace an argument or comment to the exact wording being discussed and return to their review. A closed discussion shows when posting ended and any remaining next action.

### Revise a candidate or hand it back for review

An authorized author saves a new candidate privately while members deliberate on the current one. Compare the exact candidates before confirming replacement. The proposal then opens on the new version and offers a read-only link to the earlier candidate’s arguments, sources, and comments. If the base changed, preserve the author’s saved text and offer a fresh draft from the effective edition. If a scheduled or open ballot pins the candidate, preserve the draft and link to the ballot. A later candidate needs its own ballot. **Done when** the proposal clearly identifies the active candidate and every reader can tell which discussion applies to it. [Revision mockups](mockups/README.md#proposal-revision)

### Moderate an argument during deliberation

An authorized moderator opens the full argument and chooses **Manage visibility** for the whole argument or **Restrict thread** for one comment and its replies. Review the exact argument and candidate, then record the reason for restriction or restoration. Members see the arguments in their scope, ranked by upvotes on each side. A restricted thread leaves the argument, its upvotes, and its other threads accessible. Direct links outside a member’s scope lead back to the available arguments. Authorized Audit readers can trace the visibility change to the moderator, reason, time, and exact record. **Done when** the visible discussion reflects the recorded change and an authorized moderator can restore the same argument or thread. [Moderation mockups](mockups/README.md#argument-moderation)

If a chamber has been renamed, the authorized argument byline keeps the name recorded when the argument was posted. Open restriction review inside the exact argument dialog. **Keep visible** returns to the same revision with focus restored to **Manage visibility**. [Riverbend moderation reference](design-index.md#proposal)

## 4. Vote and record a decision

### Find open governance work and recent decisions

In **Governance**, open the prioritized ballot or its recorded receipt in one action. Follow a proposal open for discussion, a recent decision, or one of your chambers from the overview. Use **Proposals** to narrow by stage or document, **Ballots** to narrow by ballot state, and **Decisions** to find the recorded outcomes for a document. Change filters to start a new result set, or use **Previous** and **Next** to browse the current one. Opening a record and returning restores the list’s page, filters, and scroll position. Show personal eligibility and receipt links only for the exact ballot and authorized voter. **Done when** a member can reach the record they can act on or explain a recorded outcome and its effective date. [Governance overview and list mockups](mockups/README.md#round-10--governance-overview-and-lists)

### Prepare and open a ballot

A governance operator opens the proposal from the review queue and chooses **Prepare ballot** during deliberation. Review the opening and closing times, effective timing, and projected electorate under the cooperative-wide voting policy. Show multiple capacities and missing eligibility before opening. **Schedule ballot** pins the candidate and the one policy version currently in force. **Open ballot** does the same when opening immediately. Eligible voting slots and weights freeze when voting opens. **Done when** the operator can read back the exact candidate, schedule, and pinned policy version, and eligible voters can reach the ballot through a direct link when open. [Ballot management mockups](mockups/README.md#ballot-management)

### Review and cast a vote

A signed-in member follows the ballot link from Home, a notification, or the proposal. Keep the candidate, comparison, supporting and opposing arguments, local close time, and voting rule one link or section away. Display a single eligible capacity automatically, including the organization represented. When the member must choose a capacity, show the available chambers and how the vote would count in each. Show the member’s vote weight and the chamber’s share of the combined result as separate values. The member chooses a permitted option and submits from the reviewed ballot. Replace the submitted controls with the receipt and offer its private link for later. Use the receipt’s participation ID to identify the capacity when authorized. An already-cast, closed, or inaccessible ballot shows the allowed result and next step. **Done when** the member can verify the candidate, capacity, and time for the accepted vote and their choice stays private. [Voting mockups](mockups/README.md#round-6--supplier-onboarding-proposal-and-vote)

On the Riverbend ballot, read the pinned candidate and its changes in the first panel. The second panel contains the operator’s projected or frozen electorate, or the representative’s eligible capacity and choices. The operator can open **Review cancellation** in place. The representative can open **How votes count** and return to the same selection. [Riverbend ballot states](design-index.md#ballot)

### Finalize and understand the outcome

After close, the governance operator reviews frozen inputs and any permitted tally, then confirms finalization. Teamseed records one decision under the pinned policy. An adopted edition takes effect at the time in the decision. A rejected candidate or a ballot that missed quorum leaves the prior edition in force. A member reaches the decision from the ballot, decision notice, or linked document. If an authorized operator cancels a scheduled or open ballot, record the reason and return the proposal to deliberation. Voters keep access to their private receipts. **Done when** an authorized reader can explain the outcome and identify the governing edition as of the time they are reading it. [Member states and decision mockups](mockups/README.md#member-experience-and-decisions)

On a demo installation, finalizing a sandbox ballot records a simulated outcome and preserves the edition in force. Binding adoption requires a completed founding installation. The governance operator prepares and finalizes the ballot. Casting a vote requires an eligible membership or authorized representation at opening. [Sandbox and binding walkthrough](governance-workflow-review.md#run-a-proposal-through-voting)

In the reusable cooperative reader, open **Decisions** to return to the list or copy the saved decision citation. The outcome panel links to the exact edition, ballot, pinned policy, and proposal comparison. The chamber panel names the chambers as recorded at opening. A reader entitled to the results can expand **See vote totals** and close it without losing their place. [Decision reference](design-index.md#decision)

## 5. Publish and distribute the record

### Preview and publish an authorized edition

A publisher follows the decision or effective document link to **Preview public edition**. Reuse the exact approved text and authorized fields for the preview. Display the public title, edition, permalink, audience, and links that will appear to visitors. Show why a draft or future-effective revision is waiting when it cannot be published yet. Publish from the preview. **Done when** the publisher can open the public permalink and verify the same edition anonymously.

In the supplier onboarding example, the decision adopts v4 on December 15. **Preview public edition** shows the proposed visitor view immediately. **Publish edition** becomes available once v4 takes effect at 9 a.m. ET on December 18. V3 is the current public edition until v4 is published at 10 a.m. If the preview expires or the source, audience, address, or public projection changes, review a fresh preview before publishing. The confirmation opens the exact public edition, and **Publications** lists both the new v4 and the earlier public v3. A recorded decision can go through its own publication preview. [Publication and citation mockups](mockups/README.md#publication-and-exact-citations)

### Share or correct what the public can see

A publisher copies the public link from the receipt or published record. A visitor can use an exact edition permalink while that edition is public. Correct official text through a document revision and the applicable decision. To withdraw a public edition, select its publication record, review the exact edition and affected public addresses, then record a reason. Update public reads, search, related links, and new public exports together. If the current edition is withdrawn, its exact link and the book’s current address are unavailable. Earlier editions with independent public authorization remain reachable by exact permalink. The official decision and version in force remain available to authorized readers. **Done when** the public links and signed-in records reflect their respective states. [Withdrawal mockups](mockups/README.md#withdraw-a-public-edition)

### Export current approved knowledge

Start in **Knowledge** or from an authorized document. Choose the whole available scope or a selection of documents. Review the exact edition manifest and cutoff before downloading or copying a link. Use the workspace Markdown snapshot to keep a fixed record of what was exported. Use **Current edition** XML to give an authorized consumer a stable link for that selection, with access to exact retained snapshots. A public reader uses the public XML shelf selection and its own publication eligibility. TeamSeed’s public Markdown preview and download are also available through their locked HTTP endpoints. [Export scope and states](design-index.md#knowledge-export) · [Public export surface](design-index.md#public-record)

### Open a retained Markdown export

Open the saved export link from its receipt. All approved editions in force that the caller can export are selected by default. Review the snapshot time and included editions, then choose **Download Markdown**. An effective strategy can start the same flow with that strategy selected. A download retry uses the same reviewed snapshot. If the reader’s access changes, create a fresh snapshot under their current permissions. Authorized API clients and MCP agents use the same snapshot rules. The public library uses current public editions at its cutoff. **Done when** the reader can download the complete authorized snapshot and identify the edition behind each commitment. [Export mockups](mockups/README.md#export-approved-knowledge) · [Workspace export contract](mcp.yaml#L61)

### XML knowledge export and import

A participant with export authority opens **Export → Current edition**, reviews all documents in force or selects a fixed set, and checks the scope, cutoff, and record totals, then uses **Copy XML link** to give an agent or a scheduled process one address. Scope changes create a different address. A later fetch through the same link receives the latest authorized snapshot. **Export history** opens the exact retained file. A failed transfer retries that file. When access changes, the reader can start a new export with the current authorized scope.

A backup operator opens **Historical knowledge** or queues a backup through the privileged API. Review its state, cutoff, and checksum. Copy the same stable link to retrieve the latest completed backup later. A failed attempt leaves the last completed backup available. A template operator reviews the exact reusable bylaws, linked chambers, and voting rules, checks the substitutions, and explicitly publishes a sanitized revision if it should be anonymously readable.

A verified founder on a fresh installation chooses **Start from template** or **Restore Historical knowledge** after claim. Load an XML file and review the identified graph and checksum. Template import opens editable founding inputs and follows the regular human approval workflow. Historical restore binds the verified destination account to an approved administrative identity, records the recovery or test copy mode, and returns a receipt with the source snapshot and destination status. Invalid or stale input leaves setup intact. Return to an open staged review after re-authentication or reopen the recorded receipt after an interrupted confirmation.

Historical restore carries forward the cooperative record graph and retained export files. Existing identity links and pending invitations are retained as detached history. The selected administrator signs in with the verified destination account. **Recovery** reopens the cooperative on the destination. **Test copy** records an independent rehearsal. Both pause outbound delivery and integrations upon restore. Review destination settings before resuming them in a recovery installation. The receipt and exact export checksums provide evidence of what was restored. [Historical restore rehearsal](local-development.md#recover-a-workspace-from-historical-knowledge-xml)

Visitors of either public reader select shelves or open an explicitly released template. **Copy XML link** gives them a stable unauthenticated address on that reader's origin. A withdrawn source drops out of the current XML, and an earlier snapshot that exposes it becomes unavailable. On a temporary upstream failure, the website keeps shelf selection and offers retry.

[Review packet](knowledge-xml-review.md) · [Record coverage](knowledge-xml-coverage.md) · [Desktop and mobile references](design-index.md#knowledge-xml-acceptance)

## 6. Use measures as governance evidence

### Report measures and updates from connected systems

A connected backend uses the scoped API or MCP server to define a measure under a strategy. The registration can describe how to produce the value and name its reporting source. The strategy edition supplies its target and comparison. The reporter submits the value, observed date, and available evidence. Teamseed stores the edition, target, comparison, result, and registered source label as of the observed date, including for a late entry. Each observation keeps the API or MCP channel from its original write. An authorized reporter can post a narrative update pinned to a specific effective or historical goal or strategy edition. **Done when** members can trace the report to its source, evidence, and edition. [Approved reporting contract](p8-progress-reporting-contract-review.md)

### Review reported progress

Open **Progress** for recent reports, **Measures** for strategy targets and observations, or **Progress** on a strategy to see its commitments beside reported results. On a goal, use **Updates** to compare reported evidence with its success criterion. The browser views are for reading and following evidence. Teams can use the exported strategy as direction in their own project tools. **Done when** a reader can explain what applies and how the latest evidence compares. [Progress mockups](mockups/README.md#round-14--progress-and-reporting)

### Use results to change direction

A strategy owner opens **Measures** from the strategy and sees the current targets and recent observations. Use an observation with its original target as evidence in a strategy revision. Put any proposed target changes in the candidate so reviewers see them before deliberation. The new target appears when the adopted strategy takes effect. **Done when** the next proposal cites the evidence and the measure can show its current target alongside the targets that applied to earlier observations.

<a id="link-projects-and-report-their-progress--proposed"></a>

### Link projects and report their progress

A member opens **Projects** from Progress Overview or Measures. Search by name or filter by state, with Active as the default. Clear the filters if a search returns no results. The project profile displays the formatted overview when available, links to the external tracker, and shows the authorized strategies and recent project reports. From a strategy, **Progress → Projects** shows the current links and what each project contributes. **Done when** the member can read the saved overview, reach the tracker, or follow a report to the exact strategy edition it cites.

An authorized strategy manager opens **Link project**, searches active profiles, selects one, and records its contribution. A workspace-wide progress manager who needs a new profile can create it from the picker and return with it selected. Save the profile and link in separate steps so a failed link can retry against the saved project. **Manage link** changes the contribution or opens an unlink review in place. Both relationship lists show earlier links first. Editing a contribution retains its position, and relinking appends it. Members can adopt a project as a commitment through a strategy revision. **Done when** the strategy shows its saved links and contributions, or confirms that an unlink left the earlier reports readable.

A workspace-wide progress manager can write an optional **Project overview** with MDXEditor when creating or editing the profile. Use the short delivery summary for project lists and the overview for scope, approach, and references. A save error keeps the Markdown in the form. Correct the invalid field, or review the latest saved profile when the revision is stale, before retrying. Clear the editor and save to remove the overview. **Done when** the project page renders the saved Markdown as formatted HTML and reopening Edit project restores the saved text.

An authorized reporter opens **Reporting setup** on the project to copy its ID and find the API or MCP write. The reporting job or agent submits that project ID with the exact strategy edition and available governance evidence. The edit and archive controls remain available to authorized human project managers. The last report time comes from the last authorized Teamseed report. Unknown or hidden projects use the generic unavailable state. Stale link and profile revisions preserve the user’s input and offer a fresh read before retry. **Done when** an authorized reader can copy the exact update citation, filter by the project, and see the recorded source, channel, and governing edition.

A workspace-wide progress manager reviews and archives a completed project from its profile. The project retains its stable address and earlier reports. To resume work, open the profile from the Archived filter and choose **Restore project**. An authorized member can still read a historical report and the saved project title. **Done when** the profile confirms the new status and a compatible reporter can resume attribution on restore. [Project interaction and contract review](project-integration-review.md)

## 7. Manage membership and authority

### Go from founding setup to active membership

After the founding receipt, the authorized founder opens **People & memberships**. Home retains that next action while the first admission is pending. People lists existing verified accounts and recorded organizations, including holders without chamber membership. Choose an existing holder to see the requirements of a chamber. Use Invitations for someone who needs a verified account.

For a founding chamber with an explicit first-admission provision, an authorized chamber administrator can verify the provision in **Chamber settings → Manage admissions**. Record an authorized dated decision, eligibility evidence, and the holder’s acceptance from the holder’s admission review. Verify the saved result on the exact membership. For later human admissions use the assigned reviewer or the required exact binding decision. Source-managed records direct the operator to the connected system or its settings. Review a current holding to end that membership or a separate representative’s authorization. Keep readable prior outcomes and vote receipts. **Done when** the operator can explain who may act in the chamber, why, and from when. [Approved design and contract](people-memberships-review.md)

### Find administrative work

Open **Administration** to reach an authorized task directly or choose an administrative area. In **People & memberships → Memberships**, filter by class or status and follow the exact membership record. Identify the source before acting. A source-managed status or level directs the operator to the system that owns it. An authorized investor admission shows the decision to apply. **Done when** the operator can tell which record to review and which action is available. [Administration mockups](mockups/README.md#round-11--administration)

### Review membership and representation

A membership administrator opens the record for the holder and class. **Member since** shows when that membership took effect. **Pending since** shows when a pending record entered review. Resolve an identity or integration exception at the relevant source. For an authorized investor admission, use the applicable governance process and record the actor and effective status. **Done when** the administrator can identify the holder, source, start date, and who can act for the membership.

On an organization’s membership record, open **People and representation**. Review each person’s verified organization role and the representation status for this class. For a representation change, review the named participant, organization, class, and reason together. Review affected ballots using their frozen eligibility snapshots. A person appointed after a ballot opens can read that ballot if authorized. That appointment is evaluated for future snapshots. When a correction is needed on an open ballot, review it under the governing policy and preserve the frozen record and private receipts. [Representation mockups](mockups/README.md#organization-representation)

On **Account → Membership**, a former representative with ongoing source-verified affiliation can reopen their latest readable receipt for that exact holding. Show the pinned candidate number in the link. Show the dated activity totals when the source separately authorizes their disclosure. When activity sync is delayed, label the cutoff of the last verified snapshot. [Former representative mockups](design-index.md#membership-request)

Use **Authority** when granting Teamseed work permissions. Select the participant, scope, and delegated permissions, then record the reason. Verify the resulting grant or revocation against the person and scope shown in the confirmation.

### Link, recover, or revoke access

A participant opens **Account** to see sign-in methods and memberships. Linking a second account proves control as required and returns to the same participant. Before unlinking, verify that an independent sign-in method will remain usable. A forgotten local credential goes through Keycloak recovery. When linking encounters two separate participant records, TeamSeed opens a recovery case and lets each account prove control of its recorded provider.

An identity administrator opens **Administration → Identity connections → Recovery cases**. Collect fresh proof for both accounts and review membership and representation, ballot eligibility and receipts, authority and agent grants, and document ownership. Record a reason and choose **Keep accounts separate** or **Refer to source**. The outcome preserves the two participant records and their attributable history. [Recovery mockups](mockups/README.md#identity-linking-and-recovery) · [Recovery review](design-index.md#admin-identity-recovery)

### Record admission and eligibility evidence

A membership administrator can create or find the organization record, record verified affiliation, and open the person or organization’s admission review. Apply the rule recorded for the pending holding. If it requires a decision, open the exact decision and record the admission evidence against the holding. A separate representation grant gives a person capacity to act for an organization. Review or end that grant independently of membership.

For a connected admission system, configure the external holder mapping on the managed chamber and grant the reporter authority for that chamber. The authorized integration uses `recordChamberEligibility` through HTTP or the approved MCP command to record source evidence. The reported evidence remains distinct from the administrator’s admission or representation decision. [Chamber administration](design-index.md#admin-chamber) · [Membership review](design-index.md#admin-member) · [Reporting contract](../packages/access/specs/chamber-registry.yaml)

### Manage your cooperative sign-in details

With the bundled identity in use, open **Account → Sign-in methods → Manage sign-in details**. Save a new username directly. To change email, send one code to the new address, enter it, and choose **Verify and save**. The previous address receives an informational notice after the save. To change the password, use the strength indicator and enter the new value in both fields, then choose **Save password**. Email and password edits use a verified sign-in from the last 15 minutes. If needed, choose **Verify sign-in** and use the same cooperative account to return to the editor. A code can be confirmed in the same session until it expires, even if the sign-in proof is now older. After expiry, resend it or edit the address. If Teamseed cannot confirm a password write, use account recovery to restore access. **Done when** Account confirms the change, the current session still works, and the changed details work on the next sign-in. [Account design index](design-index.md#account)

### Invite an investor and record the membership outcome

After the investor conversation, an authorized operator issues an investor invitation. The verified recipient can accept the invitation and see admission pending on **Membership**. The operator follows the authorized decision to record admission, decline, or revocation. Acceptance creates an account path and may leave admission pending. Expired or revoked invitations require a fresh link from the inviter. **Done when** the recipient sees the recorded membership status and can open the Investor chamber if eligible. [Investor invitation and admission mockups](mockups/README.md#investor-invitation-and-admission)

### Configure an identity connection or amend the voting policy

An identity administrator starts from the named provider, reviews verified inputs, and checks a test sign-in before offering the provider broadly. The connection shows its scope and current state. To change the voting rules for the organization, a policy maintainer opens **Administration → Voting policy** and chooses **Draft an amendment**. They can test the draft with sample votes and send it for deliberation and a member vote. The amendment ballot uses the version already in force when it is scheduled or opened. Once the amended edition takes effect, it governs new ballots. Existing ballots and their decisions keep citing their pinned version. **Done when** the owner can verify the identity provider or cooperative voting policy in force. [Policy mockups](mockups/README.md#voting-policy) · [Identity administration](design-index.md#admin-identity) · [Policies](design-index.md#admin-policies)

On the Riverbend editor, select an included chamber under **Chamber to edit**, or choose a new eligible chamber under **Add active chamber**. Check the resulting shares or required chambers alongside the edit. Use **Voting settings** for cooperative-wide rules, **Selected chamber settings** for rules within a chamber, and **Review handoff** to explain and send the saved candidate. The exact governing edition is linked above the editor. [Riverbend editor states](design-index.md#document-revision)

### Trace an action to its source

Open **Audit** and expand the relevant event. Inspect the timestamp, actor, outcome, and exact record. When an agent acts on behalf of a person, show both in the same entry. Keep private ballot choices and credential values outside the event view. **Done when** the operator can trace an allowed event to its source record and identify who acted. [Audit mockup](mockups/work/admin/audit/event-details.png)

## 8. Repeat and automate work safely

### Return to familiar work

Put open tasks, saved context, and appropriate direct links in Work home and any enabled notices. A returning author resumes the draft from the same record, a voter resumes the relevant ballot, and a publisher resumes the same public preview. Show the most recent verified result if an operation already finished. **Done when** the person can continue from the first incomplete step and verify the result without recreating their work.

### Give an agent a scoped task

A sponsor creates a grant for the named agent, the required operations and records, and an expiry. Copy the brief into the connected client. The agent returns the relevant exact citation, candidate review link, or observation reference. The sponsor opens the saved candidate, checks the diff and provenance, and explicitly sends it for review. The reviewer opens that same candidate from a proposal notice or the review queue, then requests changes or opens deliberation. [Agent handoff mockups](mockups/README.md#round-17--agent-handoff)

If the link names an earlier candidate, identify it and offer a separate link to the one currently under review. Apply record access after sign-in and on each open. If a write’s reply was interrupted, check the saved result before retrying the same intent with the original idempotency key. A grant that expires or is revoked ends future access under that grant. People with record access can still review saved work and verify its attribution. **Done when** the sponsor can verify who prepared the exact result, which records and versions it used, and who took the next governance action. [MCP catalog](mcp.yaml)

## 9. Use HTTP and MCP

TeamSeed’s HTTP gateway mounts the cooperative operations under `/api/v1`. The MCP gateway at `/mcp` uses the same operation registry and TeamSeed’s scopes and record rules. Public endpoints serve the authorized profile, artwork, published documents, and public exports. Workspace reads, writes, and MCP discovery require the appropriate participant or agent authority. [OpenAPI catalog](openapi.yaml) · [MCP catalog](mcp.yaml)

| Workflow | Entry and result |
| --- | --- |
| Read published material from another site or client | Read `/api/v1/public/workspace` and `/api/v1/public/records`, then resolve a record by slug and, when needed, by exact edition. Use the public XML or Markdown endpoints to request the authorized publication set. The companion website uses the same visibility rules for hidden, withdrawn, and unavailable records. |
| Read and cite private knowledge as an authorized client | Use document search, exact edition reads, and comparison. Follow the recorded edition, decision, observation, update, project, or export resource when the MCP catalog provides one. The browser link on the result leads to the same authorized record. |
| Submit scoped drafts for human review | An authorized agent can draft a document or edition, prepare or revise a proposal candidate, or submit a scoped founding suggestion. It can read permitted proposals, arguments, and decisions. The responsible person reviews the pinned result and performs the next approval action. |
| Export authorized files from a client | Request a retained Markdown snapshot or a current-edition XML link. Use the returned scope and cutoff to select the right file. MCP resources expose authorized metadata or exact records, and downloadable files are retrieved through their HTTP routes. |
| Report observations, updates, or eligibility | A scoped integration can register a measure, post dated observations or report progress, or report evidence for its assigned admission source. Review the saved provenance, target or eligibility context, and returned record before retrying an uncertain write. |
| Complete a human handoff | Open the approved UI route to cast a vote, handle an approval or moderation action, publish, or restore a workspace. The HTTP catalog marks restricted bindings, and the MCP catalog defines the tools and resources agents can actually use. |

## 10. Operate a cooperative installation

| Workflow | Entry and result |
| --- | --- |
| Build and start TeamSeed | Install the reviewed dependencies and build the `cooperative` profile. Start the Compose services. `trsd serve` applies the selected TreeSeed core migrations and TeamSeed governance migrations, provisions the installation baseline, and opens readiness after the assembled app is ready. Fresh installations use the current reviewed migration history. |
| Claim or restore a fresh workspace | Obtain the one-use setup credential from the TeamSeed CLI, complete bundled identity verification, then follow founding, template import, or historical restore. The first usable workspace is confirmed by the saved receipt and authorized sign-in. |
| Configure hosting and integrations | Map the origin, database, artifact volume, Keycloak realm, and approved broker and reader settings. Use the built-in reader until the optional external reader is configured. Rehearse HTTPS sign-in and a return to an authorized task before operating the instance. |
| Rehearse a release | Use the single-stack audits for fresh founding, the local broker or hosted ingress, binding adoption, publication and withdrawal, XML recovery and test-copy, and retained citations. The TeamSeed tag publishes an image that CI pulls and verifies by digest. Hosting uses that separate image and configuration handoff. |

[Local development and audit commands](local-development.md) · [Hosting inputs](platfolio.md) · [Release and verification record](page-ownership-audit.md#cooperative-catalog-and-storage-verification)

## Interaction targets

These are proposed happy-path budgets for the named starting point, measured as navigation activations, explicit selections, and commit actions. Typing, scrolling, reading time, and provider interactions are measured separately. Keyboard equivalents count the same as clicks or taps. Record total time to outcome and interruptions during walkthroughs. Targets never remove an authority check or an informed choice.

| Known starting point | Fast path | Teamseed interactions |
| --- | --- | --- |
| Public edition link | Open the edition directly | 0 after opening the link |
| Current document or decision on screen | **Copy citation** | 1 |
| Work home, eligible in one capacity | Open ballot · choose · cast | 3 |
| Ballot review already on screen, eligible in one capacity | Choose · cast | 2 |
| Effective document, authorized author | **Propose revision** · **Send for review** after the inline comparison | 2, plus editing |
| Proposal, deliberation open | **Argue for** or **Argue against** · post | 2, plus writing |
| Review queue, candidate ready | Open the candidate · **Open deliberation** | 2 |
| Effective record, authorized publisher | **Preview public edition** · **Publish** | 2 |
| Reader with workspace export access | **Export** · **Download Markdown** | 2 |
| Strategy reader open | **Progress** · open a measure | 2 |
| Protected link with a known session | Open directly once access is verified | 0 after opening the link |
| Protected link with Platfolio session available and no Teamseed session | **Continue with Platfolio** · resume directly | 1 on Teamseed, plus any provider prompts |
| Signed in with a linked Platfolio account | **View membership** to see roles, levels, and totals | 1 |
| Active membership on screen, chamber access authorized | Open the chamber for that membership | 1 |
| Chamber activity on screen | **Review proposal**, **Review ballot**, or **Read decision** | 1 |
| Supplier card on Get involved | **Contact us** opens the prefilled topic · **Send message** | 2, plus entry |
| Investor membership page open | **Download mini prospectus (PDF)** | 1 |
| Investor membership page open, ready to make contact | Enter name and email · **Send inquiry** | 1, plus entry |
| A notice on screen | Open its linked record or **Mark read** in place | 1 |
| Account overview with a known provider to link | **Link Platfolio** · complete proof of control | 1 on Teamseed, plus provider prompts |
| Agent grant ready on screen | Review the record or team, expiry, and permissions · **Create grant** | 1 after filling the form |
| Active agent grant on screen | **Revoke** · supply the required reason · **Revoke grant** | 2, plus writing |

## Walkthroughs for review

Use the same sample strategy and review rubric for each walkthrough. Reset the review fixture and vary the role, device, and starting link. Capture task completion, intentional interactions, elapsed time, context loss, and mistakes about version, scope, or authority.

| Participant and goal | Walkthrough | Evidence to collect |
| --- | --- | --- |
| Visitor seeks a way to participate | Start at Home, find the public objective and the appropriate path through **Get involved**. | The visitor can explain the cooperative's purpose and reach the relevant next step without sign-in to read. |
| Supplier arrives from Platfolio and wants to vote | Follow a direct ballot link through sign-in, compare v3 with v4, read both arguments, then vote. | Target survives sign-in. The supplier can explain the candidate and verify a receipt. |
| Customer wants to check membership level | Follow **Check customer membership** with a linked account, then repeat with an account that needs linking. | The member sees the activity source and level, or a direct path to link Platfolio. |
| Prospective investor wants to learn more | Follow the quiet link from Membership, download the brief, and find the inquiry form. | The visitor can get the brief without an account and can send an inquiry with only name and email. |
| Employee revises a strategy after a recent observation | Open the measure, follow the governing strategy, and send a revision for review. Repeat once with a stale base. | The text survives, the correct comparison is shown, and the handoff opens the same candidate. |
| Investor or representative checks their ballot capacity | Start from the investor membership or the chamber directory. Open a relevant ballot as an investor and as an eligible multi-role participant. Include a closed-ballot case. | Membership is visible, and the ballot shows capacity, rules, and the exact candidate. Choices and results respect policy. |
| Governance operator and publisher adopt a change | Verify a sandbox tally separately. In a completed founding installation, finalize a binding ballot, inspect the adopted future version, and publish once effective. | The sandbox leaves the governing edition in force. A binding decision, effective text, and public edition advance at their own transitions. |
| Reader or agent exports approved knowledge | Export by header, API, and MCP with the same authorized scope. Repeat before and after supplier onboarding v4 takes effect. | All three include the same exact edition set at the same cutoff and provide a complete Markdown file. |
| Reporting integration posts evidence | Register a measure, submit a late observation, and post updates to a strategy and goal. Open Progress and inspect the source. | The browser shows who reported each item, its edition, and the target from the observation date. |
| Administrator revokes a grant or membership | Open the participant or grant, review the scope, make the change, and retry the affected action. | Access changes where intended and scoped history remains. |
| Agent reads and drafts using MCP | Ask for the effective strategy, prepare v4, then open the human review link. Try the same read outside its scope. | The citation matches the UI version, the draft is attributable, and access checks match the interface. |

## Decisions from the workflow review

These notes record the original review questions. Use the locked catalogs and current workflow sections above to determine the released behavior.

- Confirm Platfolio provisioning and relationship matching, activity totals and level thresholds, revocation, and authorization for organizational representatives. Define how the internal employee system supplies account and membership status. Review the proposed investor route, download, and inquiry handling.
- Confirm which documents and strategies need member ratification, who can open and finalize ballots, how classes and capital interests count, how dual memberships affect eligibility, how quorum works, and which results may be disclosed.
- Confirm the publication authority, effective-date policy, public history and withdrawal rules, and which notifications each role needs.
- Approve or adjust the interaction budgets and review the prototypes with the named roles. Check membership administration, editorial recovery, and policy editing against their proposed operation contracts. Record human approval for the exact revision of the three contract files before implementation. [Sitemap](sitemap.yaml) · [OpenAPI](openapi.yaml) · [MCP catalog](mcp.yaml)
