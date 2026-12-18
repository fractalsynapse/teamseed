# Teamseed mockups

**Approved public design baseline · December 3, 2026.** The [approved snapshot](https://github.com/fractalsynapse/teamseed/tree/e08f623de898a6c4370ea7da562fbc408421050f/docs/mockups) covers the public pages, 404 fallback, and anonymous authentication. The current mockups illustrate updated membership and knowledge export flows. [Product design guide](../design.md) · [Service design guide](../workflows.md) · [Contract lock](../contract-lock.json)

## Which application owns the artwork

| Application | Workflow references |
| --- | --- |
| **TeamSeed** | This directory holds the cooperative profile's artwork for founding, membership, chambers, proposals, voting, decisions, progress, and cooperative publication and recovery. It includes full-page renders of shared controls in their cooperative settings, such as account linking, scoped search, citations, and export receipts. [TeamSeed design index](../design-index.md#page-catalog) |
| **TreeSeed** | The standalone publication profile keeps its own desktop and mobile references for groups, books and editions, collection releases, account, and XML transfer and recovery. [TreeSeed mockup catalog](https://github.com/fractalsynapse/treeseed/blob/main/docs/mockups/README.md) |
| **Fractal Synapse website** | The website owns the live corporate pages and the external reader when enabled. The original combined-release artwork in this directory is historical and supports the split review and its fixtures. [Website design index](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#public-site-and-sign-in) · [TeamSeed split review](../design-index.md#repository-split-review) |

## Round 20 · Public inquiries

**Historical corporate design.** General contact uses the [Get involved page](get-involved/index.png). Investor contact uses the [approved investor copy](cooperative/membership/investors/copy.md) and keeps the [mini prospectus](cooperative/membership/investors/mini-prospectus.pdf) available before any form is filled out. Both forms can be used while signed out.

### General contact

The supplier card opens the form with **Supplier inquiry** selected. The [linked-account recovery page](sign-in/recovery/linked-accounts.png) opens it with **Account access** selected. The topic routes the message to a designated recipient. The form records a contact message. Customers and suppliers qualify for membership through Platfolio activity.

| View | Mockups | What to review |
| --- | --- | --- |
| Project question | [Desktop](get-involved/project-inquiry.png) · [Mobile](get-involved/project-inquiry-mobile.png) | Choose a topic, enter a reply email, and describe the project question. |
| Supplier contact entry | [Desktop](get-involved/supplier-inquiry.png) · [Mobile](get-involved/supplier-inquiry-mobile.png) | The supplier card opens the contact form with its topic already selected. |
| Account access entry | [Desktop](get-involved/account-access-inquiry.png) · [Mobile](get-involved/account-access-inquiry-mobile.png) | The linked-account recovery link opens the contact form with account access selected. |
| Submitting | [Desktop](get-involved/message-sending.png) · [Mobile](get-involved/message-sending-mobile.png) | See that the message is being sent and prevent accidental repeat submissions. |
| Invalid email | [Desktop](get-involved/message-check-email.png) · [Mobile](get-involved/message-check-email-mobile.png) | Correct the address in place. The selected topic and message are still visible. |
| Missing message | [Desktop](get-involved/message-needed.png) · [Mobile](get-involved/message-needed-mobile.png) | See which field needs an answer before submitting. |
| Receipt uncertain | [Desktop](get-involved/message-retry.png) · [Mobile](get-involved/message-retry-mobile.png) | Retry the same submission with the entered values preserved. |
| Wait before retrying | [Desktop](get-involved/message-rate-limited.png) · [Mobile](get-involved/message-rate-limited-mobile.png) | Keep entries available while the submission service asks the visitor to wait. |
| Message accepted | [Desktop](get-involved/message-received.png) · [Mobile](get-involved/message-received-mobile.png) | See confirmation inline and know that replies go to the email address supplied. |

### Investor inquiries

The investor page keeps the prospectus download near the introduction. On mobile, **Jump to inquiry** moves directly to the approved form. Visitors can submit just their name and reply email. Staff follow up separately from the authorized invitation and admission process. [Investor membership lifecycle](#investor-invitation-and-admission)

| View | Mockups | What to review |
| --- | --- | --- |
| Investor inquiry ready | [Desktop](cooperative/membership/investors/inquiry-ready.png) · [Mobile](cooperative/membership/investors/inquiry-ready-mobile.png) | Name and email are enough. The message is optional and the prospectus is separately available. |
| Submitting | [Desktop](cooperative/membership/investors/inquiry-sending.png) · [Mobile](cooperative/membership/investors/inquiry-sending-mobile.png) | See that the inquiry is being sent before the page can confirm receipt. |
| Invalid email | [Desktop](cooperative/membership/investors/inquiry-check-email.png) · [Mobile](cooperative/membership/investors/inquiry-check-email-mobile.png) | Correct the reply address beside its label. |
| Receipt uncertain | [Desktop](cooperative/membership/investors/inquiry-retry.png) · [Mobile](cooperative/membership/investors/inquiry-retry-mobile.png) | Resume the same submission from the investor page. |
| Wait before retrying | [Desktop](cooperative/membership/investors/inquiry-rate-limited.png) · [Mobile](cooperative/membership/investors/inquiry-rate-limited-mobile.png) | Keep name, email, and any note in the form while waiting. |
| Inquiry accepted | [Desktop](cooperative/membership/investors/inquiry-received.png) · [Mobile](cooperative/membership/investors/inquiry-received-mobile.png) | Confirm the inquiry and explain how Fractal Synapse will follow up. |

The companion website owns the current public inquiry flow. [Get involved design](https://github.com/fractalsynapse/fractalsynapse-website/blob/main/docs/design-index.md#get-involved)

## Round 19 · Publication and export

**Proposed for review.** On December 18, Supplier onboarding v4 takes effect at 9 a.m. ET and is published at 10 a.m. ET. At 9:15 a.m. signed-in readers with access can export v4 as approved knowledge. The public reader and public export still use v3. In the withdrawal example on December 19, v4 remains the official strategy while its public projection becomes unavailable.

### Publication and exact citations

Start from the existing [decision](work/governance/decisions/dec_supplier_onboarding_v4/index.png) or the Publications queue. Use the existing [waiting preview](work/admin/publications/previews/preview_supplier_onboarding_v4/waiting.png), [ready preview](work/admin/publications/previews/preview_supplier_onboarding_v4/index.png), and [publication confirmation](work/admin/publications/previews/preview_supplier_onboarding_v4/published.png) for the normal document flow. The changed-projection example illustrates a separate change to the visibility of a related record.

| View | Mockups | What to review |
| --- | --- | --- |
| Publication queue | [Desktop](work/admin/publications/publication-queue.png) · [Mobile](work/admin/publications/publication-queue-mobile.png) | Find the exact in-force edition ready for review while v3 is still public. |
| Choose a document source | [Desktop](work/admin/publications/select-document.png) · [Mobile](work/admin/publications/select-document-mobile.png) | Pin an exact edition and confirm the proposed public address. |
| Choose a decision source | [Desktop](work/admin/publications/select-decision.png) · [Mobile](work/admin/publications/select-decision-mobile.png) | Pin a recorded decision as a separate publication. |
| Expired preview | [Desktop](work/admin/publications/previews/preview_supplier_onboarding_v4/preview-expired.png) · [Mobile](work/admin/publications/previews/preview_supplier_onboarding_v4/preview-expired-mobile.png) | Identify the source and generate a fresh preview. |
| Public projection changed | [Desktop](work/admin/publications/previews/preview_supplier_onboarding_v4/preview-changed.png) · [Mobile](work/admin/publications/previews/preview_supplier_onboarding_v4/preview-changed-mobile.png) | Review a new projection when a previously public relationship loses access. |
| Renewed preview | [Desktop](work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-renewed.png) · [Mobile](work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-renewed-mobile.png) | Review the full projection again before publishing from a fresh preview. |
| Updated links preview | [Desktop](work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-updated-projection.png) · [Mobile](work/admin/publications/previews/preview_supplier_onboarding_v4_renewed/preview-updated-projection-mobile.png) | Check the visitor view after a related publication loses public access. |
| Decision preview | [Desktop](work/admin/publications/previews/preview_supplier_onboarding_v4_decision/decision-preview.png) · [Mobile](work/admin/publications/previews/preview_supplier_onboarding_v4_decision/decision-preview-mobile.png) | Review the outcome, effective date, and authorized public link to the adopted strategy. |
| Published decision | [Desktop](record/supplier-onboarding-v4-decision/published-decision.png) · [Mobile](record/supplier-onboarding-v4-decision/published-decision-mobile.png) | Read and cite the approved decision projection. |
| Current reader before release | [Desktop](record/supplier-onboarding/before-v4-publication.png) · [Mobile](record/supplier-onboarding/before-v4-publication-mobile.png) | At 9:15 a.m. the public address still opens v3. Its citation points to the exact v3 edition. |
| Current reader after release | [Desktop](record/supplier-onboarding/current-edition-v4.png) · [Mobile](record/supplier-onboarding/current-edition-v4-mobile.png) | The current address opens v4 and links to the earlier public edition. |
| Earlier permalink | [Desktop](record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-edition-v3.png) · [Mobile](record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-edition-v3-mobile.png) | Read and cite v3 by its exact URL after v4 is published. |

### Withdraw a public edition

Only an authorized publisher can withdraw a named public edition. In this example, edition 3 retains a public exact permalink under the applicable retention policy. The current book address has no edition to display after withdrawal. The separately published decision remains visible with its public references refreshed.

| View | Mockups | What to review |
| --- | --- | --- |
| Manage publication records | [Desktop](work/admin/publications/edition-management.png) · [Mobile](work/admin/publications/edition-management-mobile.png) | Identify the exact current publication and open its withdrawal review. |
| Confirm withdrawal | [Desktop](work/admin/publications/withdraw-edition.png) · [Mobile](work/admin/publications/withdraw-edition-mobile.png) | Read the scope and required reason, and distinguish the affected public links from the official strategy. |
| Withdrawal recorded | [Desktop](work/admin/publications/edition-withdrawn.png) · [Mobile](work/admin/publications/edition-withdrawn-mobile.png) | See the withdrawn public edition and follow the internal version still in force. |
| Unavailable public link | [Desktop](404/index.png) · [Mobile](404/mobile.png) | The withdrawn edition’s exact link and the current book address use the generic 404. |
| Earlier permalink after withdrawal | [Desktop](record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-link-after-withdrawal.png) · [Mobile](record/supplier-onboarding/versions/ver_supplier_onboarding_3/earlier-link-after-withdrawal-mobile.png) | An independently authorized earlier edition can still be cited by its exact URL. |
| Decision after document withdrawal | [Desktop](record/supplier-onboarding-v4-decision/decision-after-withdrawal.png) · [Mobile](record/supplier-onboarding-v4-decision/decision-after-withdrawal-mobile.png) | Read the separately authorized decision after its link to the withdrawn public edition is removed. |

### Export approved knowledge

The signed-in **Export** button still opens [all approved documents](work/knowledge/export.png) by default. Readers can narrow scope and verify the exact editions included. The public **Export knowledge** uses current public editions. The proposed export contract covers the file and the equivalent browser, API, and MCP workflows. [Workspace export contract](../mcp.yaml#L61)

| View | Mockups | What to review |
| --- | --- | --- |
| Workspace export before 9 a.m. | [Desktop](work/knowledge/snapshot-before-effective.png) · [Mobile](work/knowledge/snapshot-before-effective-mobile.png) | The 8:45 a.m. cutoff includes v3 and its 15-business-day target. |
| Workspace export before public release | [Desktop](work/knowledge/snapshot-before-publication.png) · [Mobile](work/knowledge/snapshot-before-publication-mobile.png) | The 9:15 a.m. cutoff includes the approved v4 and its 10-business-day target. |
| Earlier snapshot reopened | [Desktop](work/knowledge/earlier-snapshot.png) · [Mobile](work/knowledge/earlier-snapshot-mobile.png) | Download the dated v3 snapshot if still authorized or create a separate current snapshot. |
| Choose export scope | [Desktop](work/knowledge/choose-documents.png) · [Mobile](work/knowledge/choose-documents-mobile.png) | Start with all approved documents or choose particular complete documents. |
| Selected books preview | [Desktop](work/knowledge/selected-documents-preview.png) · [Mobile](work/knowledge/selected-documents-preview-mobile.png) | Verify the two exact editions before downloading one file. |
| Download confirmation | [Desktop](work/knowledge/download-started.png) · [Mobile](work/knowledge/download-started-mobile.png) | Show the filename and cutoff, and offer another download of the same artifact. |
| Interrupted download | [Desktop](work/knowledge/download-interrupted.png) · [Mobile](work/knowledge/download-interrupted-mobile.png) | Retry the file associated with the reviewed snapshot. |
| Snapshot access changed | [Desktop](work/knowledge/snapshot-access-changed.png) · [Mobile](work/knowledge/snapshot-access-changed-mobile.png) | Build a fresh snapshot from current permissions before downloading. |
| Workspace export after withdrawal | [Desktop](work/knowledge/snapshot-after-public-withdrawal.png) · [Mobile](work/knowledge/snapshot-after-public-withdrawal-mobile.png) | An authorized workspace export still includes v4 while it is in force. |
| HTTP and MCP results · Proposed | [Desktop](mcp/knowledge-export-result.png) · [Mobile](mcp/knowledge-export-result-mobile.png) | Review the same authorized snapshot ID, cutoff, filename, and checksum through both interfaces. |

### Archived public Markdown export

The [public XML workflow](../design-index.md#public-record) replaced these browser references. The Markdown preview and download remain covered through their HTTP contracts.

| Earlier browser state | Desktop | Mobile |
| --- | --- | --- |
| Choose shelves | [Desktop](archive/record/export-knowledge-pack.png) | [Mobile](archive/record/export-knowledge-pack-mobile.png) |
| Before v4 release | [Desktop](archive/record/public-export-before-v4.png) | [Mobile](archive/record/public-export-before-v4-mobile.png) |
| After withdrawal | [Desktop](archive/record/public-export-after-withdrawal.png) | [Mobile](archive/record/public-export-after-withdrawal-mobile.png) |

## Round 18 · Membership and identity

**Proposed for review.** Sign-in verifies the person. Membership identifies the individual or organization that holds a cooperative role. Representation authorizes a person to act for an organization in that role. These states use the existing account, administration, ballot, and provider paths.

### Platfolio activity and member capacities

Customers and suppliers qualify through verified Platfolio activity and relationship evidence. The employee system supplies employee provisioning and membership status. The earlier [employee record](work/admin/memberships/mem_avery_employee/index.png) remains the administration reference for that path.

| View | Mockups | What to review |
| --- | --- | --- |
| First Platfolio sign-in | [Desktop](work/account/membership/first-activity-sync.png) · [Mobile](work/account/membership/first-activity-sync-mobile.png) | Confirm that sign-in succeeded while the first activity sync is pending. |
| Activity checked | [Desktop](work/account/membership/activity-checked.png) · [Mobile](work/account/membership/activity-checked-mobile.png) | See that verified activity has yet to qualify for membership. |
| Memberships and capacities | [Desktop](work/account/membership/organization-capacities.png) · [Mobile](work/account/membership/organization-capacities-mobile.png) | See separate Customer and Supplier memberships for Northline Systems and Avery’s individual Employee membership. |
| Delayed sync · Member | [Desktop](work/account/membership/activity-sync-delayed.png) · [Mobile](work/account/membership/activity-sync-delayed-mobile.png) | See the last successful values and check exact ballot eligibility. |
| Delayed sync · Administrator | [Desktop](work/admin/memberships/mem_northline_supplier/source-sync-exception.png) · [Mobile](work/admin/memberships/mem_northline_supplier/source-sync-exception-mobile.png) | Trace the source activity issue separately from sign-in configuration. |

### Identity linking and recovery

An existing account can add Platfolio through proof of control. The [provider verification mockup](realms/teamseed/login-actions/first-broker-login/link-account.png) covers the broker entry for someone who already has a Teamseed account. The duplicate-account review is proposed for contract review. It shows the checks an authorized operator needs before resolving access.

| View | Mockups | What to review |
| --- | --- | --- |
| Start proof of control | [Desktop](work/account/link-platfolio-proof.png) · [Mobile](work/account/link-platfolio-proof-mobile.png) | Continue with the linked provider from the existing Teamseed account. |
| Link verified | [Desktop](work/account/platfolio-link-complete.png) · [Mobile](work/account/platfolio-link-complete-mobile.png) | See both methods on the same account and inspect memberships. |
| Link could not be verified | [Desktop](work/account/platfolio-link-conflict.png) · [Mobile](work/account/platfolio-link-conflict-mobile.png) | Retry the intended identity or use account recovery. |
| Only sign-in method | [Desktop](work/account/last-sign-in-protected.png) · [Mobile](work/account/last-sign-in-protected-mobile.png) | Recover or verify another usable method before removing this one. |
| Review unlinking | [Desktop](work/account/unlink-platfolio-review.png) · [Mobile](work/account/unlink-platfolio-review-mobile.png) | Confirm the exact identity and the verified Teamseed sign-in. |
| Unlink complete | [Desktop](work/account/platfolio-unlinked.png) · [Mobile](work/account/platfolio-unlinked-mobile.png) | See how you can sign in and where to check memberships. |
| Recovery entry | [Desktop](sign-in/recovery/linked-accounts.png) · [Mobile](sign-in/recovery/linked-accounts-mobile.png) | Use the existing contact path to get help verifying linked accounts. |
| Duplicate-account review · Proposed | [Desktop](work/admin/identity/identity-recovery-review.png) · [Mobile](work/admin/identity/identity-recovery-review-mobile.png) | Compare the two identities and evidence to check before resolving access. |
| Broker verification failed | [Desktop](work/admin/identity/broker-test-failed.png) · [Mobile](work/admin/identity/broker-test-failed-mobile.png) | Review the configuration and repeat a real test sign-in. |
| Broker disabled | [Desktop](work/admin/identity/broker-disabled.png) · [Mobile](work/admin/identity/broker-disabled-mobile.png) | See who can use the independent Teamseed sign-in and who needs recovery. |
| Sign-in fallback | [Desktop](sign-in/platfolio-unavailable.png) · [Mobile](sign-in/platfolio-unavailable-mobile.png) | Use an existing Teamseed account or get help with Platfolio access. |

### Organization representation

Avery and Robin each sign in independently. Changing Northline's Supplier representative after the ballot opens preserves the v4 snapshot and the private receipt. A governance operator reviews any required ballot correction under the existing voting policy.

| View | Mockups | What to review |
| --- | --- | --- |
| Review ballot impact | [Desktop](work/admin/memberships/mem_northline_supplier/review-representation-impact.png) · [Mobile](work/admin/memberships/mem_northline_supplier/review-representation-impact-mobile.png) | Open the frozen v4 electorate before changing Northline’s Supplier representative. |
| Change recorded | [Desktop](work/admin/memberships/mem_northline_supplier/representation-updated.png) · [Mobile](work/admin/memberships/mem_northline_supplier/representation-updated-mobile.png) | See Robin’s current Supplier authorization, Avery’s revoked grant, and the separate Customer record. |
| Former representative | [Desktop](work/account/membership/representation-changed.png) · [Mobile](work/account/membership/representation-changed-mobile.png) | See Avery’s changed Supplier capacity and reopen the private receipt. |
| New representative reads open ballot | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/new-representative-ballot.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/new-representative-ballot-mobile.png) | See why Robin can read v4 and why its opening snapshot determines who can vote. |

### Investor invitation and admission

After a conversation, an authorized operator may invite the investor into a verified account. Invitation acceptance and admission can happen separately. The active example follows the earlier [record admission](work/admin/memberships/mem_maya_investor/index.png) and [admission confirmation](work/admin/memberships/mem_maya_investor/admission-recorded.png) mockups. Other examples show a declined or revoked membership and an invitation that expires or is revoked.

| View | Mockups | What to review |
| --- | --- | --- |
| Administration entry | [Desktop](work/admin/memberships/investor-invitations-entry.png) · [Mobile](work/admin/memberships/investor-invitations-entry-mobile.png) | Create or manage investor invitations from Memberships. |
| Create investor invitation | [Desktop](work/admin/memberships/new-investor-invitation.png) · [Mobile](work/admin/memberships/new-investor-invitation-mobile.png) | Specify the recipient and confirm that an admission decision is required. |
| Invitation created | [Desktop](work/admin/memberships/investor-invitation-created.png) · [Mobile](work/admin/memberships/investor-invitation-created-mobile.png) | Copy the verified-recipient link and see its expiry. |
| Manage invitations | [Desktop](work/admin/memberships/managed-investor-invitations.png) · [Mobile](work/admin/memberships/managed-investor-invitations-mobile.png) | Check outstanding and accepted invitations before acting. |
| Review invitation revocation | [Desktop](work/admin/memberships/revoke-investor-invitation.png) · [Mobile](work/admin/memberships/revoke-investor-invitation-mobile.png) | Confirm the exact pending invitation before revoking it. |
| Invitation revoked | [Desktop](work/admin/memberships/investor-invitation-revoked.png) · [Mobile](work/admin/memberships/investor-invitation-revoked-mobile.png) | See the final invitation state and create a fresh invitation if needed. |
| Find your invitations | [Desktop](work/account/invitations/index.png) · [Mobile](work/account/invitations/mobile.png) · [Empty desktop](work/account/invitations/empty.png) · [Empty mobile](work/account/invitations/empty-mobile.png) | Open a recipient’s exact invitation from Account Membership. |
| Accept as verified recipient | [Desktop](work/account/invitations/inv_maya_investor/verified-investor-invitation.png) · [Mobile](work/account/invitations/inv_maya_investor/verified-investor-invitation-mobile.png) | Confirm the class and expiry before accepting. |
| Expired recipient link | [Desktop](work/account/invitations/inv_maya_investor/expired-investor-invitation.png) · [Mobile](work/account/invitations/inv_maya_investor/expired-investor-invitation-mobile.png) | Ask the inviter for a fresh link. |
| Signed in · Awaiting admission | [Desktop](work/account/membership/investor-admission-pending.png) · [Mobile](work/account/membership/investor-admission-pending-mobile.png) | See pending status without a chamber shortcut. |
| Active investor membership | [Desktop](work/account/membership/investor-admission-active.png) · [Mobile](work/account/membership/investor-admission-active-mobile.png) | See when membership started and open the Investor chamber. |
| Record declined admission | [Desktop](work/admin/memberships/mem_maya_investor/investor-decline-review.png) · [Mobile](work/admin/memberships/mem_maya_investor/investor-decline-review-mobile.png) | Apply the authorized outcome to the exact pending membership. |
| Decline recorded | [Desktop](work/admin/memberships/mem_maya_investor/investor-decline-recorded.png) · [Mobile](work/admin/memberships/mem_maya_investor/investor-decline-recorded-mobile.png) | Confirm the status and find the decision. |
| Record membership revocation | [Desktop](work/admin/memberships/mem_maya_investor/investor-revocation-review.png) · [Mobile](work/admin/memberships/mem_maya_investor/investor-revocation-review-mobile.png) | Review the decision and the active membership before changing access. |
| Revoked investor membership | [Desktop](work/account/membership/investor-admission-revoked.png) · [Mobile](work/account/membership/investor-admission-revoked-mobile.png) | Check the recorded result from an account that can still sign in. |

## Round 17 · Agent handoff

**Proposed for review.** Avery authorizes the Supplier docs assistant to read Supplier onboarding and prepare a private proposal on that record. The agent saves candidate v4 from v3 and returns its exact review link. Avery checks the draft and sends it to Jordan, who can open deliberation. The draft example occurs before the v4 ballot. The observation and export examples use separate grants and later dates.

### Authorize an agent

The sponsor authorizes the agent in Teamseed and copies a brief to a connected MCP client. The client views illustrate the Teamseed tool result in a generic external client. [Agent grant and MCP contracts](../mcp.yaml)

| View | Mockups | What to review |
| --- | --- | --- |
| Grant for one strategy | [Desktop](work/account/agents/draft-grant.png) · [Mobile](work/account/agents/draft-grant-mobile.png) | Review the named agent, sponsor, record, allowed operations, and expiry before creating the grant. |
| Grant created | [Desktop](work/account/agents/handoff-grant-active.png) · [Mobile](work/account/agents/handoff-grant-active-mobile.png) | Copy a short brief into the connected MCP client and inspect the active grant. |
| Revoke access | [Desktop](work/account/agents/handoff-revoke.png) · [Mobile](work/account/agents/handoff-revoke-mobile.png) | Confirm the exact grant and give the reason for ending access. |
| Grant history | [Desktop](work/account/agents/handoff-grant-history.png) · [Mobile](work/account/agents/handoff-grant-history-mobile.png) | Distinguish revoked from expired access and open the saved proposal if you can read it. |

### Hand the draft to a person

Avery opens v4 from the agent’s link or Home. The reviewer notice follows Avery’s explicit submission. The agent’s private save and the human’s submission produce separate events. [Interface walkthrough](../teamseed/interface-contract.md#supplier-onboarding-example)

| View | Mockups | What to review |
| --- | --- | --- |
| MCP client · Draft result | [Desktop](mcp/draft-handoff.png) · [Mobile](mcp/draft-handoff-mobile.png) | Open or copy the exact review link. Inspect the returned candidate, base, and proposal state. |
| Sponsor Home | [Desktop](work/agent-draft-ready.png) · [Mobile](work/agent-draft-ready-mobile.png) | Open the exact private proposal directly from Home. |
| Sponsor checks the draft | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-review.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-review-mobile.png) | Read the agent and sponsor attribution, compare all edited sections, verify the linked target, and submit v4 or edit a new candidate. |
| Reviewer notice | [Desktop](work/account/notices/agent-proposal-review-notice.png) · [Mobile](work/account/notices/agent-proposal-review-notice-mobile.png) | Follow the notice to the exact candidate Avery submitted. |
| Reviewer sees v4 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-submitted.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-draft-submitted-mobile.png) | Review the same candidate, request changes, or open deliberation as a human reviewer. |
| Audit trail | [Desktop](work/admin/audit/agent-handoff-events.png) · [Mobile](work/admin/audit/agent-handoff-events-mobile.png) | Trace the agent’s draft write and Avery’s submission as two attributed events. |

### Recover or verify a result

Expired or revoked grants end the agent’s access under the grant. A human can review the saved result with their own record access. The export result uses the previously proposed knowledge export contract. [Workspace export contract](../mcp.yaml#L61)

| View | Mockups | What to review |
| --- | --- | --- |
| Link to an earlier candidate | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-earlier-candidate.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-earlier-candidate-mobile.png) | See which version the link named and choose the current one explicitly. |
| Unavailable review link | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-unavailable.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/agent-link-unavailable-mobile.png) | Return to work you can access without exposing the underlying proposal. |
| MCP client · Interrupted result | [Desktop](mcp/draft-status-unknown.png) · [Mobile](mcp/draft-status-unknown-mobile.png) | Check for the saved work before retrying the same intent with the original idempotency key. |
| MCP client · Scope denied | [Desktop](mcp/draft-access-denied.png) · [Mobile](mcp/draft-access-denied-mobile.png) | Return to grant controls when the current grant lacks authority for the attempted operation. |
| Observation from an agent | [Desktop](work/progress/measures/measure_supplier_review_duration/agent-observation.png) · [Mobile](work/progress/measures/measure_supplier_review_duration/agent-observation-mobile.png) | Verify reported value, observation date, recording date, exact strategy version, and historical target. |
| Agent knowledge snapshot · Proposed | [Desktop](work/knowledge/agent-export-snapshot.png) · [Mobile](work/knowledge/agent-export-snapshot-mobile.png) | Verify the original snapshot and its exact edition before downloading the same Markdown artifact. |

## Round 16 · Proposal revision and moderation

**Proposed for review.** These alternate Supplier onboarding examples explore changes after review and during deliberation. Version 5 clarifies who updates an applicant when the assigned reviewer is away and where the applicant can find their contact. The examples with a scheduled v4 ballot or v4 already in force show separate points where an earlier version can limit the author's next step.

### Proposal revision

Avery can follow a review note back to the exact candidate it describes. Jordan can compare a replacement against either the previous candidate or the edition in force. If a candidate changes during deliberation, the same proposal points members to the new candidate and preserves the earlier discussion as read-only. An already scheduled ballot stays pinned to the candidate it recorded.

| View | Mockups | What to review |
| --- | --- | --- |
| Author receives changes | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/changes-requested.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/changes-requested-mobile.png) | Open Jordan’s note on v4. Start a new candidate from the returned text. |
| Edit and resubmit | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/edit-candidate.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/edit-candidate-mobile.png) | See the note beside the wording. Save privately or send v5 for review. |
| Review since v4 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted-mobile.png) | Start with the two sections that changed after the note. The review action names v5. |
| Review against v3 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted-against-current.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/resubmitted-against-current-mobile.png) | Check all differences from the edition in force before opening deliberation. |
| Draft a replacement | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/edit-during-deliberation.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/edit-during-deliberation-mobile.png) | Save v5 privately while members continue to discuss v4. |
| Confirm the replacement | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/replace-candidate.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/replace-candidate-mobile.png) | Compare v4 and v5, explain the changes to members, and confirm the switch. |
| Deliberation on v5 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5-mobile.png) | Read the full proposed change from the edition in force and find the earlier discussion. |
| Deliberation changes since v4 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5-delta.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/candidate-v5-delta-mobile.png) | See just what changed since members last read the proposal. |
| New discussion on v5 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/arguments-v5.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/arguments-v5-mobile.png) | Start a case for or against the current candidate. |
| Earlier discussion on v4 | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/earlier-arguments-v4.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/earlier-arguments-v4-mobile.png) | Browse the two sides as a record of the earlier debate. |
| Earlier argument reader | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/earlier-argument-reader-v4.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/earlier-argument-reader-v4-mobile.png) | Open the full argument with its v4 evidence and discussion. Return to the active candidate. |
| Edition in force changed | [Desktop](work/knowledge/doc_supplier_onboarding/revise/stale-base.png) · [Mobile](work/knowledge/doc_supplier_onboarding/revise/stale-base-mobile.png) | Compare the current wording with the saved work. Start a fresh draft from v4 before carrying changes forward. |
| Candidate already pinned | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/ballot-pinned.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/ballot-pinned-mobile.png) | See the scheduled ballot’s candidate and keep the unsent revision available. |
| Exact v5 edition | [Desktop](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/candidate-reader.png) · [Mobile](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_5/candidate-reader-mobile.png) | Read the full candidate in normal order from an exact edition link. |

