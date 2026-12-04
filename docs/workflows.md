# Teamseed service design guide

**Public discovery and anonymous authentication designs approved.** This guide describes what each participant is trying to accomplish, the shortest useful path, and the evidence of completion. It complements the [product design guide](design.md). Use the locked contracts when reviewing signed-in journeys and proposing changes. [Sitemap](sitemap.yaml) · [OpenAPI](openapi.yaml) · [MCP catalog](mcp.yaml)

1. [Discover Teamseed and get access](#1-discover-teamseed-and-get-access)
2. [Find, read, and cite official knowledge](#2-find-read-and-cite-official-knowledge)
3. [Propose and deliberate](#3-propose-and-deliberate)
4. [Vote and record a decision](#4-vote-and-record-a-decision)
5. [Publish and distribute the record](#5-publish-and-distribute-the-record)
6. [Turn strategy into work and evidence](#6-turn-strategy-into-work-and-evidence)
7. [Manage membership and authority](#7-manage-membership-and-authority)
8. [Repeat and automate work safely](#8-repeat-and-automate-work-safely)

[Interaction targets](#interaction-targets) · [Walkthroughs for review](#walkthroughs-for-review) · [Decisions from the workflow review](#decisions-from-the-workflow-review)

## What the service must make easy

A visitor can tell what Fractal Synapse does and how to participate. A member can see which version is in force, how to influence the next version, and what their vote applies to. A team can trace its work to a strategy, its measures, and the objective it serves. A publisher can expose the authorized edition of the same record. Agents can read and cite that record and prepare work for the people responsible for the decision.

The **public site** explains Fractal Synapse and serves authorized public editions. The **workspace** organizes official knowledge, governance, and work. A person's **account** establishes identity. Their **memberships, representation, and grants** determine what they can do. One person can act in several capacities. The following journeys use shared flows wherever the person's next decision is the same.

| Participant | Typical entry | What they need to finish |
| --- | --- | --- |
| Visitor, prospect, or reader of a shared link | Home, published record, or invitation | Understand the organization, cite a public edition, or reach the relevant participation path |
| Employee | Local invitation or assigned work | Find operating direction, contribute to a proposal, vote if eligible, and record work |
| Customer | Platfolio sign-in or a decision link | Confirm membership status, find a strategy affecting customers, contribute, and vote if eligible |
| Supplier | Platfolio sign-in or a supplier proposal | Find the supplier objective and measure, debate the change, and participate in the relevant chamber |
| Investor | Local invitation or governance link | See applicable records and rules, review a proposal, and participate in the applicable investor capacity |
| Organizational representative or multi-role member | Membership link or eligible ballot | Confirm the represented organization or chamber, and act only in the capacity offered by the applicable rules |
| Author, reviewer, or governance operator | Official record, review queue, or ballot | Revise, compare, moderate, open or finalize a ballot, and verify its outcome as authorized |
| Publisher or work owner | Decision, measure, action, or workspace home | Publish an approved edition, carry out the work, or report results |
| Membership or identity administrator | Authorized administration queue | Resolve admission, role, identity, representative, or integration changes |
| Human sponsor and AI agent | Agent grant or scoped task | Retrieve authoritative context, prepare or update authorized work, and hand off for human review |

The guides and screenshots cover proposed flows. Early increments start with a sandbox and linked documents. Later increments add binding ballots, production publication, progress, and identity integration as their rules are approved. [Delivery order](teamseed/README.md#delivery-after-design-approval)

### Shared rules for every journey

- **Start with the target in hand.** A document, ballot, invitation, or assigned action opens directly. Session recovery returns to the same authorized task. Apply the relevant access check after every scope change and sign-in.
- **Ask once.** Carry the document, version, chamber, and known account data into the next step. Ask a user to choose a capacity only when there is an actual choice. Request missing prerequisites at the point of use and resume when they are verified.
- **Keep the decision and its evidence together.** A member can read a diff, arguments, or the voting rule without losing the selected candidate or leaving the task. An authorized editor or publisher can review the exact output and commit from that review.
- **Preserve interrupted work.** Recover safe text and the intended target when a session expires or a request fails. If a write may already have succeeded, read its receipt or operation status before retrying. Retry the same intent with the same request key.
- **Make completion visible.** A draft reference, confirmed receipt, recorded decision, effective date, public permalink, or observation proves the corresponding outcome. Show waiting states and next steps in the same place.
- **Keep access scoped.** Filter search, previews, links, notices, and agent reads by the same authorization rules. For a hidden record, keep the return path safe and the message generic. [Interface contract](teamseed/interface-contract.md)

## 1. Discover Teamseed and get access

### Understand Fractal Synapse and choose a path

From Home or a shared public record, explain what Fractal Synapse builds, its purpose, and how the cooperative directs the company. **Get involved** offers clear paths for people interested in membership, products, or a supplier relationship. Keep the selected objective or offering through the handoff. **Done when** the visitor can understand the organization, open a record, or continue to the relevant contact or participation path in a single action from the selected content.

### Browse and share governance documents

Open **Governance documents** to find published objectives, bylaws, strategies, decisions, or reports. Show the publication date and the edition being read. A shared edition link opens that edition directly, and **Copy citation** uses its version-specific address where available. Expose related records from the same public audience. **Done when** the reader can explain what edition they saw and share a link that opens it without authentication.

### Reuse a signed-in session or continue with Platfolio

An existing member opens a saved record, ballot, or public participation link. With a valid session, open the permitted destination. If sign-in is needed, a customer or supplier chooses **Continue with Platfolio**. Carry the original destination through the provider and resolve the existing Teamseed identity or create it on first sign-in. Match a verified upstream relationship to an eligible invitation or membership when configured. **Done when** an active member reaches the target without registration or navigation repeated on the Teamseed side. A person with an unresolved relationship sees its status and a single next step.

### Accept a Teamseed invitation or recover access

An invited employee or investor opens the invitation and completes Teamseed sign-in or first-time setup. Return to that invitation, show the organization and capacity, and ask for acceptance once when admission requires it. If the person's session already matches the invitation, open the review directly. For recovery, use the appropriate sign-in provider and resume the intended page once access is restored. An expired invitation offers a way to request a replacement from its issuer. **Done when** the participant sees either the authorized workspace and their membership or a pending state with an owner and next step.

### Request access or confirm a represented organization

A signed-in person whose membership is pending can supply the missing evidence from their account or participation page. If a customer or supplier is an organization, resolve the organization and show who can represent it. Prefill trusted information already supplied. Where policy requires approval, keep the request and its status together so the person can return directly from the decision notice. **Done when** the participant can see the approved scope or the reason work is waiting. Admission and representation rules remain a governance decision.

### Check your account or chamber

Use **Account** for sign-in methods, invitations, and your own membership states. Follow a membership directly to its chamber for the relevant representatives, open work, and permitted activity. Where notices are enabled, let participants adjust their preferences in Account. Keep each notice linked to the exact record that prompted it. **Done when** the participant knows which roles they hold and can reach the work or account change they intended.

## 2. Find, read, and cite official knowledge

### Open the governing version

A reader opens a link from an action, searches from the workspace shell, or browses **Knowledge**. A document-level link opens the edition in force and an exact-version link opens the cited edition. Put the title, version, effective date, and status near the top. Show a current-version link for a historical edition. **Done when** the reader can say which text governs and why the edition on screen applies to their task.

### Follow related records and copy a citation

From a strategy or action, use the visible **Objective**, **Governed by**, **Measure**, or **Action** link. Provide direct permitted links to adoption decisions and version history. **Copy citation** includes the edition identifier; a separate normal link can lead to the living document. A recipient with access lands directly on the cited version. **Done when** a person can reconstruct the source from the citation without repeating a search.

### Compare editions and return to a task

Open **Versions** from the record and select the edition to inspect or compare. A proposal shows its pinned comparison by default. A member opening evidence from a proposal or ballot returns to the same version, section, and permitted ballot state. **Done when** the reader can explain the change and return to the original task without re-entering a filter, ballot selection, or draft.

## 3. Propose and deliberate

### Draft a new document or revise one in force

An authorized author uses **New document** from Knowledge or **Propose revision** from the official document. Reuse the document type, version, text, and eligible relationships. Let the author edit and enter a concise rationale in one flow. Save resumable draft work. Keep the comparison beside the editor on wide screens and below it on compact screens. **Send for review** sits with that comparison and hands off the exact candidate. **Done when** the author and reviewer can open the same draft proposal and identify the text under review.

### Review a proposal and open deliberation

A reviewer opens the exact draft from Work home or its handoff link. Read the candidate, change summary, evidence, and applicable permission. Open deliberation with one explicit action when ready. If the draft needs changes, send notes on that candidate and preserve the review link. If the base has changed, show the new effective version and reopen comparison with the author's text intact. **Done when** the exact candidate is open for deliberation or the author has an actionable review request.

### Make a case for or against

An eligible participant opens the proposal from a shared link or the work queue. The proposal identifies the candidate and shows both positions plus visible evidence. **Argue for** or **Argue against** opens the composer with that position already selected. Write the argument, attach a permitted record citation if relevant, and post in context. An authorized moderator handles material requiring review within the affected proposal and records the reason for any visibility change. **Done when** the attributed argument is visible to its permitted audience on the version it addresses. A closed discussion shows when participation ended and any remaining next action.

### Revise a candidate or hand it back for review

The author opens the same proposal, revises the candidate, and reviews the new comparison. Keep earlier arguments and versions attached to their original candidate. Label them and offer a way to read or cite them. If a ballot already pins the candidate, the next valid revision goes through a new ballot according to policy. **Done when** the proposal clearly identifies the active candidate and every reader can tell which discussion applies to it.

## 4. Vote and record a decision

### Prepare and open a ballot

A governance operator opens the proposal from the review queue. Reuse the candidate and applicable policy. Review the opening and closing times, electorate, and a clear explanation of how weights, class aggregation, and quorum will work under that policy. Show multiple-capacity or missing-eligibility issues before opening. **Open ballot** or **Schedule ballot** pins the candidate and policy inputs. **Done when** the operator can read back the exact candidate, schedule, and policy version, and eligible voters can reach it through a direct link when open.

### Review and cast a vote

A signed-in member follows the ballot link from Home, a notification, or the proposal. Keep the candidate, comparison, supporting and opposing arguments, local close time, and voting rule one link or section away. Show the eligible capacity automatically. When policy offers a real choice of capacities, show the effects of each choice and ask once. The member chooses a permitted option and submits from the reviewed ballot on the same surface. The receipt appears in place. An already-cast, closed, or inaccessible ballot shows the allowed result and next step. **Done when** the member can verify that their vote for that ballot was received without exposing a private choice.

### Finalize and understand the outcome

After close, the governance operator reviews frozen inputs and any permitted tally, then confirms finalization. Teamseed records one decision under the pinned policy, including rejection or failure to meet quorum. The decision page names the candidate, outcome, visibility rules, and effective date if adopted. Until that date the prior document remains in force. A member reaches the outcome directly from the ballot receipt, decision notice, or linked document. **Done when** an authorized reader can explain the result and identify the governing edition as of the time they are reading it.

## 5. Publish and distribute the record

### Preview and publish an authorized edition

A publisher follows the decision or effective document link to **Preview public edition**. Reuse the exact approved text and authorized fields for the preview. Display the public title, edition, permalink, audience, and links that will appear to visitors. Show why a draft or future-effective revision is waiting when it cannot be published yet. Publish from the preview. **Done when** the publisher can open the public permalink and verify the same edition anonymously.

### Share or correct what the public can see

A publisher copies the public link from the receipt or published record. A visitor can choose an exact public edition where available. If a published document needs a correction to its official text, open the revision flow and record the applicable decision. A change to publication visibility follows the authorized publication process with a review of affected links and history. **Done when** the public link, authorized history, and internal decision record reflect the correction or visibility change. The exact unpublish and retention controls remain a publication policy decision.

## 6. Turn strategy into work and evidence

### Find assignments and understand the work

A staff member or other authorized work owner opens **Your actions** from Work home or follows an assignment link. The action shows the owner, due date, governing strategy, and expected evidence. A task in a team context preserves that scope. If an effective strategy is superseded, show the successor and what requires review for the action. **Done when** the owner can explain what to deliver and which decision governs the work.

### Record progress or an observation

From the action or measure, open the inline update, enter the observation or state and available evidence, and save. Show the measure unit and current target before entry. Record when the value was observed. The result shows the target and strategy edition that applied at that time, including for a late entry. A permitted agent can make the corresponding scoped update and return its reference. **Done when** a reviewer can trace the result to the actor, measure or action, and governing strategy.

### Use results to change direction

A strategy owner opens **Measures** from the strategy and sees the current targets, recent observations, and linked actions. Use an observation with its original target as evidence in a strategy revision. Put any proposed target changes in the candidate so reviewers see them before deliberation. The new target appears when the adopted strategy takes effect. **Done when** the next proposal cites the evidence and the measure can show its current target alongside the targets that applied to earlier observations.

## 7. Manage membership and authority

### Invite, admit, or update a member

A membership administrator opens the pending queue or the participant record. Review the requested or existing class, scope, evidence, and representation. Send an invitation or make the authorized decision in place. An admission review also shows existing memberships to surface overlaps. Record the actor and effective status. **Done when** both sides can see the resulting membership or next action, and the member's permitted paths reflect it.

### Link, recover, or revoke access

A participant opens **Account** to see sign-in methods and memberships. Linking a second account proves control as required and returns to the same participant. An authorized administrator resolves duplicate identities or removes a representation, role, or membership after reviewing the exact scope and pending work affected. Use the authorized process for reconciling any active ballot with frozen eligibility rules. **Done when** the appropriate identity remains usable, withdrawn authority is enforced, and permitted history is still traceable.

### Configure an identity connection or voting policy

An identity administrator starts from the named provider, reviews verified inputs, and checks a test sign-in before offering the provider broadly. The connection shows its scope and current state. A policy maintainer starts from the governing record, tests the rule with a sample electorate, and follows the applicable approval workflow before the new version is eligible for a ballot. Prior decisions still cite their original policy. **Done when** the owner can verify which provider or policy is active and which operation it controls. [Identity and policy decisions](teamseed/README.md#decisions-for-review)

## 8. Repeat and automate work safely

### Return to familiar work

Put open tasks, saved context, and appropriate direct links in Work home and any enabled notices. A returning author resumes the draft from the same record, a voter resumes the relevant ballot, and a publisher resumes the same public preview. Show the most recent verified result if an operation already finished. **Done when** the person can continue from the first incomplete step and verify the result without recreating their work.

### Give an agent a scoped task

A sponsor reviews the principal and the scope of reads, drafts, or progress updates and grants only the needed rights. An agent searches for context, reads the effective or pinned edition, performs an allowed draft or update, and returns an exact citation, draft link, or update reference. A human opens the same candidate for debate, voting, or publication when authority is required. Use one request key for a retry of the same write. **Done when** the sponsor can verify what the agent read and changed, and a revoked grant can no longer perform new work. [MCP command language](teamseed/interface-contract.md#mcp-command-language)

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
| Assigned action already open | **Update progress** · save | 2, plus entry |
| Protected link with a known session | Open directly once access is verified | 0 after opening the link |
| Protected link with Platfolio session available and no Teamseed session | **Continue with Platfolio** · resume directly | 1 on Teamseed, plus any provider prompts |

## Walkthroughs for review

Use the same sample strategy and review rubric for each walkthrough. Reset the review fixture and vary the role, device, and starting link. Capture task completion, intentional interactions, elapsed time, context loss, and mistakes about version, scope, or authority.

| Participant and goal | Walkthrough | Evidence to collect |
| --- | --- | --- |
| Visitor seeks a way to participate | Start at Home, find the public objective and the appropriate path through **Get involved**. | The visitor can explain the cooperative's purpose and reach the relevant next step without sign-in to read. |
| Supplier arrives from Platfolio and wants to vote | Follow a direct ballot link through sign-in, compare v3 with v4, read both arguments, then vote. | Target survives sign-in. The supplier can explain the candidate and verify a receipt. |
| Customer is signed in with a pending relationship | Open the same link and follow the permitted next step. | Membership status and action are clear without leaking private ballot evidence. |
| Employee revises a strategy after a recent observation | Open assigned work, follow the strategy and measure, and send a revision for review. Repeat once with a stale base. | The text survives, the correct comparison is shown, and the handoff opens the same candidate. |
| Investor or representative checks their ballot capacity | Open a ballot as an investor and as an eligible multi-role participant. Include a closed-ballot case. | Capacity, rules, and exact candidate are visible. Choices and results respect policy. |
| Governance operator and publisher adopt a change | Finalize a sandbox ballot, inspect an adopted future version, and publish once effective. | Decision, effective text, and public edition advance at their proper transitions. |
| Administrator revokes a grant or membership | Open the participant or grant, review the scope, make the change, and retry the affected action. | Access changes where intended and scoped history remains. |
| Agent reads and drafts using MCP | Ask for the effective strategy, prepare v4, then open the human review link. Try the same read outside its scope. | The citation matches the UI version, the draft is attributable, and access checks match the interface. |

## Decisions from the workflow review

- Confirm admission rules, Platfolio relationship matching and revocation, and the authorization model for organizational representatives.
- Confirm which documents and strategies need member ratification, who can open and finalize ballots, how classes and capital interests count, how dual memberships affect eligibility, how quorum works, and which results may be disclosed.
- Confirm the publication authority, effective-date policy, public history and withdrawal rules, and which notifications each role needs.
- Approve or adjust the interaction budgets and review the prototypes with the named roles. Check membership administration, editorial recovery, and policy editing against their proposed operation contracts. Record human approval for the exact revision of the three contract files before implementation. [Sitemap](sitemap.yaml) · [OpenAPI](openapi.yaml) · [MCP catalog](mcp.yaml)
