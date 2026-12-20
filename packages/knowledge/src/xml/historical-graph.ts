import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { PoolClient } from 'pg';
import { digestJson } from '../../../runtime/src/idempotency.ts';
import { archiveTables, excludedTables, inventory, type ArchiveTable } from './historical-inventory.ts';
import { xmlKey, type XmlRecord } from './format.ts';
import { archiveRelationName as relation, archiveRecordId as recordId, type ArchiveEdge as Edge, type ArchiveRows } from '@fractalsynapse/treeseed/xml/historical-validation';
export type { ArchiveRows };

export type ArchiveRow = Record<string, string | null>;
export type ArchiveLayout = { edges: Edge[] };
const safeName = /^[a-z_][a-z0-9_]*$/;

const additionalEdges: Edge[] = [
  { source: 'notice_reads', from: ['event_id'], target: 'work_events', to: ['id'], required: true },
  { source: 'governance_books', from: ['grant_id'], target: 'agent_grants', to: ['id'], required: true },
  { source: 'governance_editions', from: ['grant_id'], target: 'agent_grants', to: ['id'], required: true },
  { source: 'governance_adoptions', from: ['founding_source_id'], target: 'founding_ratifications', to: ['id'], required: true },
  { source: 'governance_adoptions', from: ['decision_id'], target: 'governance_decisions', to: ['id'], required: false },
  { source: 'proposals', from: ['ballot_id'], target: 'ballots', to: ['id'], required: false },
  { source: 'proposals', from: ['decision_id'], target: 'governance_decisions', to: ['id'], required: false },
  { source: 'ballots', from: ['decision_id'], target: 'governance_decisions', to: ['id'], required: false },
  { source: 'memberships', from: ['participant_id'], target: 'workspace_participants', to: ['id'], required: false },
  { source: 'authority_grants', from: ['participant_id'], target: 'workspace_participants', to: ['id'], required: false },
  { source: 'participant_identities', from: ['participant_id'], target: 'workspace_participants', to: ['id'], required: false },
  { source: 'knowledge_xml_templates', from: ['private_series_id'], target: 'knowledge_xml_series', to: ['id'], required: true },
  { source: 'knowledge_xml_templates', from: ['public_series_id'], target: 'knowledge_xml_series', to: ['id'], required: true },
];

export async function archiveLayout(publishing: Pick<PublishingDataAccess, 'archive'>, db: Pick<PoolClient, 'query'>): Promise<ArchiveLayout> {
  const rows = await publishing.archive.inspectArchiveSchema(db, inventory, excludedTables);
  const edges = rows.filter(edge => {
    const source = archiveTables.get(edge.source);
    const target = archiveTables.get(edge.target);
    return source && target && edge.from.every(column => source.columns.includes(column))
      && edge.to.every(column => target.columns.includes(column));
  }).map(edge => ({ ...edge, required: true }));
  for (const edge of additionalEdges) {
    if (!edges.some(other => other.source === edge.source && other.from.join() === edge.from.join())) edges.push(edge);
  }
  return { edges: edges.sort((a, b) => relation(a).localeCompare(relation(b), 'en')) };
}

const identity = (table: ArchiveTable, row: ArchiveRow) => xmlKey(table.name, recordId(table, row));

function scope(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: PoolClient, table: ArchiveTable, workspace: string) {
  if (table.name === 'workspaces') return { where: 't.id=$1', params: [workspace] };
  const predicates: string[] = [];
  const params: unknown[] = [];
  if (table.columns.includes('workspace_id')) { predicates.push('t.workspace_id=$1'); params.push(workspace); }
  if (table.name === 'knowledge_xml_imports') predicates.push('t.receipt IS NOT NULL');
  if (table.name === 'account_sign_in_changes') predicates.push("t.state='saved'");
  if (table.name === 'knowledge_xml_backup_jobs') predicates.push("t.state IN ('ready','failed')");
  if (table.name === 'knowledge_xml_snapshots') predicates.push(`NOT EXISTS (
    SELECT 1 FROM ${publishing.readProjection('xmlSeries')} s WHERE s.id=t.series_id AND s.profile='template' AND s.audience='public'
      AND NOT EXISTS (SELECT 1 FROM ${publishing.readProjection('xmlTemplateRelease')} r WHERE r.snapshot_id=t.id))`);
  return { where: predicates.length ? predicates.join(' AND ') : 'true', params };
}