### Argument moderation

An authorized moderator opens the exact argument and records a reason to restrict or restore its visibility. The member view recalculates ranking from visible arguments. The sample removes the highest-ranked argument against v4, so the next visible argument becomes the leader on that side. The two Audit entries illustrate the separate actions. [Locked moderation operation](../openapi.yaml)

| View | Mockups | What to review |
| --- | --- | --- |
| Argument reader for moderators | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/moderation-entry.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/moderation-entry-mobile.png) | Open **Manage visibility** from the same argument popup members use. |
| Restrict visibility | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/restrict-argument.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/restrict-argument-mobile.png) | Review the scope and enter a reason before restricting an argument. |
| Restricted argument | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/argument-restricted.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/argument-restricted-mobile.png) | Confirm the state, read the reason, open Audit, or start restoration. |
| Restore visibility | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/restore-argument.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/restore-argument-mobile.png) | Enter a reason before returning the argument to both the member list and its ranking. |
| Restoration recorded | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/argument-restored.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/argument-restored-mobile.png) | See the restored argument and follow the restoration event. |
| Member view after restriction | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/member-arguments-after-restriction.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/member-arguments-after-restriction-mobile.png) | An old link opens an unavailable state. Both sides remain visible with the highest available argument on each side. |
| Audit trail | [Desktop](work/admin/audit/argument-visibility-event.png) · [Mobile](work/admin/audit/argument-visibility-event-mobile.png) | Review separate restriction and restoration events with the exact candidate, actor, time, and reason. |

