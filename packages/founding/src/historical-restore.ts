import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { recordDocumentAuthority, recordEditionEvidence, recordEffectiveEvidence } from '../../knowledge/src/edition-evidence.ts';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { OperationProblem } from '../../runtime/src/problem.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { archiveTables, inventory } from '../../knowledge/src/xml/historical-inventory.ts';
import type { ArchiveRow } from '../../knowledge/src/xml/historical-graph.ts';
import type { HistoricalFiles } from '@fractalsynapse/treeseed/xml/archive-files';
import { administratorChoices, invalidArchive, retainedRecipe, type HistoricalPayload } from '../../knowledge/src/xml/historical-import.ts';
import type { FoundingProof } from './proof.ts';

export type RestoreAction = {
  action: 'restore_workspace'; fileSha256: string; expectedSetupRevision: number;
  mode: 'recovery' | 'test_copy'; administratorId: string;
};

export async function assertEmptyDestination(publishing: Pick<PublishingDataAccess, 'archive' | 'workspaces' | 'xml'>, db: PoolClient, workspace: string) {
  if (await publishing.workspaces.countWorkspaces(db) !== '1') {
    throw new OperationProblem(409, 'transition_conflict', 'Restore requires an empty single-workspace installation.');
  }
  const durable = inventory.filter(table => !['workspaces', 'installation_founding'].includes(table.name));
  const found = await publishing.archive.archiveHasRows(db, durable.map(table => ({
    ...table, predicate: table.name === 'identity_connections' ? 'configured' : table.name === 'knowledge_xml_imports' ? 'recorded' : undefined,
  })));
  const installed = await publishing.workspaces.installedWorkspace(db);
  if (found || installed?.id !== workspace) throw new OperationProblem(409, 'transition_conflict', 'A restore needs a destination without existing workspace records.');
}

async function restoreRecords(name: string, write: () => Promise<void>) {
  try {
    await write();
  } catch (error) {
    if (error instanceof Error && 'code' in error && typeof error.code === 'string' && /^(22|23)/.test(error.code)) {
      const constraint = 'constraint' in error && typeof error.constraint === 'string' ? ` (${error.constraint})` : '';
      throw invalidArchive(`The archived ${name.replaceAll('_', ' ')} cannot be restored${constraint}.`);
    }
    throw error;
  }
}

export async function applyArchiveRows(publishing: Pick<PublishingDataAccess, 'archive' | 'workspaces' | 'xml'>, db: PoolClient, workspace: string, archive: HistoricalPayload, proof: FoundingProof, config: LocalConfig) {
  const jsonColumns = await publishing.archive.readArchiveJsonColumns(db, inventory);
  const structured = (name: string) => new Set(jsonColumns.filter(column => column.table_name === name).map(column => column.column_name));
  const source = archive.tables.workspaces[0];
  const founding = archive.tables.installation_founding[0];
  await db.query('DELETE FROM identity_connections WHERE workspace_id=$1 AND state=\'unconfigured\'', [workspace]);
  const reader = source.public_reader_mode === 'external' && !config.externalReaderOrigin ? 'built_in' : source.public_reader_mode;
  await publishing.workspaces.restoreWorkspace(db, workspace, source.name, reader, source.revision);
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
      await restoreRecords('publication_previews', () =>
        publishing.archive.stageRestoredPublicationPreviews(db, workspace, rows.map(row => row.preview_id)));
    }
    if (table.name === 'voting_membership_periods') {
      await db.query('DELETE FROM voting_membership_periods WHERE membership_id IN (SELECT id FROM memberships WHERE workspace_id=$1)', [workspace]);
    }
    if (table.name === 'knowledge_xml_imports') {
      columns = [...columns, 'owner_digest', 'review', 'expires_at'];
      rows = rows.map(row => ({ ...row, owner_digest: 'restore-detached', review: '{}', expires_at: '1970-01-01T00:00:00Z' }));
    }
    const fields = columns.filter(column => !table.supplement?.fields.includes(column));
    await restoreRecords(table.name, async () => {
      await publishing.archive.insertArchiveRows(db, table, fields, rows, structured(table.name),
        table.name === 'publications' || table.name === 'founding_draft_events');
      for (const row of rows) {
        if (table.resource === 'document') await recordDocumentAuthority(db, row.id!, row.grant_id ?? undefined, row.sponsor_id ?? undefined);
        if (table.resource === 'edition') await recordEditionEvidence(db, row.id!, {
          grant: row.grant_id, sponsor: row.sponsor_id, chamberLabels: row.chamber_labels ? JSON.parse(row.chamber_labels) : null,
        });
        if (table.resource === 'effectiveEdition') {
          if (row.decision_id) await recordEffectiveEvidence(db, row.version_id!, { decisionId: row.decision_id });
          else if (row.founding_source_id) await recordEffectiveEvidence(db, row.version_id!, { ratificationId: row.founding_source_id });
        }
      }
    });
  }
  const columns = inventory[1].columns.filter(column => column !== 'workspace_id');
  await db.query(`UPDATE installation_founding SET ${columns.map(column => `${column}=source.${column}`).join(',')},
    issuer=$3,subject=$4,credential_digest=NULL,credential_expires_at=NULL
    FROM json_populate_record(NULL::installation_founding,${publishing.archive.archivedJson(columns, structured('installation_founding'), '$2::json')}) source WHERE installation_founding.workspace_id=$1`,
  [workspace, JSON.stringify(founding), founding.state === 'completed' ? proof.issuer : null, founding.state === 'completed' ? proof.subject : null]);
  for (const series of archive.tables.knowledge_xml_series ?? []) {
    if (series.head_id) await publishing.xml.setSnapshotHead(db, series.id!, series.head_id);
  }
}

