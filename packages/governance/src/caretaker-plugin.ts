import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { pollTask } from '../../runtime/src/poll-task.ts';
import { recordPendingCaretakerActivations } from './bylaw-caretaker.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedInstallation','publishingDataAccess'],
  apply(ctx) {
    const { teamseedPool: pool, teamseedInstallation: { workspaceId } } = ctx;
    ctx.effect(() => pollTask(() => recordPendingCaretakerActivations(ctx.publishingDataAccess, pool, workspaceId),
      (error?: unknown) => console.error('Caretaker activation could not be recorded.', error), 30_000));
  },
});
