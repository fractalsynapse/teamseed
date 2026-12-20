import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { PoolClient } from 'pg';
import { archiveTables, excludedTables, inventory, type ArchiveTable } from './historical-inventory.ts';
import { xmlKey } from './format.ts';
import { type ArchiveEdge as Edge, type ArchiveRows } from '@fractalsynapse/treeseed/xml/historical-validation';
import { inspectHistoricalGraph, readArchiveRecords as readGraph, type ArchiveLayout } from '@fractalsynapse/treeseed/xml/archive-graph';
export type { ArchiveRows };
export type ArchiveRow = Record<string, string | null>;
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

export function archiveLayout(publishing: Pick<PublishingDataAccess, 'archive'>, db: Pick<PoolClient, 'query'>) {
  return inspectHistoricalGraph(publishing, db, inventory, archiveTables, excludedTables, additionalEdges);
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

export function readArchiveRecords(publishing: Pick<PublishingDataAccess, 'archive' | 'readProjection'>,
  db: PoolClient, layout: ArchiveLayout, physical: string, logical: string) {
  return readGraph(publishing, db, layout, physical, logical, { inventory, logicalTargets,
    additionalLinks: (table, row, exists) => table.resource === 'edition' ? archiveDocumentLinks(row, exists) : [],
  });
}
