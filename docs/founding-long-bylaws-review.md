# Long founding bylaws review

These proposed mockups use the preserved Fractal Synapse bylaws Draft 2, which contains about 4,300 words, 12 articles, 41 numbered clauses, and drafting notes. Draft 2 is the exact imported baseline in the example. Drafts 3–5 and the agent suggestion are fictional design examples. The temporary renderer loads the complete preserved document for the reader and derives the comparisons from the actual base text. The images show the portions needed for each state.

## How the example works

| Save | What happened | Articles |
| --- | --- | --- |
| Draft 2 | The founder imported the existing bylaws. | All 12 |
| Draft 3 | The founder edited the admissions review and notice delivery record. | II and III |
| Draft 4 | The founder saved selected agent-assisted changes for alternative participation, draft attribution and public benefit reporting. | III, IV and VIII |
| Draft 5 | The founder clarified authority to advance drafts and the link from a ratification record to its exact text. | IV and XI |

Each save creates a new exact snapshot with a parent, author and time. An optional note describes the purpose of the save. Save several clause edits together as one draft. Opening an earlier draft or comparing any two drafts has no effect on the current draft. Private draft numbers are independent of the official editions. The first recorded ratified bylaws are Edition 1.

### Follow the changes

In **Changes**, compare from Draft 2 to Draft 5 for the cumulative change or from Draft 4 to Draft 5 for the latest save. The cumulative example has 6 changed clauses across 5 articles, with 5 edits, 1 addition, and 36 unchanged clauses. Jump through the affected articles or use Previous change and Next change. Read the full clause or open the same anchor in **Full document** for surrounding context. The full reader contains all 12 articles, all numbered clauses, and the drafting notes. Desktop has a contents rail. Mobile has a Contents disclosure and stacks the comparison wording in labeled order.

### Bring agent suggestions into the working draft

The founder shares the relevant excerpt or the exact draft Markdown with the agent in its client. The agent also has the grant ID and exact starting draft ID. For targeted edits, the proposed submission carries the stable clause identifier, a fingerprint of its starting text, and its suggested Markdown. An addition pins the insertion point. A full-document suggestion can still be compared by article and clause before the founder imports any part of it. The saved document remains one book.

The stale suggestion in the example is based on Draft 4. The founder has since saved Draft 5. Both changed §4.5, so the review shows three versions of the affected wording: the shared base, the current text, and the suggestion. The founder can keep the current wording, use the suggested wording, or combine them in the editor. The change to §8.2 can be selected independently because Draft 5 kept the §8.2 wording from Draft 4. Nothing is written on selection. **Save as new draft** would create Draft 6 from Draft 5. If the current draft changed again, reopen the comparison against the new current draft and preserve the unsaved editor values.

### Record the exact ratified drafts

Review identifies the exact saved bylaws and policy draft together, with links to read each one. The example shows missing ratification evidence and leaves recording disabled. Review the exact text and record each ratification date and source in the existing founding workflow. Changed wording or rules requires new confirmation against that exact draft. Bylaw wording changes require rechecking saved chamber-admission citations under the current contract. Recording setup uses the selected ratified snapshots and yields the normal receipt with exact official edition links. The founding draft trail remains private.

## Proposed desktop and mobile states

Fixtures use the preserved baseline, synthetic history through Draft 5, an agent suggestion pinned to Draft 4, and a policy Draft 3 label for the final review example. All views are for the verified founding claim owner. Use 1440 × 868 and 390 × 854 CSS viewports in Chromium, with Eastern time for historical sample timestamps.

| State | Review interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Draft history | Reopen any exact save and compare it with the current draft. | [Desktop](split-mockups/founding-draft-handoff/setup/long-bylaws/draft-history.png) | [Mobile](split-mockups/founding-draft-handoff/setup/long-bylaws/draft-history-mobile.png) |
| Compare Draft 2 and Draft 5 | Filter to changed clauses, jump to §4.5, expand its unchanged wording, then continue to §8.2. | [Desktop](split-mockups/founding-draft-handoff/setup/long-bylaws/compare-drafts.png) | [Mobile](split-mockups/founding-draft-handoff/setup/long-bylaws/compare-drafts-mobile.png) |
| Full Draft 5 | Open §4.5 directly from Changes, then use Contents to jump to any article. | [Desktop](split-mockups/founding-draft-handoff/setup/long-bylaws/full-document.png) | [Mobile](split-mockups/founding-draft-handoff/setup/long-bylaws/full-document-mobile.png) |
| Stale agent suggestion | Keep Draft 5 wording in §4.5 and independently select the clean change to §8.2. | [Desktop](split-mockups/founding-draft-handoff/setup/long-bylaws/stale-agent-suggestion.png) | [Mobile](split-mockups/founding-draft-handoff/setup/long-bylaws/stale-agent-suggestion-mobile.png) |
| Edit selected clause | Review the selected §8.2 wording, edit it, and preview or save the resulting full draft. | [Desktop](split-mockups/founding-draft-handoff/setup/long-bylaws/edit-selected-section.png) | [Mobile](split-mockups/founding-draft-handoff/setup/long-bylaws/edit-selected-section-mobile.png) |
| Exact founding review | Read both pinned drafts, then supply each ratification date and source to enable confirmation. | [Desktop](split-mockups/founding-draft-handoff/setup/long-bylaws/exact-founding-review.png) | [Mobile](split-mockups/founding-draft-handoff/setup/long-bylaws/exact-founding-review-mobile.png) |

## Revised contract for review

The [exact revised patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/founding-draft-handoff-contract.patch) includes the original agent handoff and the long-document workflow. It applies to approved revision `e2d242272d37d494905169c33b2ab0f9bdc866b4` and proposes contract version `0.29.0-draft`. The [handoff operation map](founding-draft-handoff-review.md#contract-changes) identifies the browser and agent operations.

- **Private history.** Save an immutable snapshot for each changed document, with an author, parent and optional note. The founder can list, open and compare exact drafts, including after setup completes. A no-op save or a save that changes only setup details or ratification evidence adds no document revision. The imported Draft 2 can retain its number without creating a Draft 1.
- **Clause suggestions.** A grant pins the exact base for each selected document. The shared HTTP and MCP submission accepts a whole document or clause replacements, insertions and removals against those bases. Indexed ranges carry stable IDs and SHA-256 fingerprints of their exact UTF-8 bytes. Agent changes stay separate from the founder’s draft. The founder reviews competing edits against the common base and saves any selected changes through the existing setup operation.
- **Exact ratification.** Save ratification evidence separately against each current draft ID. Editing a document or its structured rules clears its evidence. Completion requires the current setup revision, both current draft IDs, and evidence for each. The private receipt links the source drafts to the first official editions. Earlier completion receipts stay readable in their original form.

The [approved lock](contract-lock.json) pins revision `3cd45678deff0374555f334119ea7524f2897c9e`. The December 11, 2026 single-stack run imported the preserved Draft 2, walked through repeated saves, read and compared exact drafts, reviewed competing clause changes, and recorded the exact ratified pair. It also verified private access, replay across HTTP and MCP, grant expiry, and invalidation of ratification evidence after a draft changes. The strict visual gate remains open for all 12 references, including the clause editor and final Review. [Run the acceptance checks](local-development.md#verify-founding-document-drafts-and-agent-handoff)
