# Voting policy reader

The [exact voting policy edition](design-index.md#document-version) separates ordinary decisions, named chambers, bylaw amendments, and saved document text. It puts Version history and Copy citation in the page actions. The drafting and sample-vote actions appear for readers with the applicable permissions.

Each chamber row uses the name recorded with this policy edition. Its summary shows the required approval and participation for chamber consent, or the chamber’s share and participation rule for weighted voting. The disclosure shows how voting power, approval counts, and participation are measured. Bylaw amendments have their own panel with the saved rules and any caretaker provision. The full document opens from another disclosure. Both use the same chevron and keyboard interaction as the chamber rows.

A founding administrator’s exact edition comes from `getDocumentVersion`. The existing response already includes the voting rules and saved chamber labels. The existing ballot preparation and administration summaries also use those labels when describing consent. The bindings, policy records, voting calculations, and permission rules stay in the current contract. [Sitemap](sitemap.yaml#L395) · [OpenAPI](openapi.yaml#L1403)

## Approved visual references

The retained Draft 4 Fractal Synapse fixture uses its founding administrator, the saved chamber-consent edition, and the amendment caretaker rule. Use Chromium with partial raster disabled, English (US), Eastern time, and device scale one. Open the Employees row, Bylaw amendments, and Full document for the expanded state.

For the seeded weighted edition, sign in as the Fractal Synapse operator and follow Read exact policy edition from Voting policy administration. The browser uses the desktop Chrome and Pixel 7 profiles. The desktop artwork has no unread notices and the mobile artwork has two. The fixture supplies those counts before opening the edition. Verify the saved shares, the Supplier disclosure, and the full policy text.

For Riverbend, use the authorized member after Delivery partners has been renamed. The exact reader keeps the original label. Use the desktop Chrome profile for both widths. Verify the exact citation, the policy operator’s sandbox link, and the applicant’s unavailable state.

All four states use 1440 × 868 and 390 × 854 viewports. The approved PNGs capture the full page, with the workspace XML Export menu in the shared header. Earlier policy artwork is available in Git history.

| State | Desktop | Mobile |
| --- | --- | --- |
| Founding consent policy with all disclosures closed | [Desktop](mockups/work/knowledge/founding-voting-policy/consent-desktop.png) | [Mobile](mockups/work/knowledge/founding-voting-policy/consent-mobile.png) |
| Employee voting details, bylaw amendments, and the saved text open | [Desktop](mockups/work/knowledge/founding-voting-policy/details-desktop.png) | [Mobile](mockups/work/knowledge/founding-voting-policy/details-mobile.png) |
| Seeded weighted policy showing the four saved chamber shares | [Desktop](mockups/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/index.png) | [Mobile](mockups/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/mobile.png) |
| Riverbend exact policy edition with the frozen Delivery partners label | [Desktop](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_2/policy-exact.png) | [Mobile](split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_2/policy-exact-mobile.png) |

## Strict single-stack checks

Use the [retained receipt fixture and its origin ports](local-development.md#verify-mockup-parity) for the first command. Run the three commands sequentially. The runner tears down each disposable stack before the next profile. Each comparison requires zero changed pixels.

```sh
TEAMSEED_AUDIT_RESTORE_DIR=/absolute/path/to/receipt-fixture \
  TEAMSEED_AUDIT_PORT=4321 TEAMSEED_AUDIT_IDENTITY_PORT=18081 \
  npm run audit -- founding-upgrade node tests/visual/founding-receipt.mts --policy-gate
TEAMSEED_POLICY_READER_GATE=1 npm run audit -- npx playwright test voting-policy.spec.ts --workers=1
npm run audit -- neutral-visual node tests/visual/scenarios/riverbend-policy-edition.mts
```

Use `npm run audit -- visual document-version` for the seeded weighted reader and Supplier onboarding edition scenarios. The retained founding and Riverbend readers use their separate profiles.

The December 14 strict runs matched all eight approved references with zero changed pixels. The retained founder run was `teamseed-audit-3171792`, the seeded weighted run was `teamseed-audit-3174881`, and the Riverbend run was `teamseed-audit-3178513`.

The seeded exact-edition rerun `teamseed-audit-3195789` also matched both weighted policy references after pinning the approved unread notice counts.
