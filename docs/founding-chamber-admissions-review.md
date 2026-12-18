# Final chamber admissions step

Approved in contract revision `e2d242272d37d494905169c33b2ab0f9bdc866b4`. [Exact contract patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/founding-chamber-admissions-contract.patch) · [Founding setup catalog](design-index.md#founding-setup) · [Chamber settings catalog](design-index.md#admin-chamber)

## Founding workflow

Name the chambers, enter the ratified founding documents, and review the exact wording and sources. From Review, open **Chamber admissions** as the final step. A founder can choose **Set up later** for any chamber and still record founding setup. A chamber with deferred admissions can appear in the voting policy. Its admission actions open when the relevant authority is configured.

| Choice | What the founder supplies | What happens after setup |
| --- | --- | --- |
| **Human review** | Choose the exact bylaw section, identify the role or body with authority, and designate the founding administrator as the initial reviewer if the provision authorizes that person. Select whether a binding decision is needed to admit or decline an applicant. | The invitation path opens with the saved rule. A reviewer needs both the chamber assignment and current membership administration authority. Configure other verified reviewers in Chamber settings. |
| **Connected system** | Choose the exact bylaw section and enter the intended system’s name. | **Connection needed** stays visible until an administrator selects a provisioned, enabled system in Chamber settings. The connected system can submit verified eligibility via API or MCP. |
| **Set up later** | Leave the chamber unconfigured. | **Admissions not set up** links to Chamber settings. |

Read a cited section in a dialog on desktop or a bottom sheet on mobile. Close the reader without losing the current form. The draft selection carries the rendered section ID and the SHA-256 digest of the reviewed bylaw Markdown. If the wording changes before completion, reselect the affected citations using the new draft. At completion, Teamseed resolves each citation to the exact recorded bylaw edition and section. If an admissions save succeeds but the completion reply is lost, reopen setup and recover the saved draft or founding receipt using the existing replay flow.

The receipt records admission states at completion. **Manage chamber admissions** opens the current chamber list. When a chamber is eligible for a Teamseed invitation, the receipt can offer **Invite a member**. A founder who has authority to record setup still needs a separately admitted membership or representation to vote.

## Route and operation map

| Surface | Proposed contract |
| --- | --- |
| [Founding setup](design-index.md#founding-setup) | Reuse `getInstallationSetup`, `saveInstallationSetup` and `completeInstallationSetup` at `/setup?step=admissions`. Save any per-chamber selections through the existing draft; inspect the returned revision before confirmation. |
| [Chamber settings](design-index.md#admin-chamber) | Extend `getManagedChamber` and `updateChamber` with the current admission setting and available provisioned connections. Use authorized record lookups for bylaw editions and people. Add browser-only `PUT /api/v1/admin/chambers/{chamberId}/admission-holders/{externalHolderId}` to verify a generic external holder mapping. |
| [Membership review](design-index.md#admin-member) | Enforce the current reviewer assignment and the pending request’s captured decision requirement and bylaw citation. Keep existing recorded outcomes and their exact evidence. |
| Connected system | Add `POST /api/v1/chambers/{chamberId}/membership-eligibility` and `teamseed_record_chamber_eligibility`. Both use the same command and return the same receipt shape. The gateway supplies the identity and channel. |

A provisioned integration acts under its own OAuth identity, exact gateway audience, and `membership:sync` authority on a single selected chamber per configuration. The eligibility operation resolves an existing verified individual or organization mapping. An authenticated Platfolio adapter can supply existing compatible mappings when configured. A new generic source uses the browser mapping operation where an external holder has no verified match. The first schema covers eligibility and an evidence reference. Existing verified Platfolio activity and level calculation follow their own path.

Repeating the same normalized report for the same source revision returns the existing receipt. An older previously unseen revision, a conflicting replay, or an attempt to alter another source’s holding fails. A report affects future eligibility and preserves frozen electorates, historical outcomes, and separate representative authority. Existing chambers, invitation modes, and source assignments keep their behavior until an authorized operator changes them.

The earlier verified founder claim is a separate review item.

## Visual review

Riverbend’s prospective Growers chamber designates Jordan Rivera for human review under Article II, §2.3. Local shops records its intended registry and citation under §2.4. Supporters defers admissions.

| State | Required interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Final chamber admissions step | As the verified claim owner, open from Review, switch paths, review values and confirm the saved revision. | [Desktop](split-mockups/founding-chamber-admissions/setup/chamber-admissions.png) | [Mobile](split-mockups/founding-chamber-admissions/setup/chamber-admissions-mobile.png) |
| Read selected bylaw section | Open the Growers provision, then close the reader and return focus to the opener with the draft intact. | [Desktop](split-mockups/founding-chamber-admissions/setup/bylaw-section-open.png) | [Mobile](split-mockups/founding-chamber-admissions/setup/bylaw-section-open-mobile.png) |
| Founding receipt (historical) | The [approved founding receipt](founding-receipt-review.md) replaces this layout. The links to the recorded edition, chamber settings, and invitations remain available as authorized. | [Desktop](split-mockups/founding-chamber-admissions/setup/admissions-receipt.png) | [Mobile](split-mockups/founding-chamber-admissions/setup/admissions-receipt-mobile.png) |

Use 1440 × 868 and 390 × 854 CSS viewports, the Riverbend fresh-installation profile and the approved founding clock and locale. For the full-page gate, also exercise deferring every chamber, a changed bylaw section, a stale draft, connected-only admissions, and the legacy receipt. Run the single-stack audit with the two OAuth audiences and verify authorized system reporting, wrong source and wrong chamber rejection, unmapped identity, stale reports, source replay across transports, and frozen ballot evidence.

## Implementation evidence

The single-stack run `teamseed-audit-2125312` closed all six new references with zero changed pixels. It exercised founding, exact bylaw citation, keyboard return from the section reader, the saved receipt, and activation of a provisioned connection from Chamber settings. Live API and MCP calls verified explicit holder mapping, audience and chamber boundaries, stale and conflicting revision rejection, cross-transport replay, and source-owned revocation without granting representation. See [the audit command](local-development.md#verify-final-chamber-admissions).

The separate founding regression run `teamseed-audit-2139634` passed bundled Keycloak verification, empty startup, founding draft recovery and atomic completion, and the first invitation, ballots, and knowledge export with the compatibility fixture.

The connected-system implementation uses an explicit verified holder mapping. Automatic reuse from Platfolio still requires an authoritative mapping of external holder IDs. The existing Platfolio activity and authorization records identify Teamseed memberships and participants.
