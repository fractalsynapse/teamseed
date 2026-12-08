# P6 contract review · Cooperative voting and ballot previews

The maintainer approved exact revision `350c75cd13155f97cb068262dfdbb0e2fd5c0fd4` on December 5, 2026. The three contracts are locked at `0.6.0-draft`. The vote on an amendment to the cooperative’s single voting policy uses the policy edition already in force. Once adopted and effective, the amendment applies to new ballots. Scheduled, open, and historical ballots retain the exact policy they pinned when scheduled or opened. [Current approval record](contract-lock.json) · [Voting policy workflow](workflows.md#configure-an-identity-connection-or-amend-the-voting-policy)

| Workflow | Contract change | What to verify |
| --- | --- | --- |
| Amend the cooperative’s voting policy | **Voting policy** lists authorized editions of the designated document and opens its ordinary revision workflow. An unrelated policy document or candidate cannot govern a ballot. | Draft an amendment from 60% to 65%, run its separate sample evaluation, and show that the amendment’s own ballot still uses 60%. A ballot scheduled after the amendment takes effect uses 65%. [Voting policy mockups](mockups/README.md#voting-policy) |
| Prepare a supplier onboarding ballot | Add browser-only `previewBallot` to **Review proposal**. It returns the exact candidate and governing base, the one policy in force, and aggregate counts and weight by class from current verified records. The existing `openBallot` still requires the expected policy ID. | Show projected eligibility, then simulate an intervening policy change. The previous confirmation conflicts. Reopen preparation and confirm under the new policy. An unauthorized caller receives no electorate preview. [Desktop preparation](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/prepare-ballot.png) · [Mobile preparation](mockups/work/governance/proposals/pr_supplier_onboarding_v4/review/prepare-ballot-mobile.png) |
| Manage the scheduled or open ballot | The existing `getBallot` can include the projected or frozen aggregate for authorized managers. The policy is pinned at scheduling. Eligibility and weights freeze at `opensAt`, even if processing runs later. | Change an eligible representation before and after the opening instant. Check the snapshot against eligibility at opening, then verify the same frozen aggregate later. Member views show the caller’s own capacities and receipts. [Scheduled and open ballot mockups](mockups/README.md#ballot-management) |
| Review and finalize the result | The existing `getBallot` can include the exact outcome and class tallies for an authorized finalizer after voting closes. The existing `finalizeBallot` verifies the pinned candidate and policy and records the decision. | The reviewed tally and final decision agree. An ordinary participant cannot read the preview, and sandbox finalization creates no adoption. The decision and its exact citation remain available to authorized readers through HTTP and MCP. [Finalization mockups](mockups/README.md#ballot-management) |

The preview and optional ballot fields carry aggregates only. They publish no roster or individual vote and perform no writes. Existing member responses, routes, tools, resources, and command inputs keep their shapes. Eligible weights and tally results use the locked exact-decimal rules. [Tally rules](openapi.yaml) · [PostgreSQL 18 numeric types](https://www.postgresql.org/docs/18/datatype-numeric.html) · [PostgreSQL 18 transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html)

The draft adds one operator-only HTTP read and one existing-page binding. It lists the new operation as browser-only in MCP. Binding operation still requires authorized voting policy and identity mappings.

The contract loader verified 55 routes, 106 HTTP operations, 26 MCP tools, and four resource templates. Schema checks compiled all OpenAPI and MCP tool schemas, accepted a provisional electorate, and rejected a missing candidate, an unexpected roster, and an invalid finalization outcome. Live acceptance follows implementation.

| File | SHA-256 |
| --- | --- |
| `docs/sitemap.yaml` | `a2ac3f729f1d5d267f29f4ebbecc14d0dbe111d95b84330d704139f177524be2` |
| `docs/openapi.yaml` | `81481fdf41759460e1994488bd239f29f0c4d2ad485da1a45406dff1c70282a3` |
| `docs/mcp.yaml` | `6c3904ee02df2a88b50b16e0cfa39dec842c1fc1a60ec4cd85825d377a560488` |
