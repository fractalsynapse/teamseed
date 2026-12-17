import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { draftReviewPolicy } from './draft-review.ts';
import { readDraftProposalHandoff } from './draft-proposal-handoff.ts';
import type { AuthorizeDraftReview } from '../../knowledge/src/draft-review.ts';
import type { ReadDraftProposalHandoff } from '../../knowledge/src/draft-handoff.ts';

declare module 'cordis' {
  interface Context {
    teamseedDraftPolicy: { authorizeDraftReview: AuthorizeDraftReview; readDraftProposalHandoff: ReadDraftProposalHandoff };
  }
}

export default definePlugin({
  provides: ['teamseedDraftPolicy'],
  inject: ['publishingDataAccess'],
  apply(ctx) {
    ctx.provide('teamseedDraftPolicy', { authorizeDraftReview: draftReviewPolicy(ctx.publishingDataAccess), readDraftProposalHandoff });
  },
});
