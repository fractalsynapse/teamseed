import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { digestJson } from '../../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import { xmlHeader, xmlKey, xmlRecords, type XmlField, type XmlRecord } from './format.ts';
import type { HistoricalFile } from './read-template.ts';
import { archiveDocumentLinks, archiveKey, archiveLayout, idPattern, recordId, relation, shaPattern, validateArchiveGraph,
  type ArchiveLayout, type ArchiveRows, type ArchiveRow } from './historical-graph.ts';
import { archiveTables } from './historical-inventory.ts';
import { validBlobRef, type BackupRecipe, type BlobRef, type HistoricalFiles } from '@fractalsynapse/treeseed/xml/archive-files';

export type HistoricalPayload = {
  backupId: string; seriesId: string; snapshotId: string; workspaceId: string;
  requestedAt: string; asOf: string; sha256: string; counts: { kind: string; count: number }[];
  tables: Record<string, ArchiveRow[]>; recipe: BackupRecipe;
};
export const invalidArchive = (message = 'The Historical knowledge file has an invalid or incomplete record graph.') =>
  new OperationProblem(422, 'invalid_input', message);

function fieldValue(field: HistoricalFile['records'][number]) {
  if (field.props.encoding === 'text') return field.text;
  if (field.props.encoding === 'json' && field.text === 'null') return null;
  if (field.props.encoding === 'utf8-base64') {
    const bytes = blobBytes(field.text);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  throw invalidArchive();
}

function blobBytes(encoded: string) {
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded) throw invalidArchive('An artifact uses invalid base64 encoding.');
  return bytes;
}

function xmlParts(file: HistoricalFile, layout: ArchiveLayout) {
  const tables: ArchiveRows = new Map();
  const archive = file.records[0];
  const counts = new Map<string, number>();
  const xml: XmlRecord[] = file.records.map(part => {
    const { kind, id, key, digest } = part.props;
    const fields: XmlField[] = [];
    const links: NonNullable<XmlRecord['links']> = [];
    let title: string | undefined;
    let markdown: string | undefined;
    for (const child of part.children) {
      if (child.name === 'field') fields.push({ name: child.props.name, value: fieldValue(child) });
      else if (child.name === 'link' && child.props.ordinal === undefined) links.push({ relation: child.props.relation, target: child.props.target });
      else if (child.name === 'title') title = child.text;
      else if (child.name === 'markdown') markdown = child.text;
      else throw invalidArchive();
    }
    if (part.props.ordinal !== undefined) throw invalidArchive();
    if (part !== archive) {
      const table = archiveTables.get(kind);
      const row = Object.fromEntries(fields.map(field => [field.name, field.value])) as ArchiveRow;
      if (!table || table.columns.length !== fields.length ||
        !table.columns.every((column, i) => fields[i]?.name === column) || digest !== digestJson(row)
        || table.keys.some(column => row[column] === null) || id !== recordId(table, row) || key !== archiveKey(kind, row)) throw invalidArchive();
      const entries = tables.get(kind) ?? [];
      entries.push(row);
      tables.set(kind, entries);
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      if (links.length) counts.set('relationship', (counts.get('relationship') ?? 0) + links.length);
    }
    return { key, kind, id, digest, fields, links, title, markdown };
  });

  if (!archive || archive.props.kind !== 'backup' || !idPattern.test(archive.props.id)
    || archive.props.key !== xmlKey('backup', archive.props.id)) throw invalidArchive();
  const root = Object.fromEntries(xml[0].fields!.map(field => [field.name, field.value])) as ArchiveRow;
  const workspaceId = root.workspace_id;
  const seriesId = root.series_id;
  if (xml[0].fields!.length !== 3 || !workspaceId || !idPattern.test(workspaceId) || !seriesId || !idPattern.test(seriesId)
    || !root.requested_at || !Number.isFinite(Date.parse(root.requested_at)) || !idPattern.test(file.snapshotId)
    || tables.get('workspaces')?.length !== 1 || tables.get('workspaces')![0].id !== workspaceId
    || tables.get('workspaces')![0].name !== file.source || tables.get('installation_founding')?.length !== 1
    || !['legacy', 'completed'].includes(tables.get('installation_founding')![0].state!)
    || [...tables.values()].some(rows => rows.some(row => row.workspace_id !== undefined && row.workspace_id !== workspaceId))) throw invalidArchive();
  const series = tables.get('knowledge_xml_series')?.find(row => row.profile === 'historical_knowledge');
  if (!series || series.id !== seriesId || series.audience !== 'authenticated' ||
    tables.get('knowledge_xml_series')?.filter(row => row.profile === 'historical_knowledge').length !== 1) throw invalidArchive();

  try { validateArchiveGraph(tables, layout); }
  catch (error) { throw invalidArchive(error instanceof Error ? error.message : undefined); }
  const byKey = new Map<string, ArchiveRow>();
  for (const [table, rows] of tables) for (const row of rows) byKey.set(archiveKey(table, row), row);
  const index = layout.edges.map(edge => ({ edge, ids: new Map((tables.get(edge.target) ?? []).map(row =>
    [JSON.stringify(edge.to.map(column => row[column])), archiveKey(edge.target, row)])) }));
  for (const record of xml.slice(1)) {
    const row = byKey.get(record.key)!;
    const expected = index.filter(({ edge }) => edge.source === record.kind).flatMap(({ edge, ids }) => {
      const target = ids.get(JSON.stringify(edge.from.map(column => row[column])));
      return target ? [{ relation: relation(edge), target }] : [];
    });
    if (record.kind === 'governance_editions') expected.push(...archiveDocumentLinks(row, key => byKey.has(key)));
    if (JSON.stringify(expected) !== JSON.stringify(record.links)) throw invalidArchive();
  }
  return { xml, tables, workspaceId, seriesId, backupId: archive.props.id, requestedAt: root.requested_at,
    counts: [...counts].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([kind, count]) => ({ kind, count })) };
}