### Proposed comment moderation

The comment actions extend the earlier proposed comment workflow and require contract review. The example restricts one thread within an otherwise visible argument.

| View | Mockups | What to review |
| --- | --- | --- |
| Find a specific comment | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/comment-moderation-entry.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/comment-moderation-entry-mobile.png) | Open the thread inside the full argument viewer and select the affected comment. |
| Confirm a thread restriction | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/restrict-comment-thread.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/restrict-comment-thread-mobile.png) | Review the exact comment and the effect on its replies before recording the reason. |
| Member view of argument afterward | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/comment-thread-restricted.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/comment-thread-restricted-mobile.png) | Read and upvote the argument and see where the comment thread was hidden. |

## Round 15 · Voting policy and ballot lifecycle

**Proposed for review.** Fractal Synapse has one voting policy for the whole cooperative. The Supplier onboarding v4 ballot uses the same policy v1 as every ballot prepared while v1 is in force. Its threshold is 60%. Cancellation, rejection, and failure to meet quorum are alternate outcomes for review.

### Voting policy

Start in [Voting policy](work/admin/policies/index.png). **Draft an amendment** opens a draft of the next edition of the same cooperative-wide policy. The sample test evaluates the draft rule against made-up votes. **Send for review** starts the deliberation and member approval workflow. The amendment uses the policy already in force for its own vote and applies to new ballots once it takes effect.

