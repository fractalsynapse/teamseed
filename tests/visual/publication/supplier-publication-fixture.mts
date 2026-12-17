import { sql as fixture } from '../db.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';

export const documentId = 'doc_supplier_onboarding';
export const version3 = 'ver_supplier_onboarding_3';
export const version4 = 'ver_supplier_onboarding_4';
export const slug = 'supplier-onboarding';
export const decisionId = 'decision_audit_admin_fixture';
export const effectiveAt = '2026-12-18T14:00:00.000Z';

export function clearPublicationRecords() {
  fixture('TRUNCATE publication_audit, publications, publication_previews, publication_series RESTART IDENTITY;');
}

export function pinNotices() {
  clearUnreadFixture();
  showThreeUnread('governance-operator', documentId, version4);
}

export function stageSupplierAdoption() {
  fixture(`
    BEGIN;
    INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content,review_visible,participant_visible)
    SELECT '${version4}',document_id,4,id,'employee-author','2026-12-12T15:00:00Z',
      jsonb_set(jsonb_set(content,'{bodyMarkdown}',to_jsonb(replace(content->>'bodyMarkdown','15 business days','10 business days'))),
        '{measureTargets,0,target}', '"10"'::jsonb),true,true
    FROM document_editions WHERE id='${version3}' ON CONFLICT (id) DO NOTHING;
    INSERT INTO proposals (id,workspace_id,document_id,base_version_id,candidate_version_id,title,rationale,state,created_by,ballot_id,decision_id)
    SELECT 'proposal_audit_admin_fixture',workspace_id,id,'${version3}','${version4}',
      'Supplier onboarding revision','Audit fixture for the exact publication state.','decided','employee-author','ballot_audit_admin_fixture','decision_audit_admin_fixture'
    FROM documents WHERE id='${documentId}';
    INSERT INTO proposal_candidates (proposal_id,document_id,version_id,rationale,revision,actor_id)
    VALUES ('proposal_audit_admin_fixture','${documentId}','${version4}','Use the revised onboarding commitments.',1,'employee-author');
    INSERT INTO ballots (id,document_id,proposal_id,candidate_version_id,policy_version_id,opens_at,closes_at,terminal_state,mode,created_at,created_by,decision_id)
    VALUES ('ballot_audit_admin_fixture','${documentId}','proposal_audit_admin_fixture','${version4}',
      'ver_cooperative_voting_policy_1','2026-12-12T15:00:00Z','2026-12-15T15:00:00Z','finalized','binding',
      '2026-12-12T15:00:00Z','governance-operator','decision_audit_admin_fixture');
    INSERT INTO governance_decisions (id,ballot_id,outcome,class_tallies,decided_at,decided_by,effective_at,adopted_version_id)
    VALUES ('decision_audit_admin_fixture','ballot_audit_admin_fixture','adopted','[]','2026-12-15T16:00:00Z',
      'governance-operator','${effectiveAt}','${version4}');
    INSERT INTO effective_editions (document_id, version_id, effective_at)
    VALUES ('${documentId}', '${version4}', '${effectiveAt}')
    ON CONFLICT (version_id) DO UPDATE SET effective_at = EXCLUDED.effective_at;
    INSERT INTO edition_effective_evidence (version_id, decision_id)
    VALUES ('${version4}', '${decisionId}') ON CONFLICT (version_id) DO UPDATE SET decision_id = EXCLUDED.decision_id;
    COMMIT;
  `);
}
