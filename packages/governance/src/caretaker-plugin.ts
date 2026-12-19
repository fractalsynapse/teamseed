import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { pollTask } from '@fractalsynapse/treeseed/runtime/poll-task';
import { recordPendingCaretakerActivations } from './bylaw-caretaker.ts';

export default definePlugin({
  inject: ['publishingDatabase','teamseedInstallation','publishingDataAccess'],
  apply(ctx) {
    const { publishingDatabase: pool, teamseedInstallation: { workspaceId } } = ctx;
    ctx.effect(() => pollTask(() => recordPendingCaretakerActivations(ctx.publishingDataAccess, pool, workspaceId),
      (error?: unknown) => console.error('Caretaker activation could not be recorded.', error), 30_000));
  },
});