| View | Mockups | What to review |
| --- | --- | --- |
| Approved policy v1 | [Desktop](work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/index.png) · [Mobile](work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/mobile.png) | Follow a ballot’s policy reference to the exact approved rule. |
| Weighted-share amendment | [Desktop](work/knowledge/doc_cooperative_voting_policy/revise/index.png) · [Mobile](work/knowledge/doc_cooperative_voting_policy/revise/mobile.png) | Illustrates a cooperative-wide threshold change from 60% to 65%. |
| Alternate amendment example | [Desktop](work/knowledge/doc_cooperative_voting_policy/revise/chamber-consent.png) · [Mobile](work/knowledge/doc_cooperative_voting_policy/revise/chamber-consent-mobile.png) | Illustrates replacing the weighted-share rule with chamber consent across the cooperative. |
| Test the amendment | [Desktop](work/knowledge/doc_cooperative_voting_policy/revise/sample-test.png) · [Mobile](work/knowledge/doc_cooperative_voting_policy/revise/sample-test-mobile.png) | Replay sample votes against the proposed threshold before sending the draft for review. |

### Ballot management

Ballot setup shows the cooperative policy in force as read-only. Scheduling or immediate opening pins that exact version and the candidate. Opening freezes the eligible slots and their weights. Jordan Rivera reviews the result after voting closes.

| View | Mockups | What to review |
| --- | --- | --- |
| Review in deliberation | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/deliberation.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/deliberation-mobile.png) | Start ballot preparation directly from the exact candidate under discussion. |
| Schedule a ballot | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/prepare-ballot.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/prepare-ballot-mobile.png) | Review the candidate, policy, voting window, effective date, and projected electorate before scheduling. |
| Open immediately | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/open-now.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/open-now-mobile.png) | Confirm the same rule and dates and freeze eligibility and vote weights on opening. |
| Manage a scheduled ballot | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/scheduled-operator.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/scheduled-operator-mobile.png) | Read the pinned candidate and see the projected electorate before opening. |
| Manage an open ballot | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/open-operator.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/open-operator-mobile.png) | Inspect the electorate frozen at opening and see the scheduled close. |
| Review cancellation | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/cancel-review.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/cancel-review-mobile.png) | Record a reason and review how cancellation returns v4 to deliberation and preserves receipts. |
| Review finalization | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/finalize.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/finalize-mobile.png) | After close, verify the frozen tally, pinned rule, and proposed effective date before recording the decision. |

### Member experience and decisions

Avery Chen has an eligible Supplier slot on behalf of Northline Systems. Morgan Lee can read the ballot. Each final ballot links to its outcome. The adopted path continues from the [recorded decision](work/governance/decisions/dec_supplier_onboarding_v4/index.png) through the [publication workflow](#round-8--decision-and-publication).

| View | Mockups | What to review |
| --- | --- | --- |
| Scheduled | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/scheduled.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/scheduled-mobile.png) | Read the opening time and the pinned policy. |
| Open and eligible | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/open-member.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/open-member-mobile.png) | Verify your voting capacity, vote weight, and the chamber’s share before casting. |
| Open and ineligible | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/ineligible.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/ineligible-mobile.png) | Read the exact proposal and policy, and follow the link to your memberships. |
| Private vote receipt | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/binding-vote.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/binding-vote-mobile.png) | Verify the exact candidate, time, and voting capacity. |
| Closed | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/closed.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/closed-mobile.png) | See that the decision is pending and reopen your receipt. |
| Cancelled | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/cancelled.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/cancelled-mobile.png) | Return to deliberation or reopen your receipt. |
| Finalized · adopted | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/finalized.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/finalized-mobile.png) | Open the recorded adoption and see when v4 takes effect. |
| Finalized · rejected | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/finalized-rejected.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/finalized-rejected-mobile.png) | Open the decision explaining why approval fell short. |
| Finalized · no quorum | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/finalized-no-quorum.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/finalized-no-quorum-mobile.png) | Open the decision identifying the chamber that fell short of quorum. |
| Decision · rejected | [Desktop](work/governance/decisions/dec_supplier_onboarding_v4/rejected.png) · [Mobile](work/governance/decisions/dec_supplier_onboarding_v4/rejected-mobile.png) | See that 50.0% weighted approval fell short of 60% and that v3 stays in force. |
| Decision · no quorum | [Desktop](work/governance/decisions/dec_supplier_onboarding_v4/no-quorum.png) · [Mobile](work/governance/decisions/dec_supplier_onboarding_v4/no-quorum-mobile.png) | See that 10 of 25 eligible Supplier slots participated and that v3 stays in force. |

## Round 14 · Progress and reporting

Four Progress pages are in scope. The sample reporting window ends December 28, 2026, after Supplier onboarding v4 takes effect on December 18. Operations reporting and the Governance reporting agent are illustrative backend sources. The screens read what those systems report.

| Page | Mockups | What to review |
| --- | --- | --- |
| Progress overview | [Desktop](../project-integration-mockups/work/progress/overview-with-projects.png) · [Mobile](../project-integration-mockups/work/progress/overview-with-projects-mobile.png) | Follow recent strategy and goal updates. See measures with results above target or with a target still pending. |
| Measures | [Desktop](../project-integration-mockups/work/progress/measures/with-projects.png) · [Mobile](../project-integration-mockups/work/progress/measures/with-projects-mobile.png) · [Strategy filter desktop](../project-integration-mockups/work/progress/measures/supplier-onboarding-with-projects.png) · [Strategy filter mobile](../project-integration-mockups/work/progress/measures/supplier-onboarding-with-projects-mobile.png) | Browse the latest reported values and current targets, or narrow the list to Supplier onboarding. |
| Measure detail | [Desktop](work/progress/measures/measure_supplier_review_duration/index.png) · [Mobile](work/progress/measures/measure_supplier_review_duration/mobile.png) · [Late report desktop](work/progress/measures/measure_supplier_review_duration/late-observation.png) · [Late report mobile](work/progress/measures/measure_supplier_review_duration/late-observation-mobile.png) · [Awaiting target desktop](work/progress/measures/measure_supplier_feedback_response/index.png) · [Awaiting target mobile](work/progress/measures/measure_supplier_feedback_response/mobile.png) | Compare results with the approved target. The December 11 observation reported on December 21 keeps the 15-day target from v3. A newly registered measure can show that its target is pending. |
| Strategy progress | [Desktop](../project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/with-projects.png) · [Mobile](../project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/with-projects-mobile.png) | Read the commitments in force, open the strategy’s measures, and trace reported updates to v4 and their evidence. |

