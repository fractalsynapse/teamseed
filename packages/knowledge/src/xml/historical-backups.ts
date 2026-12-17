import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../../access/src/principal.ts';
import { scopedCapability } from '../../../access/src/authority.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { archiveLayout, readArchiveRecords } from './historical-graph.ts';
import { xmlHeader, xmlKey, xmlRecords, type XmlRecord } from './format.ts';
import { type BackupRecipe, type BlobRef, type HistoricalFiles } from '@fractalsynapse/treeseed/xml/archive-files';
import { fetchSeries, fetchSnapshot, insertSeries, seriesMetadata, snapshotMetadata, xmlId, xmlTransaction, type XmlSeries, type XmlSnapshot } from './snapshots.ts';

type Job = { id: string; workspace_id: string; series_id: string; state: 'queued' | 'creating' | 'ready' | 'failed';
  requested_at: Date; snapshot_id: string | null; problem: { code: string; message: string } | null };
type Query = Pick<Pool, 'query'>;
const failure = { code: 'unavailable', message: 'The backup could not be saved. Start a new backup to retry.' };

export function requireBackup(actor: Principal, capability: 'knowledge:backup_read' | 'knowledge:backup_create') {
  if (!scopedCapability(actor, capability, null)) throw new OperationProblem(403, 'not_authorized', 'Workspace backup authority is required.');
}

const existingSeries = (publishing: Pick<PublishingDataAccess, 'xml'>, db: Query, workspace: string) => publishing.xml.findSeriesByProfile(db, workspace, 'historical_knowledge');

