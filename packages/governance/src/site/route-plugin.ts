import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  routes: [
    {id: 'proposal', pattern: '/work/governance/proposals/[proposalId]', entrypoint: './pages/work/governance/proposals/[proposalId]/index.astro'},
    {id: 'chamber', pattern: '/work/governance/chambers/[chamberId]', entrypoint: './pages/work/governance/chambers/[chamberId].astro'},
    {id: 'vote-receipt', pattern: '/work/governance/ballots/[ballotId]/receipts/[receiptId]', entrypoint: './pages/work/governance/ballots/[ballotId]/receipts/[receiptId].astro'},
    {id: 'governance', pattern: '/work/governance', entrypoint: './pages/work/governance/index.astro'},
    {id: 'chambers', pattern: '/work/governance/chambers', entrypoint: './pages/work/governance/chambers/index.astro'},
    {id: 'decision', pattern: '/work/governance/decisions/[decisionId]', entrypoint: './pages/work/governance/decisions/[decisionId].astro'},
    {id: 'proposal-review', pattern: '/work/governance/proposals/[proposalId]/review', entrypoint: './pages/work/governance/proposals/[proposalId]/review.astro'},
    {id: 'ballots', pattern: '/work/governance/ballots', entrypoint: './pages/work/governance/ballots/index.astro'},
    {id: 'decisions', pattern: '/work/governance/decisions', entrypoint: './pages/work/governance/decisions/index.astro'},
    {id: 'ballot', pattern: '/work/governance/ballots/[ballotId]', entrypoint: './pages/work/governance/ballots/[ballotId]/index.astro'},
    {id: 'proposals', pattern: '/work/governance/proposals', entrypoint: './pages/work/governance/proposals/index.astro'},
  ], apply() {} });
