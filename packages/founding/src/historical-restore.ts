import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { OperationProblem } from '../../runtime/src/problem.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { inventory } from '../../knowledge/src/xml/historical-inventory.ts';
import type { ArchiveRow } from '../../knowledge/src/xml/historical-graph.ts';
import type { HistoricalFiles } from '../../knowledge/src/xml/historical-files.ts';
import { administratorChoices, invalidArchive, retainedRecipe, type HistoricalPayload } from '../../knowledge/src/xml/historical-import.ts';
import type { FoundingProof } from './proof.ts';

export type RestoreAction = {
  action: 'restore_workspace'; fileSha256: string; expectedSetupRevision: number;
  mode: 'recovery' | 'test_copy'; administratorId: string;
};

export async function assertEmptyDestination(db: PoolClient, workspace: string) {
  const { rows: [installation] } = await db.query<{ count: string }>('SELECT count(*)::text AS count FROM workspaces');
  if (installation.count !== '1') throw new OperationProblem(409, 'transition_conflict', 'Restore requires an empty single-workspace installation.');
  const durable = inventory.filter(table => !['workspaces', 'installation_founding'].includes(table.name));
  const { rows: [found] } = await db.query<{ exists: boolean }>(`SELECT (${durable.map(table =>
    `EXISTS (SELECT 1 FROM ${table.name}${table.name === 'identity_connections' ? " WHERE state<>'unconfigured'" :
      table.name === 'knowledge_xml_imports' ? ' WHERE receipt IS NOT NULL' : ''})`).join(' OR ')}) AS exists`);
  const { rowCount } = await db.query('SELECT 1 FROM installation_workspace WHERE workspace_id=$1', [workspace]);
  if (found.exists || !rowCount) throw new OperationProblem(409, 'transition_conflict', 'A restore needs a destination without existing workspace records.');
}

// Decode JSON columns in PostgreSQL before populating the typed row. This also preserves large JSON numbers.
function typedJson(columns: string[], structured: Set<string>, row: string) {
  return `json_build_object(${columns.flatMap(column => [`'${column}'`, structured.has(column)
    ? `(${row}->>'${column}')::json` : `${row}->'${column}'`]).join(',')})`;
}

async function insertRows(db: PoolClient, name: string, columns: string[], rows: ArchiveRow[], structured: Set<string>, overriding = false) {
  if (!rows.length) return;
  const list = columns.join(',');
  try {
    await db.query(`INSERT INTO ${name} (${list}) ${overriding ? 'OVERRIDING SYSTEM VALUE' : ''}
      SELECT ${columns.map(column => 'typed.' + column).join(',')} FROM json_array_elements($1::json) data
      CROSS JOIN LATERAL json_populate_record(NULL::${name},${typedJson(columns, structured, 'data')}) typed`, [JSON.stringify(rows)]);
  } catch (error) {
    if (error instanceof Error && 'code' in error && typeof error.code === 'string' && /^(22|23)/.test(error.code)) {
      const constraint = 'constraint' in error && typeof error.constraint === 'string' ? ` (${error.constraint})` : '';
      throw invalidArchive(`The archived ${name.replaceAll('_', ' ')} cannot be restored${constraint}.`);
    }
    throw error;
  }
}

