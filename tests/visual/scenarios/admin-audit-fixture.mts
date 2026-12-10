import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { clearPublicationRecords, decisionId, documentId, pinNotices, slug, stageSupplierAdoption, version4 } from '../publication/supplier-publication-fixture.mts';

export const proposalId = 'proposal_audit_admin_fixture';
export const argumentId = 'arg_audit_supplier_capacity';
export const revisionId = 'argrev_audit_supplier_capacity_1';
export const argumentTitle = 'Check reviewer capacity first';
export const argumentBody = 'Verify that teams can support the proposed review timeline before adopting it.';
export const restoredEvent = 'evt_argument_restored_v4';
export const restrictedEvent = 'evt_argument_restricted_v4';
export { decisionId, documentId, slug, version4 };

export async function stageAudit(operator) {
  clearPublicationRecords();
  stageSupplierAdoption();
  sql(`
    BEGIN;
    UPDATE work_events SET workspace_id='visual_audit_other_workspace';
    UPDATE proposal_argument_moderation SET recorded_at='2026-10-01T12:00:00Z';
    UPDATE proposal_argument_thread_moderation SET recorded_at='2026-10-01T12:00:00Z';
    UPDATE governance_editions SET created_at='2026-12-03T18:40:00Z' WHERE id='${version4}';
    UPDATE governance_decisions SET decided_at='2026-12-15T22:10:00Z' WHERE id='${decisionId}';
    UPDATE proposals SET created_at='2026-12-03T18:40:00Z' WHERE id='${proposalId}';
    UPDATE proposal_candidates SET saved_at='2026-12-03T18:40:00Z',discussion_opened_at='2026-12-03T19:10:00Z' WHERE proposal_id='${proposalId}';
    INSERT INTO proposal_arguments(id,proposal_id,candidate_version_id,position,author_id,author_class,created_at)
    VALUES ('${argumentId}','${proposalId}','${version4}','oppose','supplier-delegate','supplier','2026-12-03T19:15:00Z');
    INSERT INTO proposal_argument_revisions(id,argument_id,revision,title,body_markdown,evidence,created_at)
    VALUES ('${revisionId}','${argumentId}',1,'${argumentTitle}','${argumentBody}','[]','2026-12-03T19:15:00Z');
    INSERT INTO proposal_argument_moderation(id,argument_id,argument_revision_id,actor_id,visibility,reason,recorded_at,previous_visibility) VALUES
      ('${restoredEvent}','${argumentId}','${revisionId}','governance-operator','visible',
        'The private application record is now access-controlled. The argument can be shared again.','2026-12-04T13:20:00Z','restricted'),
      ('${restrictedEvent}','${argumentId}','${revisionId}','governance-operator','restricted',
        'Supporting evidence links to a private application record.','2026-12-03T19:35:00Z','visible');

    INSERT INTO governance_books(id,workspace_id,document_type,title,visibility)
    SELECT 'doc_audit_release',workspace_id,'guide','Release recovery requirements','organization' FROM governance_books WHERE id='${documentId}';
    INSERT INTO governance_editions(id,document_id,number,author_id,created_at,content,participant_visible)
    SELECT fixture.version,'doc_audit_release',fixture.number,fixture.actor,'2026-12-03T18:00:00Z',
      jsonb_set(content,'{title}','"Release recovery requirements"'),true FROM governance_editions CROSS JOIN (VALUES
        ('ver_audit_release_1',1,'employee-author'),('ver_audit_release_2',2,'sponsored-drafter')) fixture(version,number,actor)
    WHERE id='ver_supplier_onboarding_3';
    INSERT INTO proposals(id,workspace_id,document_id,base_version_id,candidate_version_id,title,rationale,state,created_by)
    SELECT 'proposal_audit_release',workspace_id,id,'ver_audit_release_1','ver_audit_release_2','Release recovery requirements',
      'Prepare a recoverable software release.','in_review','employee-author' FROM governance_books WHERE id='doc_audit_release';
    INSERT INTO proposal_candidates(proposal_id,document_id,version_id,rationale,revision,actor_id,sponsor_id)
    VALUES ('proposal_audit_release','doc_audit_release','ver_audit_release_2','Prepare a recoverable software release.',1,'sponsored-drafter','employee-author');

    INSERT INTO authority_grants(id,workspace_id,participant_id,team_id,capabilities,issued_by,reason,revoked_at,revoked_by,revoke_reason)
    SELECT 'grant_audit_taylor',workspace_id,'platfolio-observer','team_operations',ARRAY['proposals:read_review','proposals:review'],
      'governance-operator','Review proposals for Operations.','2026-12-08T16:00:00Z','governance-operator','The review rotation ended.'
    FROM governance_books WHERE id='${documentId}';
    INSERT INTO identity_connections(id,workspace_id,provider,issuer,client_id,credential_ref,state)
    SELECT 'connection_platfolio',workspace_id,'platfolio','http://127.0.0.1:18087/realms/platfolio','teamseed','local-fixture','verified'
    FROM governance_books WHERE id='${documentId}' ON CONFLICT (workspace_id,provider) DO NOTHING;

    INSERT INTO work_events(id,workspace_id,event,target_kind,target_id,version_id,document_id,actor_id,sponsor_id,result,occurred_at)
    SELECT fixture.id,book.workspace_id,fixture.event,fixture.kind,fixture.target,fixture.version,fixture.document,
      fixture.actor,fixture.sponsor,fixture.result,fixture.recorded::timestamptz
    FROM governance_books book CROSS JOIN (VALUES
      ('evt_decision_v4','ballot.finalized','decision','${decisionId}','${version4}','${documentId}','governance-operator',NULL,'adopted','2026-12-15T22:10:00Z'),
      ('evt_authority_taylor','authority_grant.revoked','authority_grant','grant_audit_taylor',NULL,NULL,'governance-operator',NULL,'revoked','2026-12-08T16:00:00Z'),
      ('evt_platfolio_validated','identity_connection.checked','identity_connection','connection_platfolio',NULL,NULL,'governance-operator',NULL,'verified','2026-12-04T13:50:00Z'),
      ('evt_release_draft','proposal.candidate_saved','proposal','proposal_audit_release','ver_audit_release_2','doc_audit_release','sponsored-drafter','employee-author','draft','2026-12-03T19:20:00Z'),
      ('evt_handoff_review','proposal.review_stage_changed','proposal','${proposalId}','${version4}','${documentId}','employee-author',NULL,'in_review','2026-12-03T18:46:00Z'),
      ('evt_handoff_save','proposal.candidate_saved','proposal','${proposalId}','${version4}','${documentId}','sponsored-drafter','employee-author','draft','2026-12-03T18:40:00Z')
    ) fixture(id,event,kind,target,version,document,actor,sponsor,result,recorded)
    WHERE book.id='${documentId}';
    COMMIT;
  `);
  const published = await withReferenceTime('2026-12-18T15:00:00Z', async () => {
    const preview = await operator.write('createPublicationPreview',{source:{kind:'document',documentId,versionId:version4},slug},{},201);
    return operator.write('publishEdition',{digest:preview.digest},{previewId:preview.id},201);
  });
  expect(published.edition.editionNumber).toBe(4);
  pinNotices();
  sql("UPDATE work_events SET occurred_at='2026-11-01T12:00:00Z' WHERE starts_with(id,'visual_notice_count_');");
  return published;
}

export function arrangeModerationFor(state) {
  const restored = state === 'history' ? '2026-12-04T13:20:00Z' : '2026-12-03T19:00:00Z';
  const restricted = state === 'history' ? '2026-12-03T19:35:00Z' : '2026-12-03T18:55:00Z';
  sql(`UPDATE proposal_argument_moderation SET recorded_at=CASE WHEN id='${restoredEvent}' THEN '${restored}'::timestamptz ELSE '${restricted}'::timestamptz END
    WHERE id IN ('${restoredEvent}','${restrictedEvent}');`);
}
