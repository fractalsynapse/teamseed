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

The patch’s SHA-256 is `eb209e352a0f59f7a9359518bd903595fb50c214848f967485a70b81f504da16`. Applying the three P4 patches in sequence produces this candidate.

| Contract | Candidate SHA-256 |
| --- | --- |
| Sitemap | `c0323b1a78e21bd3c305665dec3380e1fe574120f6f122cf49668672d53a20b5` |
| OpenAPI | `39e310d6d00cd7275ffe33165dd761ca86b1a44d739b11d29f5fbf99ba519e29` |
| MCP | `de0ecc92d9f8b93203a9dc9ef880aa35cf8b1a07c59afa64b1b61ea1f636d0db` |

The patches apply in order, and the resulting contracts load together. Payload checks cover a name-and-email investor inquiry, a contact inquiry with a message, and a contact inquiry with a missing or whitespace-only message. Neither inquiry submission nor PDF download is exposed through MCP.
