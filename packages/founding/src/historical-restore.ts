import type { HistoricalArchive } from '@fractalsynapse/treeseed/xml/historical-restore';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { recordDocumentAuthority, recordEditionEvidence, recordEffectiveEvidence } from '../../knowledge/src/edition-evidence.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { archiveTables, inventory } from '../../knowledge/src/xml/historical-inventory.ts';
import { administratorChoices, invalidArchive } from '../../knowledge/src/xml/historical-import.ts';
import type { FoundingProof } from './proof.ts';

export type RestoreAction = {
  action: 'restore_workspace'; fileSha256: string; expectedSetupRevision: number;
  mode: 'recovery' | 'test_copy'; administratorId: string;
};

type RestoreServices = Parameters<PublishingDataAccess['historicalWorkspaceRestore']>[0] & Pick<PublishingDataAccess, 'historicalWorkspaceRestore'>;

export function cooperativeRestore(publishing: RestoreServices, workspace: string, proof: FoundingProof, externalReader: boolean) {
  return publishing.historicalWorkspaceRestore(publishing, workspace, {
    inventory, externalReader,
    conflict: message => new OperationProblem(409, 'transition_conflict', message),
    invalid: invalidArchive,
    canBind: (archive: HistoricalArchive, administrator) => administratorChoices(archive.tables).some(actor => actor.participantId === administrator),
    handlesRelation: relation => relation.name === 'installation_founding',
    async prepareRelation(db, relation, data) {
      if (relation.name === 'membership_invitations') {
        return { ...data, columns: [...data.columns, 'restore_detached'], rows: data.rows.map(row => ({ ...row, restore_detached: 'true' })) };
      }
      if (relation.name === 'voting_membership_periods') {
        await db.query('DELETE FROM voting_membership_periods WHERE membership_id IN (SELECT id FROM memberships WHERE workspace_id=$1)', [workspace]);
      }
      return relation.name === 'founding_draft_events' ? { ...data, overriding: true } : data;
    },
    async recordEvidence(db, relation, rows) {
      for (const row of rows) {
        if (relation.resource === 'document') await recordDocumentAuthority(db, row.id!, row.grant_id ?? undefined, row.sponsor_id ?? undefined);
        if (relation.resource === 'edition') await recordEditionEvidence(db, row.id!, {
          grant: row.grant_id, sponsor: row.sponsor_id, chamberLabels: row.chamber_labels ? JSON.parse(row.chamber_labels) : null,
        });
        if (relation.resource === 'effectiveEdition') {
          if (row.decision_id) await recordEffectiveEvidence(db, row.version_id!, { decisionId: row.decision_id });
          else if (row.founding_source_id) await recordEffectiveEvidence(db, row.version_id!, { ratificationId: row.founding_source_id });
        }
      }
    },
    async finalizeRecords(db, archive, structured) {
      const founding = archive.tables.installation_founding[0];
      const columns = archiveTables.get('installation_founding')!.columns.filter(column => column !== 'workspace_id');
      await db.query(`UPDATE installation_founding SET ${columns.map(column => `${column}=source.${column}`).join(',')},
        issuer=$3,subject=$4,credential_digest=NULL,credential_expires_at=NULL
        FROM json_populate_record(NULL::installation_founding,${publishing.archive.archivedJson(columns, structured('installation_founding'), '$2::json')}) source WHERE installation_founding.workspace_id=$1`,
      [workspace, JSON.stringify(founding), founding.state === 'completed' ? proof.issuer : null, founding.state === 'completed' ? proof.subject : null]);
    },
    extensionSequences: [{ relation: archiveTables.get('founding_draft_events')!, column: 'id' }],
  });
}
