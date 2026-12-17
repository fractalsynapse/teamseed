import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import type { snapshotMetadata } from '../../packages/knowledge/src/xml/snapshots.ts';
import { sql } from '../visual/db.mts';
import { foundingAuditStack } from './founding-test-identity.mts';

export const historicalReference = {
  cutoff: '2026-12-13T15:30:00.000Z',
  retryCutoff: '2026-12-13T15:30:01.000Z',
  completedAt: '2026-12-14T13:00:00.000Z',
  seriesId: 'xml_series_8b36bb55-9c92-4c05-b683-a5aad133b212',
  firstSnapshotId: 'xml_snapshot_481c60d2-e347-4341-9b43-cce47bd59403',
  retrySnapshotId: 'xml_snapshot_481c60d2-e347-4341-9b43-cce47bd59404',
};

const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";

export function stageHistoricalSeries() {
  sql(`INSERT INTO knowledge_xml_series(id,workspace_id,profile,audience,scope)
    SELECT ${literal(historicalReference.seriesId)},workspace_id,'historical_knowledge','authenticated','{"mode":"entire_workspace"}'
    FROM installation_workspace;`);
}

export function pinBackupRequest(backupId: string) {
  sql(`UPDATE knowledge_xml_backup_jobs SET requested_at=${literal(historicalReference.cutoff)} WHERE id=${literal(backupId)};`);
}

export async function pinBackupSnapshot(context: BrowserContext, snapshot: ReturnType<typeof snapshotMetadata>,
  snapshotId: string, cutoff: string) {
  const original = await context.request.get(snapshot.exactXmlUrl);
  assert.equal(original.status(), 200);
  assert.equal(createHash('sha256').update(await original.body()).digest('hex'), snapshot.sha256);
  const previous = literal(snapshot.snapshotId);
  const pinned = literal(snapshotId);
  const recipe = sql(`SELECT json_build_object('prefixDigest',prefix_digest,'blobs',blobs)
    FROM knowledge_xml_backup_recipes WHERE snapshot_id=${previous};`);
  // Rewrite only the XML header in the disposable archive. Preserve every record and embedded blob.
  const result = JSON.parse(foundingAuditStack('exec', '-T', 'app', 'node', '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { readFile } from 'node:fs/promises';
    import { join } from 'node:path';
    import { historicalFiles } from './packages/knowledge/src/xml/historical-files.ts';
    const [recipeJson, oldId, oldCutoff, nextId, nextCutoff] = process.argv.slice(1);
    const recipe = JSON.parse(recipeJson);
    const folder = process.env.TREESEED_EXPORT_DIRECTORY;
    const files = await historicalFiles(folder);
    const prefix = await readFile(join(folder, recipe.prefixDigest + '.blob'), 'utf8');
    const oldHeader = 'snapshotId="' + oldId + '" asOf="' + oldCutoff + '"';
    assert.ok(prefix.slice(0, 512).includes(oldHeader));
    const nextHeader = 'snapshotId="' + nextId + '" asOf="' + nextCutoff + '"';
    const prefixDigest = await files.storeContent([prefix.replace(oldHeader, nextHeader)]);
    const nextRecipe = { ...recipe, prefixDigest };
    const saved = await files.writeBackup(nextId, nextRecipe);
    assert.ok(await files.verify(nextRecipe, saved.sha256));
    console.log(JSON.stringify({ ...saved, prefixDigest }));
  `, recipe, snapshot.snapshotId, snapshot.asOf, snapshotId, cutoff)) as { prefixDigest: string; sha256: string; bytes: number };
  sql(`BEGIN;
    INSERT INTO knowledge_xml_snapshots(id,workspace_id,series_id,snapshot_at,content_digest,sha256,bytes,counts,pins)
      SELECT ${pinned},workspace_id,series_id,${literal(cutoff)},${literal(result.prefixDigest)},${literal(result.sha256)},
        ${result.bytes},counts,pins FROM knowledge_xml_snapshots WHERE id=${previous};
    INSERT INTO knowledge_xml_backup_recipes(snapshot_id,prefix_digest,blobs)
      SELECT ${pinned},${literal(result.prefixDigest)},blobs FROM knowledge_xml_backup_recipes WHERE snapshot_id=${previous};
    UPDATE knowledge_xml_backup_jobs SET snapshot_id=${pinned} WHERE snapshot_id=${previous};
    UPDATE knowledge_xml_series SET head_id=${pinned} WHERE head_id=${previous};
    DELETE FROM knowledge_xml_backup_recipes WHERE snapshot_id=${previous};
    DELETE FROM knowledge_xml_snapshots WHERE id=${previous};
    COMMIT;`);
}