function canonicalId(column: string, target: ArchiveTable, value: string | null, physical: string, logical: string) {
  return value === physical && (column === 'workspace_id' || (target.name === 'workspaces' && column === 'id')) ? logical : value;
}

function prose(row: ArchiveRow): string | undefined {
  if (row.overview_markdown !== undefined || row.body_markdown !== undefined || row.note !== undefined) {
    return row.overview_markdown ?? row.body_markdown ?? row.note ?? undefined;
  }
  if (row.content) {
    const value = JSON.parse(row.content);
    if (typeof value?.bodyMarkdown === 'string') return value.bodyMarkdown;
  }
  return undefined;
}

const documentTargets = { document: 'governance_books', measure: 'strategy_measures', project: 'progress_projects',
  decision: 'governance_decisions', observation: 'strategy_observations' } as const;
const logicalTargets = [...Object.values(documentTargets), 'governance_editions'];
export function archiveDocumentLinks(row: ArchiveRow, exists: (key: string) => boolean) {
  const relationTo = (relation: string, table: string, id: string) => {
    const target = xmlKey(table, id);
    return exists(target) ? [{ relation: safeName.test(relation) ? relation : 'related_record', target }] : [];
  };
  if (!row.content) return [];
  const stored = JSON.parse(row.content) as { links?: { relation: string; target: { type: keyof typeof documentTargets; id: string; versionId?: string } }[];
    measureTargets?: { measureId: string }[] };
  const outgoing = (stored.links ?? []).flatMap(({ relation, target }) => {
    const table = target.type === 'document' && target.versionId ? 'governance_editions' : documentTargets[target.type];
    return table ? relationTo(relation, table, target.versionId ?? target.id) : [];
  });
  for (const { measureId } of stored.measureTargets ?? []) outgoing.push(...relationTo('sets_target', 'strategy_measures', measureId));
  return outgoing;
}

export async function* readArchiveRecords(publishing: Pick<PublishingDataAccess, 'archive' | 'readProjection'>, db: PoolClient, layout: ArchiveLayout, physical: string, logical: string): AsyncGenerator<XmlRecord> {
  const known = new Set<string>();
  for (const name of logicalTargets) {
    for (const id of await publishing.archive.readArchiveIds(db, archiveTables.get(name)!)) known.add(xmlKey(name, id));
  }
  for (const table of inventory) {
    const edges = layout.edges.filter(edge => edge.source === table.name);
    const refs = edges.map(edge => ({ from: edge.from, to: edge.to, target: archiveTables.get(edge.target)! }));
    for await (const { data, targets } of publishing.archive.readArchiveTable(db, table, refs, scope(publishing, db, table, physical))) {
      const row = Object.fromEntries(table.columns.map(column => [column, canonicalId(column, table, data[column], physical, logical)]));
      const links = targets.flatMap((parts, index) => {
        if (!parts) return [];
        const edge = edges[index];
        const target = archiveTables.get(edge.target)!;
        const targetRow = Object.fromEntries(target.keys.map((column, i) => [column, canonicalId(column, target, parts[i], physical, logical)]));
        return [{ relation: relation(edge), target: identity(target, targetRow) }];
      });
      if (table.name === 'governance_editions') links.push(...archiveDocumentLinks(row, key => known.has(key)));
      yield { key: identity(table, row), kind: table.name, id: recordId(table, row), digest: digestJson(row),
        title: row.title || row.display_name || row.name || undefined, markdown: prose(row), links,
        fields: Object.entries(row).map(([name, value]) => ({ name, value })) };
    }
  }
}
