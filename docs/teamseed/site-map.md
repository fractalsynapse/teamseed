# Teamseed site map

[Design overview](README.md) · [Design language](design-language.md) · [HTTP and MCP contract](interface-contract.md)

The public site introduces Fractal Synapse and gives visitors a path to participate. The workspace gives members an entry point from their work, their chamber, or a decision. Both can link to published records. Workspace links additionally enforce record visibility and participant rights.

## Public

| Route | Page and next action |
| --- | --- |
| `/` | Fractal Synapse home. Explain the company and lead to **Get involved** or an official record. |
| `/what-we-do` | Products, services, and initiatives. Follow an offering or its related public objective. |
| `/purpose` | Purpose and public objectives. Follow the strategies and measures that have been published. |
| `/cooperative` | Explain ownership, the stakeholder classes, and how participation works. |
| `/cooperative/membership` | Learn about admission and enter the appropriate participation path. |
| `/record` | Browse published bylaws, strategies, decisions, and reports. |
| `/record/:slug` | Read the current public edition of a record. |
| `/record/:slug/versions/:versionId` | Cite an exact edition of a published document, where that edition remains available. |
| `/get-involved` | Choose a membership, customer, or supplier path and continue to sign-in where needed. |
| `/sign-in` | Continue with Platfolio or a Teamseed-managed account, then return to the requested page when authorized. |

## Workspace

| Route | Page and next action |
| --- | --- |
| `/work` | Open ballots you can cast, proposals to review, and assigned actions. |
| `/work/knowledge` | Search and filter authorized records by purpose, objective, bylaw, strategy, policy, guide, or report. Start a new document if authorized. |
| `/work/knowledge/:documentId` | Read the effective version, follow related records, or start a revision if permitted. |
| `/work/knowledge/:documentId/versions/:versionId` | Read a specific version and its adoption history. |
| `/work/governance/proposals` | Find drafts, open deliberations, proposals in voting, and decided proposals. |
| `/work/governance/proposals/:proposalId` | Review the candidate and its comparison, make a case for or against, and follow the link to the ballot or decision. |
| `/work/governance/ballots` | See open, upcoming, or closed ballots the participant may access. |
| `/work/governance/ballots/:ballotId` | Check eligibility and the voting rule, review the ballot, and submit a vote. |
| `/work/governance/decisions` | Look up an outcome by proposal, record, date, or effective status. |
| `/work/governance/decisions/:decisionId` | See the outcome, rule used, visible tally, and which version is effective when. |
| `/work/governance/chambers[/:chamberId]` | See chamber information and your own status. View rosters or other details where authorized. |
| `/work/progress/measures[/:measureId]` | Compare targets with observed results and open the related strategy. |
| `/work/progress/actions[/:actionId]` | Review assignments, update progress, and follow governing decisions. |
| `/work/account` | Review sign-in links, membership status, and the next step for pending access. |
| `/work/admin/:section` | Manage memberships, roles, voting policies, or publication within the administrator’s assigned authority. |

Brackets denote optional segments in this map. Workspace menus may show an area with an empty state when the member has access and there are no records yet. Account and membership status remain available after first sign-in. A return from sign-in to a private link checks access again. The guest view of an unpublished record returns a generic unavailable page.

## Cross-links and loading boundaries

- **Strategy to decision.** Its official page shows the governing objective, policies, measure and active proposal. The proposal pins the base and candidate versions. The decision links back to the proposal and identifies the adopted version and effective date.
- **Ballot to context.** The ballot opens the exact text members are voting on. A voter can return to the ballot after reading arguments or comparing versions. A receipt confirms that the ballot was accepted.
- **Public to workspace.** Participation calls to action land on the intended authorized page after sign-in. Public copies link only to public editions of related records. Public search uses those same editions.
- **Human and agent citations.** Immutable workspace version links and MCP resource URIs identify the same records. Access checks apply to both. The public path uses a publication’s slug and version, with its own visibility checks.

Astro can server-render the homepage, published pages, workspace document reads, and record navigation. The editor, comparison controls, argument entry, and ballot are candidates for client islands. Core document text and links stay readable before hydration. [Astro islands](https://docs.astro.build/en/concepts/islands/)
