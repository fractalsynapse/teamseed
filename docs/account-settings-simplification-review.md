# Simpler account settings

**Approved in contract revision `1c379713b31a8157ca0e7b41f2d09516ea7754ac`.** Replace routine email challenges for username and password changes with direct saves. Verify the new address with one code when a member changes their email. Keep every edit and save inside Teamseed.

## What a member does

Open **Account → Sign-in methods → Manage sign-in details**. The existing account overview, tabs, current values, and individual edit actions stay in place.

| Change | Shortest path | Successful result |
| --- | --- | --- |
| Username | Enter the new username and select **Save username**. | Show the saved username and a confirmation. |
| Email | Enter the new address, select **Send verification code**, enter the code from the new inbox, and select **Verify and save**. | Show the new verified address. Send an informational message to the old address after the save. It requires no action and its delivery has no effect on the change. |
| Password | Enter the new password twice and select **Save password**. | Clear both fields and show **Password updated**. Keep the member signed in. |

The new-address code catches mistyped addresses and establishes that the member can receive future account messages there. A recent cooperative sign-in establishes control of the account for an email or password change, including when the member has lost access to the old email inbox.

Teamseed treats a verified provider authentication from the last 15 minutes as recent. An older session opens **Verify your sign-in** before the protected editor. The button uses the normal cooperative sign-in, verifies the same account, then returns to the same email or password form. This proof rotates the session identifier while preserving the participant, memberships, and original expiry. A code issued while the sign-in was recent stays valid for its ten-minute lifetime in the same session. A missing or older sign-in proof only affects the protected editors. [OpenID Connect authentication time and `max_age`](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)

If the email code expires, send a new code to the same pending address or edit the address. Show a mismatch next to **Confirm new password** before making a request. Show known save errors in the same form and preserve safe inputs. Keep password recovery available for lost access or an uncertain password write.

## Password form

Place an advisory meter below **New password**, ahead of **Confirm new password**. Display an empty meter until typing starts. Label estimated strength **Weak**, **Fair**, or **Strong** and convey it with segments and text. Use a local, client-side estimator so typing and strength feedback stay in the browser. Offer a reveal control beside **New password**, allow paste and password managers in both fields, and check that both values match before saving. Keycloak applies its configured password policy. Teamseed sends only the new password when the member submits and clears password values before leaving the form. [OWASP guidance on strength meters and password managers](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-general-guidelines)

## Exact contract patch

The proposed revision is `0.26.0-draft`, based on `ec3f2ae32d8a24db01007908bd0fc8ad1fb1f0a3`. It keeps the Account route, uses the existing bundled sign-in and identity return paths for verification, and adds two browser-only operations. [Exact three-file patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/account-settings-simplification.patch) · [Current lock](contract-lock.json)

| HTTP operation | Proposed behavior |
| --- | --- |
| `GET /api/v1/account/sign-in-details` | Read the current settings and whether email or password editing needs a recent sign-in. |
| `PATCH /api/v1/account/sign-in-details` | Save a username directly or update a password after recent authentication. |
| `POST /api/v1/account/sign-in-details/reauthenticate` | Start an expiring, same-session proof for the email or password editor. |
| `POST /api/v1/account/sign-in-changes` | Send one code to the proposed new address. |
| `POST /api/v1/account/sign-in-changes/{changeId}/confirm` | Verify the new-address code and save the new email. |

The browser operations retain the session, CSRF, idempotency, and stale-provider checks as applicable. Signed `auth_time` belongs to the matched bundled issuer and subject. The verification callback checks it against the one-use intent and the originating session before rotation. The email migration expires pending challenges from the two-code flow. Existing Teamseed session rows without verified authentication time can still read Account and save a username. Email and password edits ask for the normal sign-in proof once the member opens those editors. The live MCP tool and resource catalog remains restricted to its existing operations.

## Desktop and mobile mockups

The mockups use the Morgan Author bundled-member fixture in the existing Account shell. Keep the existing references for the overview, sign-in details summary, external sign-in, provider outage, confirmed save, and uncertain password outcome. Replace only the states affected by the new flow.

| State | Desktop | Mobile |
| --- | --- | --- |
| Direct username save | [Desktop](mockups/work/account/sign-in-details/simplified/username-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/username-mobile.png) |
| Enter a new email address | [Desktop](mockups/work/account/sign-in-details/simplified/email-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/email-mobile.png) |
| Verify the new inbox | [Desktop](mockups/work/account/sign-in-details/simplified/verify-email-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/verify-email-mobile.png) |
| Expired code | [Desktop](mockups/work/account/sign-in-details/simplified/expired-code-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/expired-code-mobile.png) |
| Password form before typing | [Desktop](mockups/work/account/sign-in-details/simplified/password-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/password-mobile.png) |
| Strong password with matching confirmation | [Desktop](mockups/work/account/sign-in-details/simplified/password-strong-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/password-strong-mobile.png) |
| Password confirmation mismatch | [Desktop](mockups/work/account/sign-in-details/simplified/password-mismatch-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/password-mismatch-mobile.png) |
| Older sign-in requires verification | [Desktop](mockups/work/account/sign-in-details/simplified/verify-sign-in-desktop.png) | [Mobile](mockups/work/account/sign-in-details/simplified/verify-sign-in-mobile.png) |

## Acceptance after approval

- Exercise normal Account entry and all changed states in the visual gate at both widths. Update the workflow, design index, and access package contract when applying the approved changes.
- In one disposable Compose stack, save a username without a mailbox action, change email using only the new inbox and confirm the informational message to the previous address, then set a password entirely in the app. Verify matching and mismatching password inputs, strength feedback, and successful sign-in with the changed credentials. Verify the same participant, memberships and document history.
- Exercise a stale or missing authentication time, successful same-account verification, another subject returning from verification, expired and reused proof, a rotated session, and an outstanding two-code challenge from the previous release. Check that delivery failure for the previous-address notification leaves the email save successful. Verify the browser-only routes over HTTP and check the MCP catalog in the same stack.

## Draft verification

The exact patch applies to the current lock. The contract loader and schema compiler validated the five browser-only operations, including the single-code email submission and the direct password save. The comparison covered 139 unrelated HTTP operations, 30 MCP tools, and six MCP resource templates. The 16 proposed PNGs use the existing Account shell at 1440 px and 390 px.
