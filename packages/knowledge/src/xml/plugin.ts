import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { pollTask } from '../../../runtime/src/poll-task.ts';
import { historicalBackups } from './historical-backups.ts';
import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import type { Principal } from '../../../access/src/principal.ts';
import { participantOperation } from '../../../runtime/src/operations.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';

declare module 'cordis' {
  interface Context {
    teamseedKnowledgeBackups: ReturnType<typeof historicalBackups>;
  }
}

export default definePlugin({
  provides: ['teamseedKnowledgeBackups'],
  inject: ['teamseedPool','teamseedConfig','teamseedInstallation','publishingExportStorage','publishingDataAccess'],
  async apply(ctx) {
    const files = ctx.publishingExportStorage.archive;
    const backup = historicalBackups(ctx.publishingDataAccess, ctx.teamseedPool, ctx.teamseedInstallation.workspaceId, ctx.teamseedConfig.origin, files);
    ctx.provide('teamseedKnowledgeBackups', backup);
    ctx.effect(() => pollTask(backup.tick, () => console.error('The Historical knowledge worker could not run.')));
  },
  operations: defineOperations<Principal>()(ctx => {
    const backup = ctx.teamseedKnowledgeBackups;
    return { ctx, backup };
  }, {
      startKnowledgeXmlBackup: ({ backup }) => participantOperation(({ header }, actor, _key, channel) => {
          if (channel !== 'api') throw unavailableRecord();
          return backup.start(actor, String(header['Idempotency-Key']));
      }),
      getKnowledgeXmlBackup: ({ backup }) => participantOperation(({ path }, actor, _key, channel) => {
          if (channel !== 'api') throw unavailableRecord();
          return backup.status(actor, String(path.backupId));
      }),
    }),
});
