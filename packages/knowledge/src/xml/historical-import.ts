import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { PoolClient } from 'pg';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import { format, type XmlField } from './format.ts';
import type { HistoricalFile } from './read-template.ts';
import { archiveDocumentLinks, archiveLayout, type ArchiveRow, type ArchiveRows } from './historical-graph.ts';
import { archiveTables } from './historical-inventory.ts';
import type { BackupRecipe, HistoricalFiles } from '@fractalsynapse/treeseed/xml/archive-files';
import { archivedRecipe, archiveIdentifierPattern as idPattern, readHistoricalRecords, retainHistoricalArchive } from '@fractalsynapse/treeseed/xml/historical-validation';

export type HistoricalPayload = {
  backupId: string; seriesId: string; snapshotId: string; workspaceId: string;
  requestedAt: string; asOf: string; sha256: string; counts: { kind: string; count: number }[];
  tables: Record<string, ArchiveRow[]>; recipe: BackupRecipe;
};
export const invalidArchive = (message = 'The Historical knowledge file has an invalid or incomplete record graph.') =>
  new OperationProblem(422, 'invalid_input', message);

function validateHeader(file: HistoricalFile, fields: XmlField[], tables: ArchiveRows) {
  const root = Object.fromEntries(fields.map(field => [field.name, field.value])) as ArchiveRow;
  const workspaceId = root.workspace_id;
  const seriesId = root.series_id;
  if (fields.length !== 3 || !workspaceId || !idPattern.test(workspaceId) || !seriesId || !idPattern.test(seriesId)
    || !root.requested_at || !Number.isFinite(Date.parse(root.requested_at)) || !idPattern.test(file.snapshotId)
    || tables.get('workspaces')?.length !== 1 || tables.get('workspaces')![0].id !== workspaceId
    || tables.get('workspaces')![0].name !== file.source || tables.get('installation_founding')?.length !== 1
    || !['legacy', 'completed'].includes(tables.get('installation_founding')![0].state!)
    || [...tables.values()].some(rows => rows.some(row => row.workspace_id !== undefined && row.workspace_id !== workspaceId))) throw invalidArchive();
  const series = tables.get('knowledge_xml_series')?.find(row => row.profile === 'historical_knowledge');
  if (!series || series.id !== seriesId || series.audience !== 'authenticated' ||
    tables.get('knowledge_xml_series')?.filter(row => row.profile === 'historical_knowledge').length !== 1) throw invalidArchive();

  return { workspaceId, seriesId, requestedAt: root.requested_at };
}

export function administratorChoices(tables: Record<string, ArchiveRow[]>) {
  const administrators = new Set((tables.authority_grants ?? []).filter(row =>
    row.team_id === null && row.revoked_at === null && /(?:^\{|,)authority:admin(?:,|\}$)/.test(row.capabilities ?? ''))
    .map(row => row.participant_id));
  return (tables.workspace_participants ?? []).flatMap(row => row.id && row.display_name && administrators.has(row.id)
    ? [{ participantId: row.id, name: row.display_name }] : []).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.participantId.localeCompare(b.participantId, 'en'));
}

export async function prepareHistoricalImport(publishing: Pick<PublishingDataAccess, 'archive'>, db: PoolClient, file: HistoricalFile, files: HistoricalFiles): Promise<HistoricalPayload> {
  const layout = await archiveLayout(publishing, db);
  const { tables, xml, header, counts, backupId } = readHistoricalRecords(file, {
    tables: archiveTables, edges: layout.edges, invalid: invalidArchive,
    validateHeader: (fields, records) => validateHeader(file, fields, records),
    additionalLinks: (kind, row, has) => kind === 'governance_editions' ? archiveDocumentLinks(row, has) : [],
  });
  const rows = Object.fromEntries(tables);
  if (!administratorChoices(rows).length) throw invalidArchive('The backup has no recorded workspace administrator to bind.');
  const recipe = await retainHistoricalArchive(file, format, xml, files, {
    recipes: rows.knowledge_xml_backup_recipes ?? [],
    snapshots: rows.knowledge_xml_snapshots ?? [],
    markdown: rows.knowledge_exports ?? [],
  }, invalidArchive);
  return { ...header, backupId, snapshotId: file.snapshotId, asOf: file.asOf, sha256: file.sha256, counts, tables: rows, recipe };
}

export function retainedRecipe(row: ArchiveRow | undefined) {
  return row ? archivedRecipe(row, invalidArchive) : undefined;
}
