import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { inTransaction } from '../../../runtime/src/postgres.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { ArtifactStore } from '../artifacts.ts';
import { knowledgeXml, recordCounts, xmlRecords, xmlVersion, type XmlProfile, type XmlRecord } from './format.ts';

export type XmlScope = { mode: 'all_authorized' | 'selected_documents' | 'entire_workspace' | 'template' | 'public_shelves';
  documentIds?: string[]; shelves?: string[]; templateId?: string };
export type XmlSeries = {
  id: string; workspace_id: string; profile: XmlProfile; audience: 'authenticated' | 'public'; scope: XmlScope;
  owner_id: string | null; owner_kind: 'human' | 'agent' | null; head_id: string | null;
};
export type XmlPin = { documentId: string; versionId: string; publicationId?: string };
export type XmlGraph = { source: string; records: XmlRecord[]; pins: XmlPin[] };
export type XmlSnapshot = {
  id: string; workspace_id: string; series_id: string; snapshot_at: Date; content_digest: string; sha256: string;
  bytes: string | number; counts: ReturnType<typeof recordCounts>; pins: XmlPin[];
};

type Executor = Pick<PoolClient, 'query'>;
export const xmlId = (type: string) => `xml_${type}_${randomUUID()}`;
export function fileAddress(origin: URL, pathname: string, query?: URLSearchParams) {
  const url = new URL('/api/v1/knowledge-xml/' + pathname, origin);
  if (query) url.search = query.toString();
  return url.href;
}

export async function xmlTransaction<T>(pool: Pool, run: (db: PoolClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await inTransaction(pool, async db => {
        await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        return run(db);
      });
    } catch (error) {
      if (attempt === 2 || !(error instanceof Error) || !('code' in error) || error.code !== '40001') throw error;
    }
  }
}

export async function fetchSeries(db: Executor, workspace: string, id: string, forUpdate = false) {
  const { rows: [row] } = await db.query<XmlSeries>(
    'SELECT * FROM knowledge_xml_series WHERE workspace_id=$1 AND id=$2' + (forUpdate ? ' FOR UPDATE' : ''), [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function insertSeries(db: Executor, row: Omit<XmlSeries, 'head_id'>) {
  await db.query(`INSERT INTO knowledge_xml_series(id,workspace_id,profile,audience,scope,owner_id,owner_kind)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
  [row.id, row.workspace_id, row.profile, row.audience, row.scope, row.owner_id, row.owner_kind]);
}

export async function fetchSnapshot(db: Executor, workspace: string, id: string) {
  const { rows: [row] } = await db.query<XmlSnapshot>(
    'SELECT * FROM knowledge_xml_snapshots WHERE workspace_id=$1 AND id=$2', [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export function snapshotMetadata(series: XmlSeries, row: XmlSnapshot, origin: URL, exactXmlUrl?: string) {
  return { snapshotId: row.id, seriesId: row.series_id, profile: series.profile,
    formatVersion: xmlVersion, asOf: row.snapshot_at.toISOString(), sha256: row.sha256, bytes: Number(row.bytes),
    counts: row.counts, exactXmlUrl: exactXmlUrl ?? fileAddress(origin, `snapshots/${row.id}/file`) };
}

export function seriesMetadata(series: XmlSeries, row: XmlSnapshot | null, origin: URL, links?: { stable: string; exact?: string }) {
  return { seriesId: series.id, profile: series.profile, scope: series.scope, audience: series.audience,
    xmlUrl: links?.stable ?? fileAddress(origin, `series/${series.id}/file`),
    head: row ? snapshotMetadata(series, row, origin, links?.exact) : null };
}

export async function storeHead(db: Executor, artifacts: ArtifactStore, series: XmlSeries, graph: XmlGraph, cutoff: Date, advance = true) {
  const content = createHash('sha256').update(JSON.stringify([graph.source, graph.pins]));
  for (const chunk of xmlRecords(graph.records)) content.update(chunk);
  const digest = content.digest('hex');
  if (advance && series.head_id) {
    const head = await fetchSnapshot(db, series.workspace_id, series.head_id);
    if (head.content_digest === digest) return head;
  }

  const id = xmlId('snapshot');
  const counts = recordCounts(graph.records);
  let size = 0;
  function* body() {
    for (const chunk of knowledgeXml({ id, profile: series.profile, asOf: cutoff.toISOString() }, graph.source, graph.records)) {
      size += Buffer.byteLength(chunk);
      yield chunk;
    }
  }
  const sha256 = await artifacts.write(id, body());
  const { rows: [row] } = await db.query<XmlSnapshot>(`INSERT INTO knowledge_xml_snapshots
    (id,workspace_id,series_id,snapshot_at,content_digest,sha256,bytes,counts,pins)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb) RETURNING *`,
  [id, series.workspace_id, series.id, cutoff, digest, sha256, size, JSON.stringify(counts), JSON.stringify(graph.pins)]);
  if (advance) await db.query('UPDATE knowledge_xml_series SET head_id=$1 WHERE id=$2', [id, series.id]);
  return row;
}

export async function downloadSnapshot(artifacts: ArtifactStore, row: XmlSnapshot, attachment: boolean, validator: string | undefined) {
  const etag = `"${row.sha256}"`;
  const headers = {
    'Cache-Control': 'no-store', ETag: etag, 'Teamseed-Snapshot-Id': row.id, 'Teamseed-SHA256': row.sha256,
    'Teamseed-As-Of': row.snapshot_at.toISOString(),
  };
  if (validator?.split(',').some(value => value.trim().replace(/^W\//, '') === etag || value.trim() === '*')) {
    return new Response(null, { status: 304, headers });
  }
  const { stream, size } = await artifacts.download(row.id);
  return new Response(stream, { headers: { ...headers, 'Content-Type': 'application/xml; charset=utf-8',
    'Content-Disposition': `${attachment ? 'attachment' : 'inline'}; filename="teamseed-${row.id}.xml"`, 'Content-Length': String(size),
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
}
