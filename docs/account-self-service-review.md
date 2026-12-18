# In-app account settings review

**Approval history.** This packet records the original in-app flow approved in `ec3f2ae32d8a24db01007908bd0fc8ad1fb1f0a3`. The current forms and verification rules are in the [approved simpler account settings](account-settings-simplification-review.md).

## Design and workflow

Open **Account → Sign-in methods → Manage sign-in details**. The link opens a focused view of `/work/account?profile=1` in the same tab. Keep the Account title and tabs. **Account overview** returns to the membership and sign-in summary. The focused view shows the current username and email, the email’s verification status, and an explicit action for each credential. Use the existing Account panel, labeled fields, status messages, 44 px controls, and visible keyboard focus. Forms stay on the same page and preserve non-secret entries on recoverable errors.

| Member objective | Steps in Teamseed | Completion |
| --- | --- | --- |
| Change username | Enter the new username. Request a code sent to the current verified email. Enter the code and save. | The refreshed settings show the saved username. It works on the next sign-in. |
| Change email | Enter the new address. Request codes, enter one from the current address and one from the new address, then save. | Show the new verified address only after both proofs and the provider write succeed. |
| Change password | Request a code sent to the current verified address. Enter it with the new password and confirmation, then update. | Show **Password updated**, clear the password fields, and keep the current Teamseed session open. |

The member needs a signed-in session from the bundled identity and `account:write`. A Platfolio session manages its credentials with Platfolio. A member with both sign-in methods can use the cooperative sign-in to reach the bundled settings. Members with an expired code can request a replacement. Wrong codes get an inline retry, and an unavailable provider or mailbox gets a retry and account-access help. Members who lose access to their verified email use the existing account recovery path. An uncertain password write has its own message and a password-recovery link.

## Exact contract changes

The patch applies to the prior `0.24.1-draft` revision and the maintainer approved `ec3f2ae32d8a24db01007908bd0fc8ad1fb1f0a3`. It adds one focused state under the existing Account route and three browser-only operations. [Exact three-file patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/account-self-service-contract.patch) · [Current lock](contract-lock.json)

| Operation | Contract behavior |
| --- | --- |
| `GET /api/v1/account/sign-in-details` | Read the current username and email from the bundled Keycloak user bound to the session. |
| `POST /api/v1/account/sign-in-changes` | Send confirmation codes for one specific change and return its expiry and resend time. |
| `POST /api/v1/account/sign-in-changes/{changeId}/confirm` | Verify the code or codes and save the change against the same provider subject. Return a private receipt. |

The two writes require the current browser session, CSRF proof, and idempotency keys. The contract carries typed recovery reasons and private, non-cacheable responses. MCP adds these three operations to its browser-only list.

## Backend boundary