export async function validateDestination(publishing: Pick<PublishingDataAccess, 'archive' | 'workspaces' | 'xml'>, db: PoolClient, workspace: string, archive: HistoricalPayload, proof: FoundingProof, config: LocalConfig) {
  await assertEmptyDestination(publishing, db, workspace);
  await db.query('SAVEPOINT historical_review');
  try { await applyArchiveRows(publishing, db, workspace, archive, proof, config); }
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

export async function restoreArchive(publishing: Pick<PublishingDataAccess, 'archive' | 'workspaces' | 'xml'>, db: PoolClient, workspace: string, archive: HistoricalPayload, files: HistoricalFiles,
  config: LocalConfig, proof: FoundingProof, importId: string, input: RestoreAction) {
  if (!administratorChoices(archive.tables).some(actor => actor.participantId === input.administratorId)) {
    throw invalidArchive('Choose a recorded workspace administrator to bind.');
  }
  await assertEmptyDestination(publishing, db, workspace);
  await applyArchiveRows(publishing, db, workspace, archive, proof, config);
  const identity = 'identity_' + randomUUID();
  await db.query(`INSERT INTO participant_identities(id,participant_id,provider,issuer,subject)
    VALUES($1,$2,'teamseed',$3,$4)`, [identity, input.administratorId, proof.issuer, proof.subject]);
  await db.query(`INSERT INTO bundled_verified_addresses(identity_id,workspace_id,email,verified_at)
    VALUES($1,$2,$3,clock_timestamp())`, [identity, workspace, proof.email]);
  await db.query(`INSERT INTO knowledge_xml_restoration(workspace_id,source_workspace_id,import_id,administrator_id,mode,identity_id)
    VALUES($1,$2,$3,$4,$5,$6)`, [workspace, archive.workspaceId, importId, input.administratorId, input.mode, identity]);

  // Restored generated numbers must not be reused on the next ordinary write.
  for (const [table, column] of [['publications', 'publication_sequence'], ['founding_draft_events', 'id']]) {
    await publishing.archive.advanceArchiveSequence(db, archiveTables.get(table)!, column);
  }

  const recipes = new Map((archive.tables.knowledge_xml_backup_recipes ?? []).map(row => [row.snapshot_id, retainedRecipe(row)]));
  for (const row of archive.tables.knowledge_exports ?? []) {
    await files.install(row.id!, 'text/markdown', JSON.parse(row.receipt!).sha256);
  }
  for (const row of archive.tables.knowledge_xml_snapshots ?? []) {
    await files.install(row.id!, 'application/xml', row.sha256!, recipes.get(row.id));
  }
  const bytes = await files.install(archive.snapshotId, 'application/xml', archive.sha256, archive.recipe);
  await publishing.xml.insertSnapshot(db, { id: archive.snapshotId, workspace_id: workspace, series_id: archive.seriesId,
    snapshot_at: new Date(archive.asOf), content_digest: archive.recipe.prefixDigest, sha256: archive.sha256, bytes,
    counts: archive.counts, pins: [] });
  await db.query('INSERT INTO knowledge_xml_backup_recipes(snapshot_id,prefix_digest,blobs) VALUES($1,$2,$3)',
    [archive.snapshotId, archive.recipe.prefixDigest, JSON.stringify(archive.recipe.blobs)]);
  await publishing.xml.setSnapshotHead(db, archive.seriesId, archive.snapshotId);
  await db.query(`INSERT INTO knowledge_xml_backup_jobs(id,workspace_id,series_id,requested_at,state,started_at,snapshot_id)
    VALUES($1,$2,$3,$4,'ready',$5,$6)`, [archive.backupId, workspace, archive.seriesId, archive.requestedAt, archive.asOf, archive.snapshotId]);
  return { identity, administratorId: input.administratorId };
}
