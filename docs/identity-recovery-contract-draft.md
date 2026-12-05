# Duplicate-account recovery for review

**Proposed baseline** `709936c` followed by the [membership projection patch](membership-projection-contract-draft.md) · P4.2 duplicate-account recovery

When a person tries to link a verified sign-in method and that method belongs to a separate Teamseed participant, record a recovery review for those two accounts. An existing session can open the case. To confirm control, each participant signs in again through their recorded provider. Each proof is case-bound, expires, and must be current when an identity administrator records the outcome. [Recovery workflow](workflows.md#link-recover-or-revoke-access) · [Recovery mockup](mockups/work/admin/identity/identity-recovery-review.png)

| Surface | Contract | Visible result |
| --- | --- | --- |
| Account | `getSession` includes a recovery case ID, state, and whether the signed-in participant needs to renew proof. `beginIdentityRecoveryProof` starts the existing native provider handoff. | The person can prove control of their own account and check the case state. |
| Identity connections | `listIdentityRecoveryCases` lists cases the administrator can review. | The administrator can find a case and follow its exact review link. |
| Identity recovery review | `getIdentityRecoveryCase` shows the two provider proofs and whether each affected record category is present, absent, or unavailable. `recordIdentityRecoveryDisposition` saves the reviewed categories, disposition, reason, actor, and time. | The administrator can record **Keep accounts separate** or **Refer to the owning source** after both proofs. |

The review covers membership and representation, ballot eligibility and private receipt presence, work and agent grants, and document ownership. It exposes case status and dates to the participants. The administrator can see proof metadata and category presence. Private voter choices, receipt contents, credentials, and provider tokens stay outside the review. The proposed dispositions preserve existing participant IDs, sign-in links, and attributed records. Moving an identity or combining memberships would need a separately approved contract and a decision about the affected governance records.

## Exact revision

[Exact recovery patch](identity-recovery-contract.patch) · SHA-256 `5268d52818ae8681d2c34f0b3bb42c48a3ae1d5e96c2936e5ae5aa4d6ad2c668`

| Contract | Candidate SHA-256 after membership projection and recovery |
| --- | --- |
| Sitemap | `7001fd3aad9bcae81d33f73437b428e54f3189ccd419278814baf3a940eae28b` |
| OpenAPI | `86d5e5e6af54b191b9c859cfc6e982572991e00feaf65c8bd9a7047d75aba7d2` |
| MCP | `75164287fab04af6390d277536bc8663d97559d1436ab8cd317b77f65bc4b42e` |

The patches apply in sequence. The resulting route bindings load with the existing contracts and the disposition schema requires all four review categories and an approved choice. Recovery operations stay browser-only. [Contract lock](contract-lock.json)