function archivedRecipe(row: ArchiveRow): BackupRecipe {
  const blobs: unknown = JSON.parse(row.blobs ?? 'null');
  if (!row.prefix_digest || !shaPattern.test(row.prefix_digest) || !Array.isArray(blobs) || !blobs.every(validBlobRef)
    || new Set(blobs.map(ref => ref.sha256)).size !== blobs.length) throw invalidArchive();
  return { prefixDigest: row.prefix_digest, blobs };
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
  const { tables, xml, counts, backupId, requestedAt, seriesId, workspaceId } = xmlParts(file, layout);
  const rows = Object.fromEntries(tables);
  if (!administratorChoices(rows).length) throw invalidArchive('The backup has no recorded workspace administrator to bind.');
  const blobs: BlobRef[] = file.blobs.map(part => {
    const ref = { sha256: part.props.sha256, mediaType: part.props.mediaType };
    if (Object.keys(part.props).length !== 2 || !validBlobRef(ref)) throw invalidArchive();
    return ref;
  });
  const byDigest = new Set(blobs.map(blob => blob.sha256));
  if (byDigest.size !== blobs.length) throw invalidArchive();
  const recipes = new Map((rows.knowledge_xml_backup_recipes ?? []).map(row => [row.snapshot_id, archivedRecipe(row)]));
  const known = new Set<string>();
  function requireBlob(sha: string | null) {
    if (!sha || !byDigest.has(sha)) throw invalidArchive('A retained export artifact is missing.');
    known.add(sha);
  }
  for (const row of rows.knowledge_exports ?? []) requireBlob(JSON.parse(row.receipt!).sha256);
  for (const row of rows.knowledge_xml_snapshots ?? []) {
    if (!row.sha256 || !shaPattern.test(row.sha256)) throw invalidArchive();
    const recipe = recipes.get(row.id);
    if (!recipe) { requireBlob(row.sha256); continue; }
    requireBlob(recipe.prefixDigest);
    for (const ref of recipe.blobs) requireBlob(ref.sha256);
  }
  if (known.size !== blobs.length) throw invalidArchive('The archive contains an unreferenced artifact.');
  for (const [index, ref] of blobs.entries()) {
    const bytes = blobBytes(file.blobs[index].text);
    if (createHash('sha256').update(bytes).digest('hex') !== ref.sha256) throw invalidArchive('A retained artifact has an invalid checksum.');
    await files.storeContent([bytes]);
  }
  function* prefix() {
    yield* xmlHeader({ id: file.snapshotId, profile: 'historical_knowledge', asOf: file.asOf }, file.source);
    yield* xmlRecords(xml);
  }
  const recipe = { prefixDigest: await files.storeContent(prefix()), blobs };
  if (!await files.verify(recipe, file.sha256)) throw invalidArchive('The Historical knowledge file is not in the saved canonical format.');
  for (const row of rows.knowledge_xml_snapshots ?? []) {
    const prior = recipes.get(row.id);
    if (prior && !await files.verify(prior, row.sha256!)) throw invalidArchive('An earlier backup does not match its recorded checksum.');
  }
  return { backupId, seriesId, snapshotId: file.snapshotId, workspaceId, requestedAt, asOf: file.asOf, sha256: file.sha256, counts, tables: rows, recipe };
}

export function retainedRecipe(row: ArchiveRow | undefined) {
  return row ? archivedRecipe(row) : undefined;
}
