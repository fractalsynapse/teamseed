# Founding receipt redesign

Approved for the completed [Founding setup](design-index.md#founding-setup) page at `/setup`. The references use the Fractal Synapse founder view, the recorded four chambers, 21 bylaw links per chamber, three objectives, and the light palette. Approval reference text in the mockup is illustrative. The receipt in Teamseed continues to store the exact approval evidence.

| State and review interaction | Desktop | Mobile |
| --- | --- | --- |
| Receipt on arrival. Read Purpose Markdown, find an objective by title, and start with **Manage people & memberships**. | [Desktop](founding-receipt-refinements/receipt-desktop.png) | [Mobile](founding-receipt-refinements/receipt-mobile.png) |
| Customers expanded. Find the six recorded articles with every article collapsed. | [Desktop](founding-receipt-refinements/chamber-articles-desktop.png) | [Mobile](founding-receipt-refinements/chamber-articles-mobile.png) |
| Article II expanded within Customers. Open **§2.3 Customer patrons** and return to the same chamber and article. | [Desktop](founding-receipt-refinements/article-expanded-desktop.png) | [Mobile](founding-receipt-refinements/article-expanded-mobile.png) |

The earlier [combined Purpose and Objectives artwork](founding-receipt-mockups/archive/combined-purpose-objectives/) and the first expanded view that showed all clauses are design history. [First expanded desktop](founding-receipt-mockups/archive/chamber-expanded-desktop.png) · [First expanded mobile](founding-receipt-mockups/archive/chamber-expanded-mobile.png)

## Page and interaction

- Put the receipt title, recorded time, recorder, and membership action before the governing records. Keep **Invite a member** and **Open workspace** available when authorized.
- Give Founding bylaws, Voting policy, Purpose, Objectives, and Chambers separate panels. Put Objectives directly under Purpose. Render the full saved Purpose Markdown in its card. Offer **Read purpose** when the edition text is unavailable. Use the saved objective titles as exact edition links. Keep ratification or approval dates and exact edition links visible. Open each saved evidence statement in its own **Approval reference** disclosure.
- Put each chamber’s admission status and its linked-section disclosure on the same compact row. Each row starts collapsed. Expanding a chamber reveals its saved articles in document order. Each article opens independently from its titled row. The user can open more than one chamber or close them independently, using the keyboard or the full row on touch. A chamber with zero linked sections shows its status and an empty label without a disclosure.
- Keep **Manage chamber admissions** above the chamber rows. Opening a clause follows its existing exact edition and section link. Returning to the receipt should preserve the chamber, article, and reading position. On compact screens, stack the record panels and article groups without horizontal scrolling.

## Contract scope for implementation

The show and hide controls use the current `getInstallationSetup` receipt. Clause labels come from the existing authorized exact founding draft, and every link targets the section in the recorded edition. If the draft is unavailable, the links use numbered labels. The approved sitemap binds the receipt to the existing exact edition operation for the Purpose Markdown and objective titles. Each link uses the recorded path. If an edition is unavailable, the receipt preserves that link and uses its generic label. The receipt keeps its existing authorization and activation workflow. [Sitemap](sitemap.yaml#L281) · [OpenAPI](openapi.yaml#L1403)

## Mockup verification

Render the six receipt references with `node docs/founding-receipt-mockups/render.ts`. The PNGs use Chromium at 1440 × 868 and 390 × 854 CSS pixels, with full-page capture. The artwork check verifies the membership destination, nested collapsed states, the exact Customers link, keyboard focus, approval disclosures, and the help dialog. All six references are indexed under Founding setup. The earlier admissions receipt remains in the historical admissions review.

## Implementation evidence

Before the article disclosure update, the retained Fractal Synapse audit `teamseed-audit-907142` opened the People & memberships directory, verified the help and approval disclosures, and followed a bylaw link and returned with two chambers still open. It checked both widths, all 21 Customers links, and the absence of horizontal overflow. The four full-page images matched the reference dimensions and layout. The strict comparison reports 4,578 changed pixels in each desktop capture and 4,652 in each mobile capture. The numbered objective links account for 4,577 pixels in each image. The remaining differences are in the compact help glyph and one desktop link underline pixel. That comparison is retained as evidence for the prior layout.


The earlier retained audit `teamseed-audit-994806` verified keyboard and pointer disclosures, all 21 exact links, and restoration of both the chamber and article after following a section. At that revision, the Chambers panel matched all four disclosure images and the full-page comparisons still differed around the objective labels and small rendering details.

Before removing the redundant Purpose link, the retained audit `teamseed-audit-1108101` passed all six approved full-page comparisons with zero changed pixels. It read the saved Purpose Markdown and objective titles against their exact editions, opened an objective from the receipt, and checked the numbered fallback when one edition was unavailable. The browser also verified that the other titles and Purpose stayed readable, and that returning from a bylaw section restored the open chamber, article, and scroll position.

The fresh installation audit `teamseed-audit-1131151` recorded setup, opened the saved receipt at `/setup`, verified its contextual help and both cards, and confirmed that replay returns the same receipt. Its 28 setup references passed with 26 exact captures and two previously approved rendering exceptions.

The retained audit `teamseed-audit-1261122` verified the read-link fallback and matched all six references after the redundant link was removed from the full Purpose card. The [earlier artwork with the link](founding-receipt-mockups/archive/with-purpose-link/) is retained as design history.

The December 14 staging recovery kept the template chooser and Historical knowledge receipt separate from the founding receipt. The retained Draft 4 run `teamseed-audit-3085678` and the repeat `teamseed-audit-3090515` each matched all six approved receipt references exactly. The fresh-start run `teamseed-audit-3131088` selected **Start from scratch**, completed the saved setup, and reopened the receipt. It passed 26 setup references exactly and reproduced the two approved full-screen editor exceptions.

The XML regressions reopened a published template in a fresh installation and adopted its first regular decision. The Historical knowledge audit restored the saved graph and bytes in Recovery and Test copy modes and matched all 30 approved backup and restore references. The website relay passed its byte, checksum, withdrawal, and recovery checks.