export function historicalBackups(publishing: Pick<PublishingDataAccess, 'archive' | 'commitIntent' | 'exports' | 'readProjection' | 'xml'>, pool: Pool, workspace: string, origin: URL, files: HistoricalFiles) {
  async function head(actor: Principal, series: XmlSeries) {
    requireBackup(actor, 'knowledge:backup_read');
    if (series.audience !== 'authenticated' || series.profile !== 'historical_knowledge') throw unavailableRecord();
    return series.head_id ? fetchSnapshot(publishing, pool, workspace, series.head_id) : null;
  }
  async function status(actor: Principal, id: string, checkRead = true) {
    if (checkRead) requireBackup(actor, 'knowledge:backup_read');
    const { rows: [job] } = await pool.query<Job>('SELECT * FROM knowledge_xml_backup_jobs WHERE id=$1 AND workspace_id=$2', [id, workspace]);
    if (!job) throw unavailableRecord();
    const snapshot = job.snapshot_id && scopedCapability(actor, 'knowledge:backup_read', null) ? snapshotMetadata(await fetchSeries(publishing, pool, workspace, job.series_id),
      await fetchSnapshot(publishing, pool, workspace, job.snapshot_id), origin) : null;
    return { backupId: job.id, seriesId: job.series_id, requestedAt: job.requested_at.toISOString(), state: job.state, snapshot, problem: job.problem };
  }
  async function attachments(db: PoolClient) {
    const refs = new Map<string, BlobRef>();
    const legacy = await publishing.exports.listStoredMarkdownChecksums(db, workspace);
    for (const pack of legacy) refs.set(pack.sha, await files.retainDownload(pack.id, 'text/markdown', pack.sha));
    const { rows: saved } = await db.query<XmlSnapshot & { prefix_digest: string | null; blobs: BlobRef[] | null }>(`
      SELECT s.*,r.prefix_digest,r.blobs FROM ${publishing.readProjection('xmlSnapshot')} s
      JOIN ${publishing.readProjection('xmlSeries')} x ON x.id=s.series_id LEFT JOIN knowledge_xml_backup_recipes r ON r.snapshot_id=s.id
      WHERE s.workspace_id=$1 AND (x.audience<>'public' OR x.profile<>'template'
        OR EXISTS (SELECT 1 FROM knowledge_xml_template_releases p WHERE p.snapshot_id=s.id)) ORDER BY s.id`, [workspace]);
    for (const snapshot of saved) {
      if (snapshot.prefix_digest && snapshot.blobs) {
        refs.set(snapshot.prefix_digest, { sha256: snapshot.prefix_digest, mediaType: 'application/xml' });
        for (const blob of snapshot.blobs) if (!refs.has(blob.sha256)) refs.set(blob.sha256, blob);
      } else if (!refs.has(snapshot.sha256)) {
        refs.set(snapshot.sha256, await files.retainDownload(snapshot.id, 'application/xml', snapshot.sha256));
      }
    }
    return [...refs.values()].sort((a, b) => a.sha256.localeCompare(b.sha256, 'en'));
  }
  let lastCollection = 0;
  async function collectExpiredImports() {
    if (Date.now() - lastCollection < 60 * 60 * 1000) return;
    await inTransaction(pool, async db => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('historical-artifacts:' || $1))", [workspace]);
      await db.query("DELETE FROM knowledge_xml_imports WHERE workspace_id=$1 AND receipt IS NULL AND expires_at<clock_timestamp()", [workspace]);
      const { rows } = await db.query<BackupRecipe>(`SELECT r.prefix_digest AS "prefixDigest",r.blobs FROM knowledge_xml_backup_recipes r
        JOIN ${publishing.readProjection('xmlSnapshot')} s ON s.id=r.snapshot_id WHERE s.workspace_id=$1
        UNION ALL SELECT payload->'archive'->'recipe'->>'prefixDigest',payload->'archive'->'recipe'->'blobs'
        FROM knowledge_xml_imports WHERE workspace_id=$1 AND payload->>'profile'='historical_knowledge'`, [workspace]);
      const retained = new Set(rows.flatMap(recipe => [recipe.prefixDigest, ...recipe.blobs.map(blob => blob.sha256)]));
      await files.collect(retained, new Date(Date.now() - 24 * 60 * 60 * 1000));
    });
    lastCollection = Date.now();
  }

  async function generate(job: Job) {
    return xmlTransaction(publishing, pool, async db => {
      await db.query("SET LOCAL TIME ZONE 'UTC'");
      await db.query("SELECT pg_advisory_xact_lock(hashtext('historical-artifacts:' || $1))", [workspace]);
      const { rows: [installation] } = await db.query<{ id: string; name: string; logical_id: string; cutoff: Date; total: string }>(`
        SELECT w.id,w.name,COALESCE(r.source_workspace_id,w.id) AS logical_id,transaction_timestamp() AS cutoff,
          (SELECT count(*) FROM ${publishing.readProjection('workspace')} AS workspaces)::text AS total FROM ${publishing.readProjection('installation')} i JOIN ${publishing.readProjection('workspace')} w ON w.id=i.workspace_id
          LEFT JOIN knowledge_xml_restoration r ON r.workspace_id=w.id WHERE i.workspace_id=$1`, [workspace]);
      if (!installation || installation.total !== '1') throw new Error('Historical knowledge requires a single installed workspace.');
      const series = await fetchSeries(publishing, db, workspace, job.series_id, true);
      const layout = await archiveLayout(publishing, db);
      const id = xmlId('snapshot');
      const counts = new Map<string, number>();
      const archive: XmlRecord = { kind: 'backup', id: job.id, key: xmlKey('backup', job.id),
        fields: [{ name: 'series_id', value: job.series_id }, { name: 'requested_at', value: job.requested_at.toISOString() },
          { name: 'workspace_id', value: installation.logical_id }] };
      async function* prefix() {
        yield* xmlHeader({ id, profile: 'historical_knowledge', asOf: installation.cutoff.toISOString() }, installation.name);
        yield* xmlRecords([archive]);
        for await (const row of readArchiveRecords(publishing, db, layout, workspace, installation.logical_id)) {
          counts.set(row.kind, (counts.get(row.kind) ?? 0) + 1);
          if (row.links?.length) counts.set('relationship', (counts.get('relationship') ?? 0) + row.links.length);
          yield* xmlRecords([row]);
        }
      }
      const recipe: BackupRecipe = { prefixDigest: await files.storeContent(prefix()), blobs: await attachments(db) };
      const { sha256, bytes } = await files.writeBackup(id, recipe);
      await publishing.xml.insertSnapshot(db, { id, workspace_id: workspace, series_id: series.id, snapshot_at: installation.cutoff,
        content_digest: recipe.prefixDigest, sha256, bytes, pins: [],
        counts: [...counts].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([kind, count]) => ({ kind, count })) });
      await db.query('INSERT INTO knowledge_xml_backup_recipes(snapshot_id,prefix_digest,blobs) VALUES($1,$2,$3)', [id, recipe.prefixDigest, JSON.stringify(recipe.blobs)]);
      await publishing.xml.setSnapshotHead(db, series.id, id);
      await db.query("UPDATE knowledge_xml_backup_jobs SET state='ready',snapshot_id=$1 WHERE id=$2", [id, job.id]);
    });
  }
  return {
    head,
    status,
    async start(actor: Principal, key: string) {
      requireBackup(actor, 'knowledge:backup_create');
      const id = await commitIntent(publishing, pool, { operationId: 'startKnowledgeXmlBackup', workspaceId: workspace,
        actorId: actor.id, targetId: workspace, idempotencyKey: key, normalizedInput: {} }, {
        async authorize() { requireBackup(actor, 'knowledge:backup_create'); },
        async execute(db) {
          await db.query("SELECT pg_advisory_xact_lock(hashtext('backup-series:' || $1))", [workspace]);
          const existing = await existingSeries(publishing, db, workspace);
          const series = existing?.id ?? xmlId('series');
          if (!existing) await insertSeries(publishing, db, { id: series, workspace_id: workspace, profile: 'historical_knowledge',
            audience: 'authenticated', scope: { mode: 'entire_workspace' }, owner_id: null, owner_kind: null });
          const id = xmlId('backup');
          await db.query("INSERT INTO knowledge_xml_backup_jobs(id,workspace_id,series_id,state) VALUES($1,$2,$3,'queued')", [id, workspace, series]);
          return id;
        },
      });
      return status(actor, id, false);
    },
    async list(actor: Principal, cursor?: string) {
      requireBackup(actor, 'knowledge:backup_read');
      const series = await existingSeries(publishing, pool, workspace);
      const row = series && (!cursor || series.id > cursor) ? series : undefined;
      return { items: row ? [seriesMetadata(row, await head(actor, row), origin)] : [], nextCursor: null };
    },
    async history(actor: Principal, series: XmlSeries, cursor?: string) {
      requireBackup(actor, 'knowledge:backup_read');
      const after = cursor ? await fetchSnapshot(publishing, pool, workspace, cursor) : null;
      if (after && after.series_id !== series.id) throw unavailableRecord();
      const rows = await publishing.xml.listSnapshots(pool, workspace, series.id, cursor, 26);
      return { items: rows.slice(0, 25).map(row => snapshotMetadata(series, row, origin)), nextCursor: rows.length > 25 ? rows[24].id : null };
    },
    async tick() {
      const worker = await pool.connect();
      let locked = false;
      let dispose: Error | undefined;
      try {
        const { rows: [lock] } = await worker.query<{ held: boolean }>("SELECT pg_try_advisory_lock(hashtext('historical-worker:' || $1)) AS held", [workspace]);
        if (!lock.held) return;
        locked = true;
        const { rows: [job] } = await worker.query<Job>(`UPDATE knowledge_xml_backup_jobs SET state='creating',started_at=clock_timestamp()
          WHERE id=(SELECT id FROM knowledge_xml_backup_jobs WHERE workspace_id=$1 AND state IN ('creating','queued')
          ORDER BY (state='creating') DESC,requested_at,id LIMIT 1) RETURNING *`, [workspace]);
        if (!job) return collectExpiredImports();
        try { await generate(job); }
        catch (error) {
          console.error('Historical knowledge backup failed.', error instanceof Error ? error.message : 'Unknown cause.');
          await worker.query("UPDATE knowledge_xml_backup_jobs SET state='failed',problem=$2 WHERE id=$1", [job.id, failure]);
        }
      } finally {
        if (locked) try {
          await worker.query("SELECT pg_advisory_unlock(hashtext('historical-worker:' || $1))", [workspace]);
        } catch { dispose = new Error('The historical backup lock could not be released.'); }
        worker.release(dispose);
      }
    },
  };
}