export async function applyArchiveRows(db: PoolClient, workspace: string, archive: HistoricalPayload, proof: FoundingProof, config: LocalConfig) {
  const { rows: jsonColumns } = await db.query<{ table_name: string; column_name: string }>(`SELECT table_name,column_name
    FROM information_schema.columns WHERE table_schema='public' AND udt_name IN ('json','jsonb')`);
  const structured = (name: string) => new Set(jsonColumns.filter(column => column.table_name === name).map(column => column.column_name));
  const source = archive.tables.workspaces[0];
  const founding = archive.tables.installation_founding[0];
  await db.query('DELETE FROM identity_connections WHERE workspace_id=$1 AND state=\'unconfigured\'', [workspace]);
  const reader = source.public_reader_mode === 'external' && !config.externalReaderOrigin ? 'built_in' : source.public_reader_mode;
  await db.query('UPDATE workspaces SET name=$2,public_reader_mode=$3,revision=$4 WHERE id=$1',
    [workspace, source.name, reader, source.revision]);
  for (const table of inventory) {
    if (table.name === 'workspaces' || table.name === 'installation_founding') continue;
    let rows = (archive.tables[table.name] ?? []).map(row => table.columns.includes('workspace_id') ? { ...row, workspace_id: workspace } : row);
    let columns = table.columns;
    if (table.name === 'knowledge_xml_series') rows = rows.map(row => ({ ...row, head_id: null }));
    if (table.name === 'participant_identities' || table.name === 'membership_invitations') {
      columns = [...columns, 'restore_detached'];
      rows = rows.map(row => ({ ...row, restore_detached: 'true' }));
    }
    if (table.name === 'identity_connections') {
      columns = [...columns, 'credential_ref', 'client_id'];
      rows = rows.map(row => ({ ...row, credential_ref: 'restore-not-configured', client_id: 'restore-not-configured' }));
    }
    if (table.name === 'account_sign_in_changes') {
      columns = [...columns, 'session_digest', 'start_key', 'request_digest', 'provider_snapshot'];
      rows = rows.map(row => ({ ...row, session_digest: 'restore-detached', start_key: row.id,
        request_digest: 'restore-detached', provider_snapshot: 'restore-detached' }));
    }
    if (table.name === 'publications') {
      // The publication retains its original preview ID for provenance, with an expired inert FK parent.
      await insertRows(db, 'publication_previews', ['id','workspace_id','creator_id','preview','expires_at'],
        rows.map(row => ({ id: row.preview_id, workspace_id: workspace, creator_id: 'restored-history',
          preview: '{}', expires_at: '1970-01-01T00:00:00Z' })), new Set(['preview']));
    }
    if (table.name === 'voting_membership_periods') {
      await db.query('DELETE FROM voting_membership_periods WHERE membership_id IN (SELECT id FROM memberships WHERE workspace_id=$1)', [workspace]);
    }
    if (table.name === 'knowledge_xml_imports') {
      columns = [...columns, 'owner_digest', 'review', 'expires_at'];
      rows = rows.map(row => ({ ...row, owner_digest: 'restore-detached', review: '{}', expires_at: '1970-01-01T00:00:00Z' }));
    }
    await insertRows(db, table.name, columns, rows, structured(table.name), table.name === 'publications' || table.name === 'founding_draft_events');
  }
  const columns = inventory[1].columns.filter(column => column !== 'workspace_id');
  await db.query(`UPDATE installation_founding SET ${columns.map(column => `${column}=source.${column}`).join(',')},
    issuer=$3,subject=$4,credential_digest=NULL,credential_expires_at=NULL
    FROM json_populate_record(NULL::installation_founding,${typedJson(columns, structured('installation_founding'), '$2::json')}) source WHERE installation_founding.workspace_id=$1`,
  [workspace, JSON.stringify(founding), founding.state === 'completed' ? proof.issuer : null, founding.state === 'completed' ? proof.subject : null]);
  for (const series of archive.tables.knowledge_xml_series ?? []) {
    if (series.head_id) await db.query('UPDATE knowledge_xml_series SET head_id=$2 WHERE id=$1', [series.id, series.head_id]);
  }
}

export async function validateDestination(db: PoolClient, workspace: string, archive: HistoricalPayload, proof: FoundingProof, config: LocalConfig) {
  await assertEmptyDestination(db, workspace);
  await db.query('SAVEPOINT historical_review');
  try { await applyArchiveRows(db, workspace, archive, proof, config); }
  catch (error) {
    if (error instanceof OperationProblem) throw error;
    if (error instanceof Error && 'code' in error && typeof error.code === 'string' && /^(22|23)/.test(error.code)) {
      throw invalidArchive('The archive contains records that cannot be restored under the current database schema.');
    }
    throw error;
  } finally {
    await db.query('ROLLBACK TO SAVEPOINT historical_review');
    await db.query('RELEASE SAVEPOINT historical_review');
  }
}