The existing goal reader shows its success criterion and links to its reports. Open **Updates** to read backend-posted evidence tied to the goal edition. [Goal desktop](work/knowledge/doc_improve_supplier_participation/index.png) · [Goal mobile](work/knowledge/doc_improve_supplier_participation/mobile.png) · [Goal updates desktop](work/knowledge/doc_improve_supplier_participation/updates.png) · [Goal updates mobile](work/knowledge/doc_improve_supplier_participation/updates-mobile.png)

[Approved API and MCP reporting contract](../p8-progress-reporting-contract-review.md)

## Round 13 · Governance export

**Proposed for review.** Teamseed governs the strategy and shares the approved direction as knowledge. Project issue trackers own work assignments. The sample export runs after Supplier onboarding v4 takes effect.

| View | Mockups | What to review |
| --- | --- | --- |
| Workspace header | [Desktop](work/index.png) · [Mobile](work/mobile.png) | **Export** is a primary button across the signed-in workspace for readers with export access. It opens with all approved documents selected. Home shows governance and drafts. |
| All approved knowledge | [Desktop](work/knowledge/export.png) · [Mobile](work/knowledge/export-mobile.png) | Preview all 63 approved editions in the sample scope. See the snapshot time and exact sources, then download one complete Markdown file. |
| A single strategy | [Strategy reader](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/index.png) · [Desktop export](work/knowledge/export-supplier-onboarding.png) · [Mobile export](work/knowledge/export-supplier-onboarding-mobile.png) | **Export this strategy** opens the same preview scoped to the approved v4. The file carries the effective date, versioned target, and exact citation. |
| Public explanation | [Homepage](index.png) · [Cooperative](cooperative/index.png) · [What we do](what-we-do/index.png) | Explain how approved strategies become shared knowledge and how results inform future decisions. |

The proposed API and MCP command use the same cutoff, scope rules, and artifact as the header. [Workspace export contract](../mcp.yaml#L61)

## Round 12 · Workspace

**Proposed for review.** Avery Chen’s Home uses the supplier onboarding ballot and the checklist draft. The Search example shows v3 in force while v4 is up for voting. The earlier-editions example shows v3 and v2 after v4 takes effect.

| Route | Default mockups | What to review |
| --- | --- | --- |
| `/work` | [Desktop](work/index.png) · [Mobile](work/mobile.png) | Open an eligible ballot, a draft, or a team in one step. Use the header to export approved knowledge. |
| `/work/teams/{teamId}` | [Operations desktop](work/teams/team_operations/index.png) · [Operations mobile](work/teams/team_operations/mobile.png) | Browse Operations documents or open Search or Knowledge with Operations selected. |
| `/work/search` | [Search desktop](work/search/index.png) · [Search mobile](work/search/mobile.png) · [Results desktop](work/search/supplier-onboarding.png) · [Results mobile](work/search/supplier-onboarding-mobile.png) | Find authorized documents, proposals, decisions, and progress records. The document result opens the exact edition in force. The proposal opens the candidate under consideration. |
| `/work/knowledge` | [Desktop](work/knowledge/index.png) · [Mobile](work/knowledge/mobile.png) | Browse the governance shelves and supporting team documents. See the edition in force and follow a strategy’s goal or a goal’s objective from its card. Use **New document** to start a draft. |

| Review state | Mockups | What to review |
| --- | --- | --- |
| Home after voting | [Desktop](work/vote-received.png) · [Mobile](work/vote-received-mobile.png) | Open your private receipt from the ballot’s former place in your work. |
| Home while membership is pending | [Desktop](work/membership-pending.png) · [Mobile](work/membership-pending-mobile.png) | The first Platfolio activity sync points you to your Membership status. |
| Search from Operations | [Desktop](work/search/operations.png) · [Mobile](work/search/operations-mobile.png) | The team selection travels with the search. **Clear filters** keeps the search terms. |
| Search earlier editions | [Desktop](work/search/earlier-editions.png) · [Mobile](work/search/earlier-editions-mobile.png) | Choose **Earlier editions** to find and open an exact historical version. |
| Search with no matches | [Desktop](work/search/no-results.png) · [Mobile](work/search/no-results-mobile.png) | Keep the query and broaden the record type in one step. |
| Knowledge scoped to Operations | [Desktop](work/knowledge/operations.png) · [Mobile](work/knowledge/operations-mobile.png) | See the strategy and guides in this team. Carry Operations forward to the new document form. |
| Knowledge drafts | [Desktop](work/knowledge/drafts.png) · [Mobile](work/knowledge/drafts-mobile.png) | Switch to **Drafts** to find the checklist and open its saved v1. |
| Knowledge with 63 documents | [Desktop](work/knowledge/large-library.png) · [Mobile](work/knowledge/large-library-mobile.png) | Browse a short preview of each shelf and open its complete list. The bylaws stay together as one book. |
| Strategies at scale | [Page 1 desktop](work/knowledge/strategies.png) · [Page 1 mobile](work/knowledge/strategies-mobile.png) · [Page 2 desktop](work/knowledge/strategies-page-2.png) · [Page 2 mobile](work/knowledge/strategies-page-2-mobile.png) | Review a shelf of 36 strategies, nine per page. **Previous** and **Next** keep you in the Strategies shelf. Goal links stay inside the cards. |
| Strategies for one goal | [Desktop](work/knowledge/strategies-by-goal.png) · [Mobile](work/knowledge/strategies-by-goal-mobile.png) | Filter to the three strategies linked to **Improve supplier participation**. |

## Round 11 · Administration

**Proposed for review.** Jordan Rivera is the authorized operator in these examples. Membership dates, Maya Ortiz’s admission, the grant changes, the broker configuration, and the audit events are illustrative. The voting policy test uses the supplier onboarding example.

| Route | Default mockups | What to review |
| --- | --- | --- |
| `/work/admin` | [Desktop](work/admin/index.png) · [Mobile](work/admin/mobile.png) | Open a pending task or choose an authorized area. Publications opens the existing publication list. |
| `/work/admin/memberships` | [Desktop](work/admin/memberships/index.png) · [Mobile](work/admin/memberships/mobile.png) | See who holds each membership, its source, and **Member since** or **Pending since**. Filter by class or status and open the exact record. |
| `/work/admin/memberships/{membershipId}` | [Supplier desktop](work/admin/memberships/mem_northline_supplier/index.png) · [Supplier mobile](work/admin/memberships/mem_northline_supplier/mobile.png) · [Customer desktop](work/admin/memberships/mem_northline_customer/index.png) · [Customer mobile](work/admin/memberships/mem_northline_customer/mobile.png) · [Employee desktop](work/admin/memberships/mem_avery_employee/index.png) · [Employee mobile](work/admin/memberships/mem_avery_employee/mobile.png) · [Individual investor desktop](work/admin/memberships/mem_maya_investor/index.png) · [Individual investor mobile](work/admin/memberships/mem_maya_investor/mobile.png) · [Organization investor desktop](work/admin/memberships/mem_juniper_investor/index.png) · [Organization investor mobile](work/admin/memberships/mem_juniper_investor/mobile.png) | Review the effective start date and membership source. On an organization record, **People and representation** shows each person’s verified affiliation and any authorization for this membership. |
| `/work/admin/authority` | [Desktop](work/admin/authority/index.png) · [Mobile](work/admin/authority/mobile.png) | See each person’s scoped Teamseed work permissions. Follow the Memberships link to review organization representatives. |
| `/work/admin/identity` | [Desktop](work/admin/identity/index.png) · [Mobile](work/admin/identity/mobile.png) | See which sign-in providers are available and when Platfolio was verified. |
| `/work/admin/policies` | [Desktop](work/admin/policies/index.png) · [Mobile](work/admin/policies/mobile.png) | Inspect the cooperative voting policy in force, draft an amendment, or test the rule with sample votes. |
| `/work/admin/audit` | [Desktop](work/admin/audit/index.png) · [Mobile](work/admin/audit/mobile.png) | Browse dated events, expand an event, and open its authorized source record. |

| Review state | Mockups | What to review |
| --- | --- | --- |
| Authorize or revoke a representative | [Authorize on desktop](work/admin/memberships/mem_northline_supplier/add-representative.png) · [Authorize on mobile](work/admin/memberships/mem_northline_supplier/add-representative-mobile.png) · [Revoke on desktop](work/admin/memberships/mem_northline_supplier/revoke-representative.png) · [Revoke on mobile](work/admin/memberships/mem_northline_supplier/revoke-representative-mobile.png) | Name the person, organization, chamber, and reason. Follow the open ballot to inspect its eligibility snapshot. |
| Record investor admission | [Desktop confirmation](work/admin/memberships/mem_maya_investor/admission-recorded.png) · [Mobile confirmation](work/admin/memberships/mem_maya_investor/admission-recorded-mobile.png) | Confirm the membership became active after recording the authorized decision. |
| Grant or revoke authority | [Grant on desktop](work/admin/authority/add-grant.png) · [Grant on mobile](work/admin/authority/add-grant-mobile.png) · [Revoke on desktop](work/admin/authority/revoke-grant.png) · [Revoke on mobile](work/admin/authority/revoke-grant-mobile.png) | Review the participant, scope, permissions, and reason before committing a change. |
| Configure, test, or disable Platfolio sign-in | [Configure on desktop](work/admin/identity/edit-connection.png) · [Configure on mobile](work/admin/identity/edit-connection-mobile.png) · [Test on desktop](work/admin/identity/test-sign-in.png) · [Test on mobile](work/admin/identity/test-sign-in-mobile.png) · [Disable review on desktop](work/admin/identity/disable-connection.png) · [Disable review on mobile](work/admin/identity/disable-connection-mobile.png) | Use deployment-provisioned credentials. Require a successful test sign-in before offering the connection. Show who uses it before disabling it. |
| Evaluate the sample voting policy | [Desktop](work/admin/policies/sample-outcome.png) · [Mobile](work/admin/policies/sample-outcome-mobile.png) | Read the sandbox result of 72.5% weighted approval and the turnout in each chamber. |
| Inspect an audit event | [Desktop](work/admin/audit/event-details.png) · [Mobile](work/admin/audit/event-details-mobile.png) | Open the ballot-finalization event and follow its link to the supplier onboarding v4 decision. |

## Round 10 · Governance overview and lists

**Proposed for review.** The overview and list states show different points in the supplier onboarding example. Jordan can find v4 for review, Avery can find the open ballot and return to the private receipt, and readers can find the later decision. The lists use eight sample records per page. Active proposals and ballots appear before the archive. Older records are ordered newest first.

| Route | Mockups | What to review |
| --- | --- | --- |
| `/work/governance` | [Desktop](work/governance/index.png) · [Mobile](work/governance/mobile.png) · [After voting](work/governance/vote-received.png) · [After voting on mobile](work/governance/vote-received-mobile.png) | Go straight to the ballot if you can vote, or open your receipt after voting. Find proposals open for discussion, recent decisions, and links to your own chambers. |
| `/work/governance/proposals` | [Page 1 desktop](work/governance/proposals/index.png) · [Page 1 mobile](work/governance/proposals/mobile.png) · [Page 2 desktop](work/governance/proposals/page-2.png) · [Page 2 mobile](work/governance/proposals/page-2-mobile.png) · [Filtered to v4 in review](work/governance/proposals/in-review.png) · [Filter on mobile](work/governance/proposals/in-review-mobile.png) | Filter by stage or document. Follow the row’s link to the exact candidate review or ballot when available. |
| `/work/governance/ballots` | [Page 1 desktop](work/governance/ballots/index.png) · [Page 1 mobile](work/governance/ballots/mobile.png) · [Page 2 desktop](work/governance/ballots/page-2.png) · [Page 2 mobile](work/governance/ballots/page-2-mobile.png) · [After voting](work/governance/ballots/vote-received.png) · [After voting on mobile](work/governance/ballots/vote-received-mobile.png) · [Empty filter](work/governance/ballots/no-results.png) · [Empty filter on mobile](work/governance/ballots/no-results-mobile.png) | See open, scheduled, and past ballots, with your eligibility or receipt when confirmed. A finalized ballot can link to its recorded decision. |
| `/work/governance/decisions` | [Page 1 desktop](work/governance/decisions/index.png) · [Page 1 mobile](work/governance/decisions/mobile.png) · [Page 2 desktop](work/governance/decisions/page-2.png) · [Page 2 mobile](work/governance/decisions/page-2-mobile.png) · [Supplier onboarding filter](work/governance/decisions/supplier-onboarding.png) · [Filter on mobile](work/governance/decisions/supplier-onboarding-mobile.png) | Browse outcomes by decision date or filter by document. See the adopted edition’s effective date separately from the decision date. |

## Round 9 · Authoring and proposal review

**Proposed for review.** Avery Chen starts the Supplier onboarding strategy revision from v3 in force. Jordan Rivera reviews the exact saved v4 candidate. The separate Supplier application checklist shows how a related document starts at v1.

| Step | Mockups | What to review |
| --- | --- | --- |
| New document | [Desktop](work/knowledge/new/index.png) · [Mobile](work/knowledge/new/mobile.png) · [Filled checklist](work/knowledge/new/supplier-application-checklist.png) · [Filled on mobile](work/knowledge/new/supplier-application-checklist-mobile.png) | Enter the title, document type, summary, and first section. Add an optional linked record and a rationale before sending the first edition for review. **Save draft** keeps the work available to resume. |
| Propose revision | [Desktop](work/knowledge/doc_supplier_onboarding/revise/index.png) · [Mobile](work/knowledge/doc_supplier_onboarding/revise/mobile.png) · [Change linked target](work/knowledge/doc_supplier_onboarding/revise/edit-target.png) · [Change target on mobile](work/knowledge/doc_supplier_onboarding/revise/edit-target-mobile.png) · [Full comparison](work/knowledge/doc_supplier_onboarding/revise/comparison.png) · [Comparison on mobile](work/knowledge/doc_supplier_onboarding/revise/comparison-mobile.png) | Switch sections inside the same document. Select the linked value in **Onboarding commitment** to edit the proposed target for this draft. The comparison highlights the change from 15 to 10 business days in that section. |
| Author handoff | [Desktop](work/knowledge/doc_supplier_onboarding/revise/in-review.png) · [Mobile](work/knowledge/doc_supplier_onboarding/revise/in-review-mobile.png) | Confirm which candidate was submitted and share its review link with someone who can access it. |
| Review proposal | [Changes on desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/index.png) · [Changes on mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/mobile.png) · [Full document](work/governance/proposals/pr_supplier_onboarding_v4/review/full-document.png) · [Full document on mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/full-document-mobile.png) | Check the author’s rationale, exact text, and target. **Open deliberation** takes the reviewer to the proposal overview for this same v4. |
| Request changes | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/review/request-changes.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/review/request-changes-mobile.png) | Return a note tied to v4 when the reviewer needs a change. Resubmission uses the newly saved candidate and preserves the earlier note. |
| Member deliberation | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/overview-deliberation.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/overview-deliberation-mobile.png) | Continue into the existing proposal overview. Eligible members can read v4 and post arguments for or against. |

