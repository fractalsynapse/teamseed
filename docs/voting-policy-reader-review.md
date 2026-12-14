# Voting policy reader

The [exact voting policy edition](design-index.md#document-version) separates ordinary decisions, named chambers, bylaw amendments, and saved document text. It puts Version history and Copy citation in the page actions. The drafting and sample-vote actions appear for readers with the applicable permissions.

Each chamber row uses the name recorded with this policy edition. Its summary shows the required approval and participation for chamber consent, or the chamber’s share and participation rule for weighted voting. The disclosure shows how voting power, approval counts, and participation are measured. Bylaw amendments have their own panel with the saved rules and any caretaker provision. The full document opens from another disclosure. Both use the same chevron and keyboard interaction as the chamber rows.

A founding administrator’s exact edition comes from `getDocumentVersion`. The existing response already includes the voting rules and saved chamber labels. The existing ballot preparation and administration summaries also use those labels when describing consent. The bindings, policy records, voting calculations, and permission rules stay in the current contract. [Sitemap](sitemap.yaml#L451) · [OpenAPI](openapi.yaml#L1865)

## Proposed visual references

The restored Draft 4 fixture uses the saved Fractal Synapse edition, its four chamber names, the ordinary chamber-consent rule, and the amendment caretaker rule. The founding administrator opens an individual chamber, Bylaw amendments, and Full document. The seeded weighted edition uses the Fractal Synapse operator. The Riverbend reader uses an authorized member and the recorded Delivery partners name after the chamber changes its live name. The Riverbend checks also exercise the policy operator’s sample-vote link and the applicant’s unavailable state. Each preview covers desktop and mobile in light mode.

The proposed reader PNGs use the released XML **Export** menu in the shared workspace header. The two Fractal Synapse consent states retained every pixel in their approved-width page bodies during recovery. The four refreshed previews differ from the stash only at the header’s Export control and its surrounding spacing. The older voting-policy references remain active in the design index pending approval. The six approved founding receipt references are checked separately.

| State | Desktop | Mobile |
| --- | --- | --- |
| Founding consent policy with all disclosures closed | [Desktop](voting-policy-reader-previews/consent-desktop.png) | [Mobile](voting-policy-reader-previews/consent-mobile.png) |
| Employee voting details, bylaw amendments, and the saved text open | [Desktop](voting-policy-reader-previews/details-desktop.png) | [Mobile](voting-policy-reader-previews/details-mobile.png) |
| Seeded weighted policy showing the four saved chamber shares | [Desktop](voting-policy-reader-previews/weighted-desktop.png) | [Mobile](voting-policy-reader-previews/weighted-mobile.png) |
| Riverbend exact policy edition with the frozen Delivery partners label | [Desktop](voting-policy-reader-previews/riverbend-desktop.png) | [Mobile](voting-policy-reader-previews/riverbend-mobile.png) |

The retained single-stack audit `teamseed-audit-1261122` reproduced the six receipt references with zero changed pixels. The consent reader checks passed in both widths, including the saved names, keyboard and pointer disclosures, caretaker rule, and exact edition text. The seeded audit `teamseed-audit-1265329` passed the three weighted-policy browser tests and captured both previews.

The December 14 recovery captured all four proposed states in both widths. The retained consent run preserved the page bodies from the earlier proposed PNGs pixel for pixel. The seeded weighted checks opened the Supplier row and the exact policy text and verified the version history link. The Riverbend reader kept its stored label after the rename, copied the exact citation, opened the sandbox for the operator, and returned 404 for the applicant. The exact-reader gate ran against its current approved references and reports the redesigned policy layouts as visual differences. Review the eight proposed PNGs before activating them in the design index.
