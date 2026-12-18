# Founding draft handoff for review

For repeated revisions of a full-size book, see [the Fractal Synapse bylaws walkthrough and mockups](founding-long-bylaws-review.md). The exact patch below includes private draft history, section-level review, and ratification pinned to both current drafts.

The verified founder can ask a named agent for draft bylaws, an initial voting policy, or both. The handoff starts inside **Founding documents** once the organization and chambers are saved. Suggestions stay separate from the saved draft through review. [Approved patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/founding-draft-handoff-contract.patch) · [Founding workflow](workflows.md#establish-the-cooperative-and-invite-members) · [Design catalog](design-index.md#founding-setup)

## Founder and agent workflow

1. The verified claim owner opens **Agent drafts**, chooses a deployment-provisioned agent and the documents it can suggest, then selects **Authorize agent**. The grant permits one submission for 30 minutes. With no agent provisioned, the founder can continue editing directly.
2. Copy the connection brief into the agent client. It includes the endpoint, tool, grant ID, approved document types, exact base draft IDs and chamber keys. The agent authenticates separately through its provisioned OAuth identity. The founder shares any authorized text separately and can revoke access from the waiting view.
3. The authenticated agent submits one immutable suggestion through API or MCP and receives a receipt with a private review link. The founder opens the link or selects **Review suggestion** in Founding documents. A bundle with both documents opens to **Bylaws** and has an **Initial voting policy** tab. The policy comparison shows exact text and structured changes. The founder can inspect the complete wording and rules on each side.
4. **Use bylaws in editor** or **Use initial voting policy in editor** copies only that document into the existing editable form. When that editor already contains unsaved work, confirm before replacing it. A changed setup revision shows a notice and compares against the current editor or saved values. The server checks policy chamber keys on save. When the selected document changes, re-enter its ratification evidence. A change to the bylaw wording requires reselecting affected chamber admission citations against the new text.
5. The founder uses **Save and review** to open the exact saved pair. The founder enters the date and source for each ratification in **Review**, confirms both drafts, and records setup. Completion closes the grants. The receipt identifies the exact source drafts and their first official editions.

If a token or grant expires or an agent cannot connect, the founder can authorize another agent and keep the editor intact. Revocation prevents further submission and preserves any suggestion already received. If a submission reply is interrupted, the agent retries with the same idempotency key within the grant lifetime and receives the existing receipt. An unknown or unauthorized review link offers a return to Founding documents when its claim can be opened. Visitors and other verified accounts receive the current generic setup state.

## Contract changes

Approved revision `3cd45678deff0374555f334119ea7524f2897c9e` updates the contracts from `0.28.0-draft` to `0.29.0-draft` and binds the handoff to the existing `/setup` route. The HTTP paths below start at `/api/v1`. [Contract lock](contract-lock.json)

| Operation | Surface | Authority and result |
| --- | --- | --- |
| `GET /installation/setup/draft-handoff` | Browser | The claim owner reads the handoff, available agents, latest grant and received suggestion. An optional `suggestionId` opens the exact immutable suggestion. |
| `POST /installation/setup/draft-grants` | Browser | The claim owner authorizes a named agent for selected document types at the exact saved revision. Returns the grant and fields used in the connection brief. |
| `POST /installation/setup/draft-grants/{grantId}/revoke` | Browser | The claim owner revokes the exact grant. |
| `GET /installation/setup/documents/{documentKind}/drafts` | Browser | The founder pages through private saves of one document. |
| `GET /installation/setup/documents/{documentKind}/drafts/{draftId}` | Browser | The founder reads one exact draft and its complete section index. |
| `GET /installation/setup/documents/{documentKind}/draft-comparison` | Browser | The founder compares two exact drafts of the same document. |
| `POST /installation/setup/draft-grants/{grantId}/suggestions` | API and `teamseed_submit_founding_draft_suggestion` | The provisioned agent sends whole wording, clause changes, or voting rules against the exact base of each authorized document. An audience-specific token, the `setup:draft:suggest` scope, and the matching live grant are required. Returns the private review path and receipt metadata. |

The founder still uses the existing setup operations to save the draft and complete installation. Save binds ratification evidence separately to each exact draft. Completion checks both current draft IDs and their evidence. The submission input has no fields for ratification, admission settings, or workspace authority. No MCP resource exposes the grant, draft, or suggestion. Grants expire after 30 minutes and close when setup completes.

## Proposed image references

Pin the uninitialized Riverbend installation after the verified founder Jordan Rivera saves Growers and Local shops. The draft is revision 3. Dates use December 8, 2026 and `America/New_York`. Capture with Chromium at 1440 × 868 and 390 × 854 CSS pixels, full page at CSS scale.

| State | Fixture and interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Suggestion ready in Founding documents | Open the saved Documents step after the provisioned assistant submits both documents. Select **Review suggestion**. The December 11, 2026 review decision moves the ratification fields to final Review. These two references reflect that decision. | [Desktop](split-mockups/founding-draft-handoff/setup/documents-suggestion-ready.png) | [Mobile](split-mockups/founding-draft-handoff/setup/documents-suggestion-ready-mobile.png) |
| Authorize an agent | Open **Agent drafts** with no active grant. Select both allowed documents and authorize the named assistant. | [Desktop](split-mockups/founding-draft-handoff/setup/authorize.png) | [Mobile](split-mockups/founding-draft-handoff/setup/authorize-mobile.png) |
| Connection brief ready | Open the waiting state for the recorded grant. Copy the brief, check for the suggestion, or revoke access. | [Desktop](split-mockups/founding-draft-handoff/setup/connection-ready.png) | [Mobile](split-mockups/founding-draft-handoff/setup/connection-ready-mobile.png) |
| Compare bylaws | Open the exact bundle at revision 3. Compare Article II wording and copy only the bylaws into the editor. | [Desktop](split-mockups/founding-draft-handoff/setup/review-bylaws.png) | [Mobile](split-mockups/founding-draft-handoff/setup/review-bylaws-mobile.png) |
| Compare initial voting policy | Switch tabs, inspect the difference in Growers approval, expand all rules, and copy only the voting policy into the editor. | [Desktop](split-mockups/founding-draft-handoff/setup/review-voting-policy.png) | [Mobile](split-mockups/founding-draft-handoff/setup/review-voting-policy-mobile.png) |

The live acceptance checks cover audience and scope checks, private draft access, the same receipt on replay across both gateways, expiry, revocation, completion, and edits that remain unsaved until the founder saves. The December 11, 2026 single-stack run exercised all five interactions. The exact visual gate remains open in both widths. The report records ten differences across the grant form, connection brief, draft form, and two suggestion comparisons. [Run the acceptance checks](local-development.md#verify-founding-document-drafts-and-agent-handoff)
