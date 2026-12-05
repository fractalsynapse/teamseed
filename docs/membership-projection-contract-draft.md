# Membership projections for review

**Proposed baseline** `709936c` · P4.2 membership dates, activity, level, and representative evidence

The [exact OpenAPI patch](membership-projection-contract.patch) adds read fields to the existing membership and account responses. It uses the existing pages, API operations, and browser authority. The candidate OpenAPI SHA-256 is `30acc3190fef6968087592617e8e76dbaa129f87a1c0d798d611e80fa02d09c5`. The baseline sitemap and MCP catalog apply as approved. [Contract lock](contract-lock.json) · [Phase P4](plan.md#p4--membership-representation-agent-access-and-inquiries)

| Page | Contract projection | What a person can verify |
| --- | --- | --- |
| Account and Membership | `getSession` returns `Account.platfolioActivity` and additional fields on its `Membership` entries. | The current source, whether the first sync is pending, when the last attempt ran, and each authorized membership’s recorded state. |
| Administration → Memberships | `listMemberships` returns the recorded source, `effectiveAt`, `pendingSince`, and role-specific activity from the same membership projection. | Member since comes from the authoritative effective event. Pending since records when admission review started. Updated at records the latest state change. |
| Membership review | `getMembership` and `listRepresentations` return the membership projection and source verification evidence for each person’s organization role. | Identify the holder, when the source verified the person’s role, and whether their representation is active for this membership. |

## Source ownership

- **Customer and supplier.** Platfolio supplies the verified relationship to an organization and the eligible activity for that holder and class. Customer activity can report net spend. Supplier activity can report net income and public contributions. Use settled source events, apply source corrections and reversals, and keep currencies separate. A delayed sync retains the last verified totals and labels them with their earlier cutoff.
- **Employee.** The internal employee system supplies account provisioning, employment membership, and the effective date. Teamseed displays the record and routes corrections to its owner.
- **Investor.** Teamseed records acceptance and the separately authorized admission or revocation. An organization’s membership remains distinct from the person acting for it. A public inquiry has no membership effect.

For local acceptance, use deterministic fixtures with explicit dates, currency amounts, role evidence, and former versus current source cutoffs. An actual level needs an approved mapping version and its effective date. Keep the level empty when the mapping has not been approved. The local acceptance fixture may carry illustrative thresholds identified as sandbox data. Ballot eligibility and weight are determined under the organization’s voting policy using the snapshot for that ballot. [Membership and identity decisions](design-index.md#identity-and-membership-projections) · [Ballot rules](openapi.yaml#L38)

## Review boundary

The added response fields are optional so an updated client can read an older response. Existing clients that reject unknown properties must update their validators before consuming the extended response. Current writes, routes, permission checks, and MCP exposure follow the baseline.

Duplicate-account recovery still needs its own exact contract review. The current proposal is to require fresh control of both sign-in identities, let an authorized administrator inspect the affected categories, and retain the original membership, grant, ballot, and document history. Confirm how an administrator records the final disposition before any cross-account change is implemented. [Recovery review mockup](mockups/work/admin/identity/identity-recovery-review.png) · [Recovery workflow](workflows.md#link-recover-or-revoke-access)
