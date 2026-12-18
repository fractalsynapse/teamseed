import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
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
  inject: ['teamseedPool','teamseedConfig','teamseedInstallation','publishingExportStorage','publishingDataAccess','publishingWorkflows'],
  async apply(ctx) {
    const backup = historicalBackups(ctx);
    ctx.provide('teamseedKnowledgeBackups', backup);
    ctx.effect(backup.watch);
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
