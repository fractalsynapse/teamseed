import type { Context } from 'cordis';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { HistoricalKnowledgePolicy } from '@fractalsynapse/treeseed/xml/historical-workflow';
import type { Principal } from '../../../access/src/principal.ts';
import { scopedCapability } from '../../../access/src/authority.ts';
import { IdempotencyConflict } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { archiveLayout, readArchiveRecords } from './historical-graph.ts';
import { format } from './format.ts';
import { xmlApiBase } from './snapshots.ts';

function historicalKnowledgePolicy(ctx: Context): HistoricalKnowledgePolicy<Principal> & { workspaceId: string } {
  const { publishingDataAccess: data, teamseedConfig, teamseedInstallation } = ctx;
  const workspace = teamseedInstallation.workspaceId;
  return {
    workspaceId: workspace,
    format, origin: teamseedConfig.origin, base: xmlApiBase,
    authorize(actor, action) {
      const capability = action === 'read' ? 'knowledge:backup_read' : 'knowledge:backup_create';
      if (!scopedCapability(actor, capability, null)) throw new OperationProblem(403, 'not_authorized', 'Workspace backup authority is required.');
    },
    canRead: actor => scopedCapability(actor, 'knowledge:backup_read', null),
    unavailable: unavailableRecord,
    idempotencyConflict: message => new IdempotencyConflict(message),
    async records(db, workspace, logicalId) {
      return readArchiveRecords(data, db, await archiveLayout(data, db), workspace, logicalId);
    },
    publicTemplateSnapshots: data.xmlRestorations.publicTemplateSnapshots,
  };
}

export default definePlugin({
  provides: ['historicalKnowledgePolicy'],
  inject: ['teamseedConfig', 'teamseedInstallation', 'publishingDataAccess'],
  apply(ctx) { ctx.provide('historicalKnowledgePolicy', historicalKnowledgePolicy(ctx)); },
});