## Round 8 · Decision and publication

**Proposed for review.** This example uses the candidate, voting rule, and effective date from rounds 6 and 7. The result illustrates a binding vote using sample tallies. Approval reaches 72.5% against a 60% threshold, and all four chambers meet quorum. The decision is recorded December 15. Version 4 takes effect and the authorized publisher releases it on December 18, 2026.

| Step | Mockups | What to review |
| --- | --- | --- |
| Decision detail | [Desktop](work/governance/decisions/dec_supplier_onboarding_v4/index.png) · [Mobile](work/governance/decisions/dec_supplier_onboarding_v4/mobile.png) | Check the adopted edition, effective date, policy version, and authorized aggregate tally. Follow the evidence to the proposal and ballot. The publisher can open the preview directly from the decision. |
| Publication preview | [Waiting on desktop](work/admin/publications/previews/preview_supplier_onboarding_v4/waiting.png) · [Waiting on mobile](work/admin/publications/previews/preview_supplier_onboarding_v4/waiting-mobile.png) · [Ready on desktop](work/admin/publications/previews/preview_supplier_onboarding_v4/index.png) · [Ready on mobile](work/admin/publications/previews/preview_supplier_onboarding_v4/mobile.png) | Review the exact v4 text, public links, audience, and edition address. Publication becomes available once v4 is in force. |
| Publication confirmation | [Desktop](work/admin/publications/previews/preview_supplier_onboarding_v4/published.png) · [Mobile](work/admin/publications/previews/preview_supplier_onboarding_v4/published-mobile.png) | Choose **Open public edition** or **Copy public link** from the confirmation. **Publications** returns to the list. |
| Publications | [Desktop](work/admin/publications/index.png) · [Mobile](work/admin/publications/mobile.png) | See the current public edition and the earlier public v3. Each title opens its exact edition. |
| Signed-out reader | [Desktop](record/supplier-onboarding/versions/ver_supplier_onboarding_4/index.png) · [Mobile](record/supplier-onboarding/versions/ver_supplier_onboarding_4/mobile.png) | Read the same v4 text and public links. **Copy citation** includes the edition-specific address, so the citation still points to v4 when a newer edition appears. |

## Round 4 · Signed-in account

**Proposed for review.** Avery Chen, Northline Systems, activity totals, membership levels, and grants are sample data. Review the four account destinations and their key states before development.

| URL | Default views | States to review |
| --- | --- | --- |
| `/work/account` | [Desktop](work/account/index.png) · [Mobile](work/account/mobile.png) | [Active investor](work/account/investor-active.png) · [Link Platfolio](work/account/link-platfolio.png) · [Recover from a failed link](work/account/link-conflict.png) · [Confirm unlink](work/account/unlink-platfolio.png) · [Preferences saved](work/account/preferences-saved.png) |
| `/work/account/notices` | [Desktop](work/account/notices/index.png) · [Mobile](work/account/notices/mobile.png) | [No unread notices](work/account/notices/no-unread.png) |
| `/work/account/membership` | [Desktop](work/account/membership/index.png) · [Mobile](work/account/membership/mobile.png) | [Active investor](work/account/membership/investor-active.png) · [Active investor on mobile](work/account/membership/investor-active-mobile.png) · [Platfolio needs linking](work/account/membership/platfolio-not-linked.png) · [First activity sync](work/account/membership/platfolio-syncing.png) |
| `/work/account/agents` | [Desktop](work/account/agents/index.png) · [Mobile](work/account/agents/mobile.png) | [New record-scoped grant](work/account/agents/new-grant.png) · [New grant on mobile](work/account/agents/new-grant-mobile.png) · [Team scope](work/account/agents/team-scope.png) · [Grant created](work/account/agents/grant-created.png) · [Confirm revocation](work/account/agents/revoke-grant.png) |