The access package resolves the target from the session’s active identity binding and the configured bundled issuer. The browser supplies only proposed field values and its proof. The server reads and updates the bound Keycloak user with its existing provider administration adapter. It uses the provider password policy and applies an email as verified after both addresses are proven. Validate the provider snapshot again immediately before writing. Keep the provider subject and Teamseed participant, memberships, and history attached to the same records. [Teamseed access contract](../packages/access/specs/identity.yaml) · [Keycloak user update](https://www.keycloak.org/docs-api/26.7.2/rest-api/#_users) · [Keycloak password policy handling](https://github.com/keycloak/keycloak/blob/26.7.2/services/src/main/java/org/keycloak/services/resources/admin/UserResource.java#L709-L758)

Reuse the local Compose mail service through a credential mail adapter. Bind short-lived, one-use codes to the session, change, and intended address. Store keyed code digests, expiry, attempt counters, and a sanitized delivery or change receipt. Keep new passwords and plaintext codes out of request logs, traces, database state, and audit data. For concurrent submissions and ambiguous provider responses, serialize writes and distinguish a confirmed save, a known rejection, and an uncertain write. Replay a receipt after a confirmed successful request with the same key. Report uncertainty without replaying a password change automatically.

Platfolio is an existing example of a product-owned account form backed by a server-side identity adapter. Teamseed’s design uses its own browser session and bundled provider configuration. [Platfolio account profile adapter](../../platfolio/apps/control-plane/src/account-profile.ts)

## Approved mockups

The standard fixture is Morgan Author using the bundled account. The external fixture is Casey Customer using Platfolio. The saved state shows the email change from `employee-author@example.invalid` to `morgan.author@example.invalid`. Both widths use the existing Account shell and four-tab navigation.

| State and interaction | Desktop | Mobile |
| --- | --- | --- |
| Account Overview with entry under Sign-in methods | [Desktop](mockups/work/account/sign-in-details/desktop.png) | [Mobile](mockups/work/account/sign-in-details/mobile.png) |
| Sign-in details reached from Overview | [Desktop](mockups/work/account/sign-in-details/settings-desktop.png) | [Mobile](mockups/work/account/sign-in-details/settings-mobile.png) |
| Change username with the proposed value | [Desktop](mockups/archive/account-two-code/username-desktop.png) | [Mobile](mockups/archive/account-two-code/username-mobile.png) |
| Username confirmation after the code is sent | [Desktop](mockups/archive/account-two-code/confirm-username-desktop.png) | [Mobile](mockups/archive/account-two-code/confirm-username-mobile.png) |
| Change email with the proposed address | [Desktop](mockups/archive/account-two-code/email-desktop.png) | [Mobile](mockups/archive/account-two-code/email-mobile.png) |
| Email confirmation with the current and new address codes | [Desktop](mockups/archive/account-two-code/confirm-email-desktop.png) | [Mobile](mockups/archive/account-two-code/confirm-email-mobile.png) |
| Change password before requesting proof | [Desktop](mockups/archive/account-two-code/change-password-desktop.png) | [Mobile](mockups/archive/account-two-code/change-password-mobile.png) |
| Set a password with the code and both password fields | [Desktop](mockups/archive/account-two-code/password-desktop.png) | [Mobile](mockups/archive/account-two-code/password-mobile.png) |
| Expired email confirmation with resend | [Desktop](mockups/archive/account-two-code/code-error-desktop.png) | [Mobile](mockups/archive/account-two-code/code-error-mobile.png) |
| Sign-in details unavailable with a retry | [Desktop](mockups/work/account/sign-in-details/unavailable-desktop.png) | [Mobile](mockups/work/account/sign-in-details/unavailable-mobile.png) |
| Password save outcome unconfirmed with recovery | [Desktop](mockups/work/account/sign-in-details/uncertain-desktop.png) | [Mobile](mockups/work/account/sign-in-details/uncertain-mobile.png) |
| Saved email above the refreshed settings | [Desktop](mockups/work/account/sign-in-details/saved-desktop.png) | [Mobile](mockups/work/account/sign-in-details/saved-mobile.png) |
| Platfolio-only Overview | [Desktop](mockups/work/account/sign-in-details/external-desktop.png) | [Mobile](mockups/work/account/sign-in-details/external-mobile.png) |

## Implementation acceptance

- Add the approved workflow, design, and PNG references to the Account entry in the design index. Exercise both viewports in the page-by-page visual gate against their pinned roles and states. Check keyboard use, back navigation, and the Account entry in existing overview and focused review states. [Account design index](design-index.md#account)
- Run the single-stack browser test with a disposable bundled account. Change all three values from Teamseed, confirm the messages arrive at the intended addresses, then authenticate with the changed credentials and verify the same participant and memberships. Keep the current window on the Teamseed origin throughout editing and confirmation.
- Verify missing session or CSRF, wrong session, external identity, agent access, invalid and expired proof, wrong recipient, resend and attempt limits, duplicate delivery, provider conflict, provider timeout, and concurrent confirmation. Pin proof scopes and sanitized logging in access-package tests.
- Exercise the three operations against the live API and confirm the live MCP catalog exposes none of them. Test the bundled Compose installation’s existing Keycloak and mail integration. [Single-stack runner](local-development.md#run-a-single-stack-audit)

## Verification

The exact patch reproduced the approved contract commit. The lock verifies against `ec3f2ae32d8a24db01007908bd0fc8ad1fb1f0a3`. The contract loader and schema compiler accepted the three browser-only operations and compared 139 existing HTTP operations, 30 MCP tools, and six MCP resources against the prior revision.

The single-stack browser test changed all three credentials from Teamseed and signed back in with the new username and password. It verified the same identity, participant, and memberships, along with both email proofs, CSRF, rate limits, and cross-session protection. Live API and MCP checks and access-package integration tests passed.

The Account visual gate passed all 45 references, including the 26 approved sign-in settings references. Five older Overview references incorporate the approved entry link, with existing content repositioned where the panel grows.
