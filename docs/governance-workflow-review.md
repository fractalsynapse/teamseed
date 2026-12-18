# Governance workflow and contextual help

## Saved bylaws draft

The Fractal Synapse local demo has a second bylaws edition saved by a sponsored agent. An operator who is its recorded sponsor can open that exact edition, choose **Propose this draft**, add the rationale, and send it for review. A saved edition needs a proposal and a recorded decision before it can take effect. [Proposal workflow](workflows.md#review-a-proposal-and-open-deliberation) · [Exact-edition reader](design-index.md#document-version)

The local demo runs sandbox ballots. A completed founding setup with recorded ratification evidence uses binding ballots. The demo’s in-force bylaws and voting-policy examples need review against the actual ratified documents before they can serve as the official baseline. A founding administrator can initialize a separate installation with verified Keycloak and the ratified baseline. Converting a demo with retained records needs a supported migration. [Founding setup](workflows.md#establish-the-cooperative-and-invite-members) · [Binding versus sandbox](openapi.yaml#L22)

## Run a proposal through voting

| Starting state | Who and what to do | What to check |
| --- | --- | --- |
| Saved draft | The author uses **Propose revision → Send for review**. For an exact saved draft, its authorized author or sponsor chooses **Propose this draft → Send for review**. If a proposal already exists, use **Open proposal**. | Review opens for the exact candidate number. Saving an edition alone creates no vote. |
| In review | A reviewer opens the exact review, checks **Changes only** or **Full document**, and chooses **Open deliberation** or **Request changes**. | The proposal shows **In deliberation** when it is ready for members. |
| In deliberation | A governance operator opens **Review proposal → Prepare ballot**. Check the pinned policy and projected electorate. Choose **Open now** or **Schedule for later**, enter the close and effective times where applicable, then confirm **Open ballot** or **Schedule ballot**. | The ballot lists the exact candidate and policy. The electorate freezes at opening. |
| Voting open | An eligible member opens **Governance → Ballots** or the exact ballot link. Select a capacity if asked, choose a vote, and select **Cast vote**. | The private receipt shows the exact candidate, participation capacity, and recorded time. Ballot management and voting eligibility are separate. |
| Voting closed | The governance operator opens the closed ballot, checks the frozen tally, and chooses **Finalize ballot**. | The decision records adoption, rejection, or no quorum. An adopted binding edition is in force at its recorded effective time. Public release is a separate publication step. |

The demo operator account has no voting holding. Its four demo voters have Employee, Customer, Supplier, and Investor capacities. An account needs its own eligible holding or authorized organization representation at opening to cast a vote. [Voting and finalization reference](workflows.md#vote-and-record-a-decision) · [Membership and representatives](design-index.md#membership-request)

**Finding the ballot action.** Opening deliberation takes you to the proposal overview. Return to the saved **Review proposal** link to find **Prepare ballot**. The operator path should also offer that action directly from the proposal overview, pending a separate overview reference for the authorized operator.

### Bring the retained installation into binding use

Record which bylaws and voting policy were actually ratified, with their exact documents and ratification evidence. A retained-installation migration also needs to verify the founder, organizational identity connections, and each real membership or representation before opening a binding ballot. Preserve existing draft text, record IDs where practical, and sandbox history. If the verified governing baseline differs from the draft’s saved parent, review the same proposed text in a new edition based on that baseline. The [locked deployment contract](openapi.yaml#L22) currently defines binding use through completed founding setup. A retained-installation path requires its own contract and review.

## Sponsor handoff

On a readable exact draft, show **Propose this draft** only when the server confirms the signed-in author or recorded sponsor can start the proposal. The action opens a focused handoff with the exact version, its governing base, the title and rationale, and **Send for review**. Existing proposals reopen at the exact authorized review. Keep the candidate number, body, author and sponsor. A stale base leaves the draft readable and offers a new revision against the current edition. When a retry finds a proposal already created, reopen that proposal without creating another one. The browser and API use the existing proposal operations. [Approved contract patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/governance-draft-handoff.patch) · [Existing reader](design-index.md#document-version) · [Existing review](design-index.md#proposal-review)

Acceptance starts with a private agent edition and no proposal. The sponsor sends that exact edition for review without generating a new edition. Reload and concurrent retries converge on one proposal. An unrelated member gets no action and cannot use the draft or the handoff link. A changed governing base routes to recovery. Existing author editing and the agent tool contract keep their current workflow.

| Sponsored draft reference | Desktop | Mobile |
| --- | --- | --- |
| Exact reader with an authorized next action | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/sponsor-draft-desktop.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/sponsor-draft-mobile.png) |
| Send the saved version for review | [Desktop](mockups/work/knowledge/doc_supplier_onboarding/revise/sponsor-handoff-desktop.png) | [Mobile](mockups/work/knowledge/doc_supplier_onboarding/revise/sponsor-handoff-mobile.png) |

## Contextual help

Add one reusable help button beside the heading or decision control that requires explanation. Use a question-mark icon with an accessible name describing the topic and a 44 px target. Open a labeled modal next to the reading context on desktop and a sheet that scrolls independently on mobile. Keep a visible **Close** control and support Escape. Return focus to the opener and preserve filters, scroll position, ballot choices, and unsaved input. Keep instructions short and link to the exact policy or actionable page when authorized. [Modal interaction guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

| Where | What to explain |
| --- | --- |
| [Document edition](design-index.md#document-version) | Draft, in review, in force, and historical. Where to propose an exact saved draft and where to see its decision. |
| [Proposal review](design-index.md#proposal-review) | Review the exact candidate, request changes or open discussion, then prepare the ballot if authorized. |
| [Ballot](design-index.md#ballot) | The exact policy governs. Eligibility freezes at opening. Explain the member’s capacity, weight, chamber share, and how to find their private receipt. Explain why a visible ballot can be read-only. |
| [Decision](design-index.md#decision) | Tally versus effect, sandbox versus binding, and the difference between an effective edition and a published edition. |

| Proposal review reference | Desktop | Mobile |
| --- | --- | --- |
| Help available | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-closed-desktop.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-closed-mobile.png) |
| Help open | [Desktop](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-open-desktop.png) | [Mobile](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/proposal-help-open-mobile.png) |

The review mockups establish the help control and reading behavior at both widths. Before shipping, pin the specific role and state for each help topic in the design index, including a disabled or unavailable action where it changes the guidance. Test keyboard and touch, dialog naming and focus, 320 px reflow, and preservation of the underlying state. Keep essential stage and next-action information visible on the page.

## Frontend and test follow-through

Astro routes load records, select the view, and compose UI package components. The shared UI package owns workspace shells, record panels, and contextual help. It also owns page styles under `work/page-styles` and `public/page-styles`. The source check enforces external styles for the Astro app gateways. Keep straightforward, page-specific content in semantic HTML. [UI architecture](ui-architecture.md#reusable-layouts) · [Astro stylesheet behavior](https://docs.astro.build/en/guides/styling/)

The audit covers the pages affected by shared styling, beginning with Knowledge and Governance. Each page keeps the approved fixture and reference for its profile.

Prioritize tests that prove an entire member objective. The core checks are proposal creation from the exact draft, review permission and next-action discovery, electorate eligibility, cast and receipt, finalization, and which edition is actually in force. Keep unit tests for rules such as thresholds, package integration tests for role and persistence boundaries, and Playwright for the path members take through the assembled application. Pixel parity provides a separate check on layout and rendering.

`npm test` runs source and contract checks, unit tests, and the visual-gate tests. The disposable Compose runner exercises live HTTP and MCP calls, package integrations, and Playwright. The bylaws journey covers the saved agent edition, scoped handoff, and a four-chamber sandbox vote. [Test commands](local-development.md#run-a-single-stack-audit)

Run `npm run audit -- phase-4-website npx playwright test bylaws-lifecycle.spec.ts --project desktop --workers=1` to exercise the exact draft handoff through finalization. The browser proof also checks unauthorized access, concurrent reuse, the exact MCP tool and resource projections, dialog focus, and keeping a vote choice while reading help at 320 px. Run the strict gate separately on its seeded references, or restore the database snapshot between the browser proof and the visual gate. The visual scenarios for membership links require the connected public reader when the reference shows investor guidance.

The first-run Prepare ballot artwork shows the older Teamseed masthead. Earlier live captures used the cooperative’s name and displayed two unread notices. The approved imagery remains the reference pending a decision on the masthead and notices. [First-run references](design-index.md#proposal-review)

### Visual decisions still open

The retained Proposal review, Ballot, and Decision references and the Riverbend Ballot and Decision references predate contextual help. The latest captures match each affected reference outside the help icon. The ten Supplier onboarding edition references include the approved workspace header and reader controls. The strict single-stack run `teamseed-audit-3256846` matched all ten and both seeded voting-policy references pixel for pixel. The Supplier onboarding scenarios disable Chromium partial raster to stabilize rounded control edges. The two sponsor handoff form references and four proposal-help references have their own visual review. [Exact-edition references](design-index.md#document-version)

The retained Fractal Synapse 404 reference shows the cooperative name as text. The application uses its configured wordmark. The pre-change baseline reproduced the same desktop difference. The Riverbend check matched all six captures across the three fallback URLs and both viewports. [Fallback references](design-index.md#public-fallback)
