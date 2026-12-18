# People & memberships review

Approved at contract revision `0baca61631015a254e5d9804c9f872ecc743f364`. The [exact patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/people-memberships-contract.patch) covers the sitemap, OpenAPI, and MCP catalog together. [Proposed workflow](workflows.md#go-from-founding-setup-to-active-membership) · [Visual acceptance index](design-index.md#people--memberships)

## After founding setup

The setup receipt offers **Manage people & memberships** to the founder with current membership administration authority. Work Home directs them to the same place while the first admission is pending. The verified founder appears in the People directory with the **Founding administrator** label and their actual chamber membership count. The screen explains what to do with an eligible existing holder, an invitation recipient, and a connected membership source.

| Starting point | Shortest path | Authority and completion evidence |
| --- | --- | --- |
| Verified founder and a founding chamber with an authorized first-admission provision | Work Home or receipt → People & memberships → Review first admission → choose chamber → record decision, eligibility and acceptance | A current chamber reviewer with workspace membership administration records an existing dated decision under the exact in-force bylaw provision. The receipt shows the member, chamber, approval mode and effective time. |
| Existing verified person or recorded organization | People → holder → Add to chamber → review current requirements → admit | An authorized reviewer verifies eligibility and acceptance. If the chamber requires a binding Teamseed decision, the reviewer supplies the exact effective decision and confirms it applies to this holder and chamber. For an organization, record the verified authority of the person who accepted on its behalf. |
| Someone without a verified account | People & memberships → Invitations → Invite someone | Use the existing invitation and verification workflow. Admission timing follows the applicable chamber rule. |
| Connected system or missing configuration | Person → Add to chamber → select chamber → open the source instructions or Chamber settings | The configured source supplies eligibility through its existing API or MCP binding. An unresolved identity or stale source record keeps a next step instead of offering a manual admission. |
| End a chamber membership | Exact holding → End membership → review impact, record basis and evidence → confirm | The authorized operator records the reason and may add a separate message for the member. The saved end applies to that holding and keeps the prior dates, decisions, and ballot evidence. |
| End a representative’s authority | Exact organization holding → People and representation → End representation beside the person → confirm | The exact representation grant ends. The organization remains a member and other representatives keep their authority. The confirmation preserves the organization and chamber context. |

For a configured human-review chamber, direct admission reuses the admission rules and immutable outcome used for invitations. The direct flow creates an active holding only after the checks and confirmation. It does not create a sign-in identity or representation. An independent reviewer makes an ordinary human-review decision when the operator is the holder or acts for it. An already authorized decision can be recorded against the evidence path applicable to the chamber. The after-save receipt uses the normal holding reader and the reviewer can open its authorized history.

The one-time first-admission authority is an explicit Chamber settings selection, bound to an exact in-force bylaw clause on a chamber named in the founding receipt. It applies only to a chamber configured to require a binding decision and closes when its first holding takes effect. Prior effective membership continues to count after revocation. Where the governing records give no such authority, the UI shows the regular binding or connected-system requirements. It creates no special founder voting rights. Fractal Synapse’s normal Platfolio and employee-system paths stay source-managed. Its Investor chamber could use the first-admission path only if an applicable provision authorizes the decision being recorded and an administrator configures it.

Existing holdings prevent duplicate direct admission. An authorized operator follows the returned exact holding for pending or historical records. A stale chamber revision or a competing membership sends the operator to the current state with usable inputs retained. The request is retryable with its original idempotency key. During end reviews, Teamseed shows readable affected ballots with the candidate number. It retains frozen electorates and private receipts. Source-owned eligibility corrections use the source. Existing legacy manual revocations retain their payload. The patch requires an end basis and evidence for new direct holdings and configured human-review holdings. That conditional requirement affects existing clients of that managed flow.

## Working groups and chambers

| Label | Purpose | Example |
| --- | --- | --- |
| **Chambers** | Cooperative memberships and their voting capacities | An eligible member participates through Employees or Delivery partners. An organization participates through a named, authorized representative. |
| **Working groups** | Optional collaboration and access scopes for internal records, project ownership and delegated review | Operations can bring together people from different chambers to manage its own documents and projects. |

Working groups rename the existing user-facing Team concept. Existing URLs, IDs, authorizations, and read operations retain their scope. Home displays **Your working groups** only when the person has assignments. The compact workspace uses the same menu as the other signed-in pages. Governed membership appears under **Account → Membership** and in **Governance → Chambers**. Working group management is outside this patch. A real group directory and assignment flow can be proposed when the cooperative has a working group to manage, without blocking initial membership.

## Desktop and mobile review

Riverbend is a synthetic fixture. Jordan Rivera has founder authority and the permissions needed for the pictured states. The initial Growers chamber explicitly authorizes a recorded first decision. The later Local shops chamber permits a different verified reviewer to make the ordinary admission. Northline Systems already has two authorized representatives on an organization holding. Each state pins its own fixture so the resignation and representative-end examples are independent.

| Page and state | Required review interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Work Home · founder with no prior admissions | Open People & memberships from the founder action. Verify that an empty group area takes no space. | [Desktop](people-memberships-mockups/founder-home.png) | [Mobile](people-memberships-mockups/founder-home-mobile.png) |
| Work Home · member with a working group | Verify that the two cards use separate labels and link to the member’s capacity and group scope. | [Desktop](people-memberships-mockups/member-home.png) | [Mobile](people-memberships-mockups/member-home-mobile.png) |
| People & memberships · fresh | Open Jordan’s verified person record from the first-admission action. Follow separate invitation and chamber settings destinations when authorized. | [Desktop](people-memberships-mockups/people-first.png) | [Mobile](people-memberships-mockups/people-first-mobile.png) |
| People & memberships · directory | Search and open Maya or Northline. Verify that a verified account can appear with zero chamber memberships. | [Desktop](people-memberships-mockups/people-directory.png) | [Mobile](people-memberships-mockups/people-directory-mobile.png) |
| Person · existing account | Verify personal membership and organization representation separately. Open Add to chamber or the exact organization holding. | [Desktop](people-memberships-mockups/person-detail.png) | [Mobile](people-memberships-mockups/person-detail-mobile.png) |
| Chamber settings · first-admission authority | Open **Manage admissions**. Read the selected in-force provision, inspect the saved reviewer, and verify the save and cancel controls. | [Desktop](people-memberships-mockups/first-admission-authority.png) | [Mobile](people-memberships-mockups/first-admission-authority-mobile.png) |
| Person · first admission review | Verify Jordan and the dated external founding record. Confirm eligibility and acceptance for Growers. | [Desktop](people-memberships-mockups/first-admission.png) | [Mobile](people-memberships-mockups/first-admission-mobile.png) |
| Person · existing user admission | Select Local shops for Maya. Verify the two references and record the authorized review. | [Desktop](people-memberships-mockups/existing-admission.png) | [Mobile](people-memberships-mockups/existing-admission-mobile.png) |
| Exact holding · admission receipt | Verify the active status, recorded time and authority. Follow the exact chamber and People & memberships links. | [Desktop](people-memberships-mockups/admission-recorded.png) | [Mobile](people-memberships-mockups/admission-recorded-mobile.png) |
| Exact holding · end membership review | Read the affected ballot. Record the reason and the resignation evidence, then confirm or cancel. | [Desktop](people-memberships-mockups/end-membership.png) | [Mobile](people-memberships-mockups/end-membership-mobile.png) |
| Exact organization holding · end representation review | Check Robin’s identity, the exact chamber holding and the retained representative. Record the reason, then confirm or cancel. | [Desktop](people-memberships-mockups/end-representation.png) | [Mobile](people-memberships-mockups/end-representation-mobile.png) |

The static PNGs use Chromium, 1440 × 868 and 390 × 854 CSS viewports, scale 1, English (US), Eastern time, and the Teamseed light palette. Full-page captures scroll when content exceeds the viewport. The mockup date and names are fixture data. [Renderer](people-memberships-mockups/render.ts)

## Contract and verification map

| Bound surface | Design contract |
| --- | --- |
| Home and receipt | Reuse `getWorkHome` and `getInstallationSetup`. Extend the private Work Home projection with an authorized first membership destination. Keep the existing receipt format and add the authorized route link. |
| People directory and exact subject | Add browser-only `listMembershipSubjects` and `getMembershipSubject`. Keep Memberships and Invitations at their existing route and preserve filtered and exact links. |
| Admission | Add browser-only `listDirectAdmissionOptions` and `recordDirectMembershipAdmission`. Extend the human-review configuration on `updateChamber` with the optional first-admission provision. Existing sources continue to use `recordChamberEligibility`. |
| End membership or representation | Reuse `decideMembership` and `revokeRepresentation`. Add scoped end evidence where the chamber’s managed workflow requires it. Reuse exact holdings and outcome readers. |
| Working groups | Keep `listTeams`, `getTeam`, the existing `teamId` scope, and existing paths. Update the human-facing labels for workspace, search, knowledge and projects when they name that scope. |
| MCP | Register the four operations as browser-only. Preserve the connected eligibility tool and existing catalog arguments and resources. |

Before implementing, review the first-admission rule, ordinary independent review, and the conditional end-evidence requirement together. Acceptance should verify an eligible first admission, a denied unconfigured or connected-source attempt, a stale revision, concurrent first-admission submissions, a revoked first holder, and resumption of the existing invitation flow. It should verify each end separately, including the effects on the exact holding, open ballot, prior receipts, and other representatives. Test the founder role and a non-admin without directory access. Exercise a reader with an assigned working group and a founder without assignments. Run the approved visual references through the single-stack runner after they become active in the design index.

## Single-stack verification

The disposable Riverbend run `teamseed-audit-3934949` checked all 22 desktop and mobile references. The functional checks passed, including the founder’s first admission, replay, simultaneous admission attempts, closure after a first holder’s membership ends, independent personal and organization holdings, revocation evidence, and continued access to the exact private vote receipt. It also checked that the live MCP catalog omits the browser-only admission operations. The strict comparison reported zero exact image matches. Each capture and pixel diff is available in the local [run report](../.teamseed/visual/teamseed-audit-3934949/people-memberships/report.json).

The open differences included the shared workspace masthead and navigation, panel spacing, date and fixture labels, and the controls for choosing between binding and founding approval. The admission receipt artwork also showed the recorded reviewer and committee label. At the time of this run, the HTTP projection supplied the recorded time, authority mode, and readable bylaw. The [follow-up patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/people-memberships-follow-up.patch) was proposed to supply the two labels and reconcile the representation response schema with the required recorded end time.

### Page-by-page rerun

The single-stack run `teamseed-audit-4106188` captured all 22 approved references. Browser interactions, live HTTP checks, and MCP discovery passed. The strict comparison matched ten references pixel for pixel. The [comparison report](../.teamseed/visual/teamseed-audit-4106188/people-memberships/report.json) records exact captures and pixel counts for the open states.

| Page | Exact | Still open |
| --- | ---: | --- |
| Work Home | 4 of 4 | None |
| People & memberships | 4 of 4 | None |
| Person or organization | 0 of 6 | Holder and organization wording, authority text, and bylaw citation labels |
| Chamber settings | 0 of 2 | Bylaw and reviewer labels, spacing, and access to the name, voting eligibility, and archive controls |
| Membership review | 2 of 6 | Admission receipt fields and end-representation copy and compact layout |

The two Membership review matches are the desktop and mobile End membership states. The locked contracts and proposed follow-up patch retain their review versions. No rendering exceptions are recorded.

### Strict comparison before the approved follow-up

The fresh Riverbend run `teamseed-audit-55034` captured all 22 references. Twelve matched exactly. All browser interactions and live HTTP and MCP checks passed. The gate returned a failure for the ten pixel differences. [Capture report](../.teamseed/visual/teamseed-audit-55034/people-memberships/report.json)

| Indexed page | Exact | Remaining reference differences |
| --- | ---: | --- |
| Work Home | 4 of 4 | None |
| People & memberships | 4 of 4 | None |
| Person or organization | 0 of 6 | Person detail and ordinary admission artwork use short names or pronouns where the app uses the saved names or neutral copy. The first-admission artwork describes the decision authority as “Decided by the Membership committee.” The live form labels it as configured authority while the operator verifies the decision. Both admission states link the exact bylaws, whose locked references provide the section title and path without a numeric edition label. |
| Chamber settings | 2 of 2 | None. The focused editor uses the saved bylaw editions and keeps the rest of the settings on the chamber’s main view. |
| Membership review | 2 of 6 | End membership matches both widths. The admission receipt now shows the exact fixture timestamp. The pending patch covers the recorded reviewer and saved committee label. The receipt artwork also shows a numeric bylaw edition label absent from the reference projection. Both End representation captures have the reference dimensions and differ in the retained-authority and ballot-impact copy. The app uses the recorded names. |

The comparison used the then-approved PNGs without exceptions. The maintainer subsequently approved the [follow-up patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/people-memberships-follow-up.patch) and the copy below. The follow-up contracts are locked at `0d1f391232866649573edbc2f2d39bf09aac1a0e`.

### Approved follow-up contract

Add a read-only positive integer `editionNumber` to `BylawSectionReference`. Resolve it using the cited `documentId` and `versionId` after the existing read authorization succeeds. When a new bylaw edition takes effect, a historical receipt or outcome keeps the ordinal and link of its original cited edition. Older saved response replays can omit the number, and the link can still display the section when the number is absent. The sitemap specifies how to display it on Chamber settings, Person and admission, Membership review, and Account Membership outcomes.

The draft retains the recorded reviewer, saved authority label, and representation end timestamp from the earlier patch. These operations are browser-only in the MCP catalog. Verify the regular and first-admission references, a receipt citing an older edition after a new one takes effect, and omission of the entire citation for a reader without access.

### Approved copy changes

The approved changes apply to the desktop and mobile reference for each listed state. They use the full saved names and distinguish a configured decision authority from a verified decision. The renderer regenerated the Person detail, First admission, Existing admission, and End representation reference pairs.

| State and element | Earlier reference | Approved reference |
| --- | --- | --- |
| Person detail · empty personal holdings | Maya has no chamber memberships in her own name. | This person has no chamber memberships in their own name. |
| Person detail · organization representation | Maya acts for Northline Systems in Delivery partners. | Maya Ortiz acts for Northline Systems in Delivery partners. |
| Person detail · exact holding link | Open Northline’s membership | Open membership for Northline Systems |
| First admission · configured decision authority | Decided by the Membership committee | Decision authority · Membership committee |
| Existing admission · introduction | Use the verified account that is already in Riverbend. | Use the verified account that is already in Riverbend Cooperative. |
| Existing admission · account continuity | Maya will use the same account. Membership takes effect when you record the admission. | Maya Ortiz will use the same account. Membership takes effect when you record the admission. |
| End representation · retained authority | Northline’s membership and Avery’s authorization stay active. | The membership and Avery Chen’s authorization stay active. |
| End representation · ballot impact | Review Robin’s existing authorization against the open ballot before recording the change. Teamseed keeps that ballot’s opening snapshot and receipts. | Review Robin Shah’s authorization against the open ballot before recording the change. Teamseed keeps that ballot’s opening snapshot and receipts. |

The application uses the following exact copy from the approved artwork. The version and section come from the cited edition. The receipt shows the reviewer and authority label when returned.

| State and element | Earlier application | Approved application |
| --- | --- | --- |
| First admission · bylaw link | Bylaws · §2.6 Founding admissions | Bylaws v1 · §2.6 Founding admissions |
| Existing admission · bylaw link | Bylaws · §2.4 Local shop membership | Bylaws v1 · §2.4 Local shop membership |
| Admission receipt · reviewer | Absent | Recorded by · Jordan Rivera |
| Admission receipt · authority value | Absent | Membership committee |
| Admission receipt · bylaw link | Bylaws · §2.6 Founding admissions | Bylaws v1 · §2.6 Founding admissions |

The Person detail link uses `Open membership for {organizationName}`. Existing person admission uses `{displayName} will use the same account. Membership takes effect when you record the admission.` The original admission receipt pair includes the approved reviewer, authority, and bylaw text.

### Verified after the approved follow-up

The fresh Riverbend single-stack run `teamseed-audit-277902` matched all 22 desktop and mobile references exactly. [Capture report](../.teamseed/visual/teamseed-audit-277902/people-memberships/report.json)

| Page | Exact matches |
| --- | ---: |
| Work Home | 4 of 4 |
| People & memberships | 4 of 4 |
| Person or organization | 6 of 6 |
| Chamber settings | 2 of 2 |
| Membership review | 6 of 6 |

The live checks recorded an admission with the reviewer, saved authority, and exact v1 sections. The member outcome linked the same edition. A former member without bylaw read access received the outcome without citation metadata. The operator finalized the ballot adopting v2 and verified that the admission receipt still returned the original v1 citation. The representation revoke response matched the saved end timestamp, and MCP discovery excluded the browser-only admission operations.

The staging candidate reran the 22-state gate after the Working groups region was labelled for assistive technology. All 22 matched again. [Staging candidate capture report](../.teamseed/visual/teamseed-audit-334160/people-memberships/report.json)

The retained Fractal Synapse browser checks exercised the membership and invitation flows and verified that Operations preserves its scope in Search and Knowledge in both viewports. The Account sign-out check verifies the exact Teamseed sign-in address and confirms the ended session receives HTTP 401. The rerun passed 24 browser checks, including sign-out on desktop and mobile, with four skips for checks reserved for a particular viewport or a separate fixture run.