export async function restoreArchive(db: PoolClient, workspace: string, archive: HistoricalPayload, files: HistoricalFiles,
  config: LocalConfig, proof: FoundingProof, importId: string, input: RestoreAction) {
  if (!administratorChoices(archive.tables).some(actor => actor.participantId === input.administratorId)) {
    throw invalidArchive('Choose a recorded workspace administrator to bind.');
  }
  await assertEmptyDestination(db, workspace);
  await applyArchiveRows(db, workspace, archive, proof, config);
  const identity = 'identity_' + randomUUID();
  await db.query(`INSERT INTO participant_identities(id,participant_id,provider,issuer,subject)
    VALUES($1,$2,'teamseed',$3,$4)`, [identity, input.administratorId, proof.issuer, proof.subject]);
  await db.query(`INSERT INTO bundled_verified_addresses(identity_id,workspace_id,email,verified_at)
    VALUES($1,$2,$3,clock_timestamp())`, [identity, workspace, proof.email]);
  await db.query(`INSERT INTO knowledge_xml_restoration(workspace_id,source_workspace_id,import_id,administrator_id,mode,identity_id)
    VALUES($1,$2,$3,$4,$5,$6)`, [workspace, archive.workspaceId, importId, input.administratorId, input.mode, identity]);

  // Restored generated numbers must not be reused on the next ordinary write.
  for (const [table, column] of [['publications', 'publication_sequence'], ['founding_draft_events', 'id']]) {
    const { rows: [row] } = await db.query<{ next: string; sequence: string }>(
      `SELECT (COALESCE(max(${column}),0)+1)::text AS next, pg_get_serial_sequence('${table}','${column}') AS sequence FROM ${table}`);
    if (!/^public\.[a-z_]+_seq$/.test(row.sequence) || !/^[1-9][0-9]*$/.test(row.next)) throw new Error('Restored sequence cannot be advanced.');
    await db.query(`ALTER SEQUENCE ${row.sequence} RESTART WITH ${row.next}`);
  }

  const recipes = new Map((archive.tables.knowledge_xml_backup_recipes ?? []).map(row => [row.snapshot_id, retainedRecipe(row)]));
  for (const row of archive.tables.knowledge_exports ?? []) {
    await files.install(row.id!, 'text/markdown', JSON.parse(row.receipt!).sha256);
  }
  for (const row of archive.tables.knowledge_xml_snapshots ?? []) {
    await files.install(row.id!, 'application/xml', row.sha256!, recipes.get(row.id));
  }
  const bytes = await files.install(archive.snapshotId, 'application/xml', archive.sha256, archive.recipe);
  await db.query(`INSERT INTO knowledge_xml_snapshots(id,workspace_id,series_id,snapshot_at,content_digest,sha256,bytes,counts,pins)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'[]')`, [archive.snapshotId, workspace, archive.seriesId, archive.asOf,
    archive.recipe.prefixDigest, archive.sha256, bytes, JSON.stringify(archive.counts)]);
  await db.query('INSERT INTO knowledge_xml_backup_recipes(snapshot_id,prefix_digest,blobs) VALUES($1,$2,$3)',
    [archive.snapshotId, archive.recipe.prefixDigest, JSON.stringify(archive.recipe.blobs)]);
  await db.query("UPDATE knowledge_xml_series SET head_id=$2 WHERE id=$1", [archive.seriesId, archive.snapshotId]);
  await db.query(`INSERT INTO knowledge_xml_backup_jobs(id,workspace_id,series_id,requested_at,state,started_at,snapshot_id)
    VALUES($1,$2,$3,$4,'ready',$5,$6)`, [archive.backupId, workspace, archive.seriesId, archive.requestedAt, archive.asOf, archive.snapshotId]);
  return { identity, administratorId: input.administratorId };
}
