# Public contact and investor inquiries for review

**Proposed baseline** `709936c` followed by the [membership projection](membership-projection-contract-draft.md) and [identity recovery](identity-recovery-contract-draft.md) patches · P4.4 public contact, investor copy, and prospectus download

The [exact contract patch](public-inquiry-contract.patch) adds the investor page and prospectus download to the sitemap, adds two HTTP operations, and records that inquiry submission is browser-only in the MCP catalog. The approved investor page copy and PDF are the content sources. [Investor copy](mockups/cooperative/membership/investors/copy.md) · [Mini prospectus](mockups/cooperative/membership/investors/mini-prospectus.pdf)

| Visitor journey | Contract |
| --- | --- |
| Contact Fractal Synapse at `/get-involved` | `submitPublicInquiry` requires name, reply email, a topic, and a message. Supplier, project, and account access links preselect the topic. |
| Start an investor conversation at `/cooperative/membership/investors` | The same operation accepts topic `investor`, name, reply email, and an optional message. The receipt confirms recorded intake. Issuing an invitation and deciding admission remain separate authorized workflows. |
| Read the prospectus before deciding to contact us | `/cooperative/membership/investors/mini-prospectus.pdf` uses `downloadInvestorProspectus` to return the approved PDF directly without a session or form submission. |

The HTTP intake reuses the same-origin browser proof and idempotency patterns. A saved inquiry and its delivery intent commit together. A retry of the same request returns the same receipt. Reusing the key for changed content returns a conflict. The receipt carries its ID and accepted time. Staff delivery can retry from the saved queue. The local stack delivers to Mailpit and can verify the retry independently of the visitor’s browser. [Contact workflow](workflows.md#contact-fractal-synapse) · [Investor workflow](workflows.md#start-an-investor-conversation) · [Intake mockups](mockups/README.md#round-20--public-inquiries)

## Exact revision

The local review branch `codex/teamseed-p4-contract-review` contains candidate `fc3e81da160f8b120dcb04e7c365942e08b18ce3`. It applies the three P4 patches in sequence and bumps the shared version to `0.4.0-draft`. The inquiry patch’s SHA-256 is `eb209e352a0f59f7a9359518bd903595fb50c214848f967485a70b81f504da16`. The implementation branch still uses the approved `709936c` lock.

| Contract | Candidate SHA-256 |
| --- | --- |
| Sitemap | `9afe85e620316b3e552a10637abacfbb2ddec5de7cccc68f0d695fc2a47a39c1` |
| OpenAPI | `418815bd668a1f5c0bf40c44922ee3c61de4a590d900bb5a926ba33043fb6a35` |
| MCP | `103c55116e8dd86950ad19c78e28116427711411a61c2aafb346bfc435dff5d9` |

The contracts load together at this revision. Payload checks cover a name-and-email investor inquiry, a contact inquiry with a nonblank message, and a recovery disposition with all four review categories. The inquiry and recovery operations use browser authority. The prospectus download is public and has no MCP binding. Existing operation IDs, route paths, and MCP bindings remain in place. [Projection compatibility](membership-projection-contract-draft.md#review-boundary) · [Recovery review](identity-recovery-contract-draft.md#exact-revision)

Maintainer approval applies to the exact commit above. Until then, the active lock remains the implementation and rollback baseline. The review commit changes only the three contract files. Projection backfill, proof storage, and inquiry delivery are implementation work after approval.
