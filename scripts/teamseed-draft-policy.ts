import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { authorizeDraftReview } from '../packages/governance/src/draft-review.ts';
import { readDraftProposalHandoff } from '../packages/governance/src/draft-proposal-handoff.ts';
import type { AuthorizeDraftReview } from '../packages/knowledge/src/draft-review.ts';
import type { ReadDraftProposalHandoff } from '../packages/knowledge/src/draft-handoff.ts';

declare module 'cordis' {
  interface Context {
    teamseedDraftPolicy: { authorizeDraftReview: AuthorizeDraftReview; readDraftProposalHandoff: ReadDraftProposalHandoff };
  }
}

export default definePlugin({
  mount(ctx) {
    ctx.provide('teamseedDraftPolicy', { authorizeDraftReview, readDraftProposalHandoff });
  },
});
