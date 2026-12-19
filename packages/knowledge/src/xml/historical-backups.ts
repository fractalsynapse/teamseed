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
    async describe(db) {
      const { rows: [installation] } = await db.query<{ name: string; logical_id: string; cutoff: Date; total: string }>(`
        SELECT w.name,COALESCE(r.source_workspace_id,w.id) AS logical_id,transaction_timestamp() AS cutoff,
          (SELECT count(*) FROM ${data.readProjection('workspace')} AS workspaces)::text AS total
        FROM ${data.readProjection('installation')} i JOIN ${data.readProjection('workspace')} w ON w.id=i.workspace_id
        LEFT JOIN knowledge_xml_restoration r ON r.workspace_id=w.id WHERE i.workspace_id=$1`, [workspace]);
      if (!installation || installation.total !== '1') throw new Error('Historical knowledge requires a single installed workspace.');
      const layout = await archiveLayout(data, db);
      return { name: installation.name, logicalId: installation.logical_id, cutoff: installation.cutoff,
        records: readArchiveRecords(data, db, layout, workspace, installation.logical_id) };
    },
    async publicTemplateSnapshots(db) {
      const { rows } = await db.query<{ snapshot_id: string }>('SELECT snapshot_id FROM knowledge_xml_template_releases');
      return rows.map(row => row.snapshot_id);
    },
  };
}

export default definePlugin({
  provides: ['historicalKnowledgePolicy'],
  inject: ['teamseedConfig', 'teamseedInstallation', 'publishingDataAccess'],
  apply(ctx) { ctx.provide('historicalKnowledgePolicy', historicalKnowledgePolicy(ctx)); },
});