**Review the paths.** From Overview, open an active chamber or follow the current ballot. In Membership, review each class, organization, and level alongside the applicable Platfolio totals and last sync. Employee membership is a read-only status supplied by the employee system. Recruiting, résumé upload, account assignment, and employee admission belong to the separate employee workflow. In Notices, open the linked task directly or mark it read in place. On Agent grants, review the agent, allowed scopes, target, and expiry before creating the grant.

## Round 5 · Governance chambers

**Proposed for review.** This walkthrough uses the active-investor account fixture, which holds all four membership classes. The displayed activity and roster are examples. Votes follow the applicable ballot rule.

| URL | Mockups | What to review |
| --- | --- | --- |
| `/work/governance/chambers` | [Desktop](work/governance/chambers/index.png) · [Mobile](work/governance/chambers/mobile.png) | Open a visible chamber and see your capacity at a glance. |
| `/work/governance/chambers/chamber_employee` | [Desktop](work/governance/chambers/chamber_employee/index.png) · [Mobile](work/governance/chambers/chamber_employee/mobile.png) | Open a proposal about release review and handoff. |
| `/work/governance/chambers/chamber_customer` | [Desktop](work/governance/chambers/chamber_customer/index.png) · [Mobile](work/governance/chambers/chamber_customer/mobile.png) | Review a proposal about release recovery as a customer representative. |
| `/work/governance/chambers/chamber_supplier` | [Desktop](work/governance/chambers/chamber_supplier/index.png) · [Mobile](work/governance/chambers/chamber_supplier/mobile.png) | Open the supplier onboarding v4 ballot. This example includes a roster the member is allowed to see. |
| `/work/governance/chambers/chamber_investor` | [Desktop](work/governance/chambers/chamber_investor/index.png) · [Mobile](work/governance/chambers/chamber_investor/mobile.png) | Open an investor reporting proposal or read a decision on capital use and reporting. |

From [Membership as an investor](work/account/membership/investor-active.png), choose **Open investor chamber**. In any chamber, the proposal, ballot, or decision opens directly from its entry. A chamber without roster access shows the member's own capacity and the activity they are authorized to see.

## Round 6 · Supplier onboarding proposal and vote

**Proposed for review.** The larger Supplier onboarding fixture expands both editions to test a revision with six affected sections. Proposed v4 would update the review commitment and reporting, add application follow-up and escalation, move the applicant contact section, and remove a weekly email requirement. The proposal and ballot pin the same v4. The voting rule, eligibility snapshots, arguments, and receipt are sandbox examples.

| URL | Screens | What to review |
| --- | --- | --- |
| `/work/governance/proposals/pr_supplier_onboarding_v4` · Overview | [Voting open](work/governance/proposals/pr_supplier_onboarding_v4/index.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/mobile.png) · [In deliberation](work/governance/proposals/pr_supplier_onboarding_v4/overview-deliberation.png) · [Mobile deliberation](work/governance/proposals/pr_supplier_onboarding_v4/overview-deliberation-mobile.png) | Review the document first, then see the leading argument on each side below the comparison. **View arguments** opens the complete lists. **Argue for** and **Argue against** appear while deliberation is open. |
| Overview · Full document | [Desktop](work/governance/proposals/pr_supplier_onboarding_v4/full-document.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/full-document-mobile.png) | Read the plain text of all seven v4 sections in order. Open **Contents** to jump to a section or **Changes only** to return to the document comparison. |
| Arguments | [Both sides](work/governance/proposals/pr_supplier_onboarding_v4/arguments-both.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/arguments-both-mobile.png) · [Search and filter](work/governance/proposals/pr_supplier_onboarding_v4/arguments-search.png) · [Mobile search](work/governance/proposals/pr_supplier_onboarding_v4/arguments-search-mobile.png) · [All for](work/governance/proposals/pr_supplier_onboarding_v4/arguments-for.png) · [All against](work/governance/proposals/pr_supplier_onboarding_v4/arguments-against.png) | Browse the full list for each side, with upvote ranking and passive counts. Search the argument text or author and filter by stance and proposal section. |
| Same proposal · Single-argument viewer | [Popup](work/governance/proposals/pr_supplier_onboarding_v4/argument-reader.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/argument-reader-mobile.png) · [Full screen](work/governance/proposals/pr_supplier_onboarding_v4/argument-fullscreen.png) · [Full screen on mobile](work/governance/proposals/pr_supplier_onboarding_v4/argument-fullscreen-mobile.png) · [After upvoting](work/governance/proposals/pr_supplier_onboarding_v4/argument-upvoted.png) | Read the full argument in its own viewer. **Upvote** and the discussion follow the text and sources. **Close** returns to the same result, filters, and scroll position. |
| Same proposal · Argument from a passage | [Select proposal text](work/governance/proposals/pr_supplier_onboarding_v4/proposal-passage.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/proposal-passage-mobile.png) · [Composer with source](work/governance/proposals/pr_supplier_onboarding_v4/argument-from-passage.png) | Select a sentence in proposed v4 and choose a position. Carry the quote, section, and exact edition into the argument composer. |
| Same proposal · Comment and reply in the viewer | [Select argument text](work/governance/proposals/pr_supplier_onboarding_v4/argument-highlight.png) · [Comment on that passage](work/governance/proposals/pr_supplier_onboarding_v4/argument-reply.png) · [Mobile comment](work/governance/proposals/pr_supplier_onboarding_v4/argument-reply-mobile.png) · [Reply to the author](work/governance/proposals/pr_supplier_onboarding_v4/argument-thread-reply.png) | Start a comment on a selected passage or reply in the thread below the argument. The quote and argument revision stay visible in the composer. |
| Same proposal · Argument revision | [Author editing](work/governance/proposals/pr_supplier_onboarding_v4/argument-revise.png) · [Revised argument](work/governance/proposals/pr_supplier_onboarding_v4/argument-revised.png) · [Mobile](work/governance/proposals/pr_supplier_onboarding_v4/argument-revised-mobile.png) · [Original wording](work/governance/proposals/pr_supplier_onboarding_v4/argument-original.png) | Taylor uses **Revise argument** after replying. Read revision 2, reopen revision 1, and see that the earlier discussion still identifies revision 1. |
| Same proposal · In deliberation | [Argue for](work/governance/proposals/pr_supplier_onboarding_v4/argue-for.png) · [Argue against](work/governance/proposals/pr_supplier_onboarding_v4/argue-against.png) · [Mobile composer](work/governance/proposals/pr_supplier_onboarding_v4/argue-against-mobile.png) | Open the argument composer with the candidate and position filled in. |
| `/work/governance/ballots/ballot_supplier_onboarding_v4` | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/index.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/mobile.png) · [After choosing a vote](work/governance/ballots/ballot_supplier_onboarding_v4/choice-selected.png) | See the exact candidate, revision scope, close time, and eligible Supplier capacity. Open **Review all 6 section changes** for the comparison, or read both arguments. |
| Same ballot · Multiple eligible capacities | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/choose-chamber.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/choose-chamber-mobile.png) | Choose Supplier or Customer when the rules allow one vote across those capacities. The example uses a different eligibility snapshot. |
| Same ballot · Vote received | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/vote-received.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/vote-received-mobile.png) | See the receipt in place of the vote controls and follow its private link. |
| `/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery` | [Desktop](work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/index.png) · [Mobile](work/governance/ballots/ballot_supplier_onboarding_v4/receipts/rcpt_supplier_v4_avery/mobile.png) | Reopen the private receipt and verify the candidate, capacity, time, and receipt ID. |

In the single-capacity example, Avery represents Northline Systems and has one vote in the Supplier chamber. That chamber’s approval rate supplies 40% of the combined result. The other example shares are Customer 25%, Employee 25%, and Investor 10%. The combined approval threshold is 60%, and each chamber needs turnout from at least half its eligible slots. Abstentions count toward turnout. The receipt keeps the vote choice private. [Voting rules contract](../openapi.yaml)

Argument upvotes, comments, replies, revisions, and passage anchors are proposals for contract review. Upvotes rank visible arguments within each side and are independent of the ballot. The fixture uses one reversible upvote per member per argument revision, with newer posts first when totals tie. The revised argument has its own count. The original wording keeps its prior count and discussion history, including passage quotes.

## Round 7 · Document history and comparison

**Proposed for review.** During the supplier onboarding ballot, v3 is in force and v4 is proposed. The after-adoption screens show an illustrative outcome where v4 takes effect on December 18, 2026.

| View | Mockups | What to review |
| --- | --- | --- |
| Supplier onboarding · Document | [Desktop](work/knowledge/doc_supplier_onboarding/index.png) · [Mobile](work/knowledge/doc_supplier_onboarding/mobile.png) | Read the edition in force or open **Versions**. Follow a proposed revision to its proposal. |
| Versions · Voting open | [Desktop](work/knowledge/doc_supplier_onboarding/versions.png) · [Mobile](work/knowledge/doc_supplier_onboarding/versions-mobile.png) | See the pending proposal above the official version history. Each edition has a date, a summary, and an exact link. |
| Versions · After adoption | [Desktop](work/knowledge/doc_supplier_onboarding/versions-after-adoption.png) · [Mobile](work/knowledge/doc_supplier_onboarding/versions-after-adoption-mobile.png) | See v4 in force, the earlier editions, and the adoption decision. |
| Exact editions | [Historical v3](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3/index.png) · [Mobile](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3/mobile.png) · [v4 in force](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/index.png) · [Mobile](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/mobile.png) | Open an exact citation. A historical edition links to the edition in force. |
| Compare editions | [Desktop](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/comparison.png) · [Mobile](work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_4/comparison-mobile.png) | Compare v4 with the previous edition or pick an earlier one. Use the section outline to inspect the wording, and follow the adoption decision to see why the revision took effect. |

## Public fallback

| Response | Mockups | What to review |
| --- | --- | --- |
| 404 | [Desktop](404/index.png) · [Mobile](404/mobile.png) | A shared page for unknown URLs and hidden records. The recovery links lead to the homepage or governance library. |

## Round 3 · Cooperative, membership, and participation

| URL | Mockups | What to review |
| --- | --- | --- |
| `/cooperative` | [Desktop](cooperative/index.png) · [Mobile](cooperative/mobile.png) | Follow a stakeholder group to its membership details. Review the founding story and timeline between the diagrams, then follow the steps from a proposal to a published decision. Timeline entries after the 2023 founding are illustrative. |
| `/cooperative/membership` | [Desktop](cooperative/membership/index.png) · [Mobile](cooperative/membership/mobile.png) | See how Platfolio activity determines customer and supplier membership. Find the quiet investor link in the investor card. |
| `/cooperative/membership/investors` · proposed | [Desktop](cooperative/membership/investors/index.png) · [Mobile](cooperative/membership/investors/mobile.png) · [Mini prospectus (PDF)](cooperative/membership/investors/mini-prospectus.pdf) | Read the marketplace and hosting case, download the two-page prospectus, or start a conversation. |
| `/get-involved` | [Desktop](get-involved/index.png) · [Mobile](get-involved/mobile.png) | Start with Platfolio and the open application ecosystem, check membership, or ask a general project or supplier question. |

**Review the paths.** From [Home](index.png), open **Cooperative** and select **Suppliers** in the diagram. **Check supplier membership** opens the protected Membership page and resumes there if sign-in is needed. **Visit Platfolio** opens the [live product](https://platfolio.dev/). **Learn about investor membership** opens the prospectus and inquiry page. Review the proposed routing, inquiry handling, account navigation, and membership data against the locked contracts before implementation.

**Investor copy approved · December 4, 2026.** The investor page mockups and two-page mini prospectus use the [approved wording](cooperative/membership/investors/copy.md). The route and inquiry workflow remain proposals for contract review.

## Round 2 · Projects, purpose, and governance library

The sample publications illustrate document titles, dates, and edition links. The objective statements reflect Fractal Synapse’s public benefit goals.

| URL | Mockups | What to review |
| --- | --- | --- |
| `/what-we-do` | [Desktop](what-we-do/index.png) · [Mobile](what-we-do/mobile.png) | Visit the live Platfolio site or open a project’s GitHub repository. Follow the projects to Purpose or browse published governance documents. |
| `/purpose` | [Desktop](purpose/index.png) · [Mobile](purpose/mobile.png) | Read why Fractal Synapse exists and open the source document for any of its three public benefit objectives. |
| `/record` | [Desktop library](record/index.png) · [Mobile library](record/mobile.png) | Browse Bylaws, Purpose and objectives, Goals, and Strategies. Eight sample goals and twelve sample strategies show how the cards work at scale. |
| `/record` · Filtered strategies | [Desktop](record/filtered-strategies.png) · [Mobile](record/filtered-strategies-mobile.png) | Filter by objective and goal to see the two sample strategies for self-hosted deployments. Open a strategy from its title or jump to its goal from the card footer. |
| `/record` · Export knowledge | [Desktop](../knowledge-xml-mockups/public-shelves-desktop.png) · [Mobile](../knowledge-xml-mockups/public-shelves-mobile.png) | Choose the shelves for the current public XML snapshot. |
| `/record/bylaws` | [Desktop](record/bylaws/index.png) · [Mobile](record/bylaws/mobile.png) | Read all bylaws in one book. Use **Contents** to jump between articles. |
| `/record/purpose` | [Desktop](record/purpose/index.png) · [Mobile](record/purpose/mobile.png) | Read the purpose book and follow it to the three public benefit objectives. |
| `/record/pilot-self-hosted-deployments` | [Desktop](record/pilot-self-hosted-deployments/index.png) · [Mobile](record/pilot-self-hosted-deployments/mobile.png) | See what success looks like and follow the goal back to individual ownership or forward to its strategy. |
| `/record/guided-self-hosted-deployment` | [Desktop](record/guided-self-hosted-deployment/index.png) · [Mobile](record/guided-self-hosted-deployment/mobile.png) | See the strategy’s measurable outcome and how it is calculated. Follow it back to the goal. |
| `/record/individual-ownership/versions/ver_individual_ownership_1` | [Desktop](record/individual-ownership/versions/ver_individual_ownership_1/index.png) · [Mobile](record/individual-ownership/versions/ver_individual_ownership_1/mobile.png) | Read an earlier edition in the book reader, jump to a section, copy the edition citation, and find the current publication. |

**Review the path.** From [Home](index.png), choose [Purpose](purpose/index.png) and **Read objective**, or find the same title in [Governance documents](record/index.png). Both lead to the [current individual ownership book](record/individual-ownership/published.png), with a [mobile view](record/individual-ownership/published-mobile.png). **Read edition 1** opens the exact edition. The export screen previews the contents and scope of a proposed download.

The [individual ownership book](record/individual-ownership/published.png) shows its parent purpose and supporting goals. The [self-hosted deployments goal](record/pilot-self-hosted-deployments/index.png) shows its parent objective and supporting strategies. Success criteria and measures live in the reader. The additional card titles test the grid and filters. The review path uses the linked individual ownership, self-hosted deployments, and guided deployment readers.

## Round 1 · Public home and anonymous authentication

This set uses the Teamseed paper-and-pine palette, Space Grotesk for headlines, and Geist for body and interface text. Folder names mirror URL paths. Use `index.png` for the primary view and a descriptive filename for a state or narrower layout.

### Teamseed pages

| URL | Mockups | What to review |
| --- | --- | --- |
| `/` | [Desktop](index.png) · [Mobile](mobile.png) · [Desktop governance diagram](home-governance.png) · [Mobile governance diagram](home-governance-mobile.png) | Discover Platfolio and the three public benefit objectives. The updated governance diagram shows Goals between Bylaws and Strategies. Browse **Governance documents** or choose **Get involved**. |
| `/record/individual-ownership` | [Desktop](record/individual-ownership/published.png) · [Mobile](record/individual-ownership/published-mobile.png) | Read the objective on decentralization and individual ownership. |
| `/record/environment-and-communities` | [Desktop](record/environment-and-communities/index.png) | Read the objective on computing that benefits the environment and communities. |
| `/record/accessible-ai` | [Desktop](record/accessible-ai/index.png) | Read the objective on access to AI, freedom, and security. |
| `/sign-in` | [Desktop](sign-in/index.png) · [Mobile](sign-in/mobile.png) · [Expired sign-in](sign-in/expired.png) | Customers and suppliers use Platfolio. Employees and investors use the account Fractal Synapse set up for them. |
| `/sign-in/recovery` | [Choose the sign-in provider](sign-in/recovery/index.png) | Recovery goes to the provider that owns the account. Show this choice when the provider is unknown. |

The objective readers preview proposed public editions at the existing `/record/{slug}` route. The slugs identify the three draft records. See [Public destinations](../design.md#public-destinations) for the purpose of each public page and how readers link to the workspace.

### Keycloak screens

The realm paths show the provider-hosted handoffs without transient OAuth or recovery parameters. `teamseed` and `platfolio` identify the Teamseed and upstream provider in these mockups. Actual hosts and upstream realm names come from deployment configuration. Platfolio keeps its own visual identity.

| Provider path | Mockups | When it appears |
| --- | --- | --- |
| `/realms/teamseed/protocol/openid-connect/auth` | [Teamseed login](realms/teamseed/protocol/openid-connect/auth/index.png) · [Mobile](realms/teamseed/protocol/openid-connect/auth/mobile.png) | An employee or investor chooses Teamseed and needs to authenticate. |
| `/realms/teamseed/login-actions/authenticate` | [Invalid credentials](realms/teamseed/login-actions/authenticate/invalid-credentials.png) | A sign-in attempt fails. The identifier remains available and recovery is one action away. |
| `/realms/platfolio/protocol/openid-connect/auth` | [Platfolio login](realms/platfolio/protocol/openid-connect/auth/index.png) | A customer or supplier needs to authenticate with the upstream provider. |
| `/realms/teamseed/login-actions/reset-credentials` | [Request reset](realms/teamseed/login-actions/reset-credentials/index.png) · [Check email](realms/teamseed/login-actions/reset-credentials/check-email.png) | A Teamseed user starts recovery. The acknowledgement uses the same wording for any submitted address. |
| `/realms/teamseed/login-actions/required-action` | [Choose a new password](realms/teamseed/login-actions/required-action/update-password.png) · [First-time password](realms/teamseed/login-actions/required-action/first-password.png) | The provider requires a new password after verified recovery or during first-time setup. |
| `/realms/teamseed/login-actions/action-token` | [Expired reset link](realms/teamseed/login-actions/action-token/expired.png) | The reset link can no longer be used. The next action requests a fresh one. |
| `/realms/teamseed/login-actions/first-broker-login` | [Review missing profile details](realms/teamseed/login-actions/first-broker-login/review-profile.png) · [Verify an existing account](realms/teamseed/login-actions/first-broker-login/link-account.png) | An enabled broker flow needs missing details or proof of control before linking an existing account. |

The workflow determines whether each conditional Keycloak screen appears. The upstream provider owns Platfolio recovery. [Keycloak login routes](https://github.com/keycloak/keycloak/blob/main/services/src/main/java/org/keycloak/services/resources/LoginActionsService.java) · [Keycloak login and brokering settings](https://www.keycloak.org/docs/latest/server_admin/index.html)

### Approved mechanics

- A signed-out visit to `/` shows the public home. A visit with an active session redirects to the dashboard at `/work`.
- A sign-in started from a protected link resumes that destination after the session and access are verified. The normal sign-in entry continues to `/work` when there is no specific destination. A pending membership shows the account’s next step.
- Use the known provider directly when recovery starts from its login screen. A first Platfolio sign-in can proceed directly when the provider supplies the required details. Linking an existing account requires proof of control.
- After a successful identity handoff, Teamseed’s callback redirects to the intended task.
