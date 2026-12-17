import { sql } from '../db.mts';

const contexts = ['agent_draft', 'agent_submitted', 'pinned_ballot', 'team_review'];
export function supplierStrategyCopies(namespace, cases) {
  return Object.fromEntries(cases.map((name) => [name, {
    documentId: `doc_${namespace}_${name}_supplier_onboarding`,
    baseVersionId: `ver_${namespace}_${name}_supplier_onboarding_3`,
  }]));
}
const reviewCopies = supplierStrategyCopies('review', contexts);

export function stageReviewStrategies(record, copies = reviewCopies) {
  const values = Object.values(copies).map(({ documentId, baseVersionId }) => `('${documentId}','${baseVersionId}')`).join(',');
  sql(`BEGIN;
    CREATE TEMP TABLE review_strategy_copies ON COMMIT DROP AS
      SELECT copy.document_id,copy.version_id,book.workspace_id,book.document_type,book.title,book.team_id,book.visibility
      FROM (VALUES ${values}) copy(document_id,version_id)
      CROSS JOIN documents book WHERE book.id='${record.version.documentId}';
    INSERT INTO documents (id,workspace_id,document_type,title,team_id,visibility)
      SELECT document_id,workspace_id,document_type,title,team_id,visibility FROM review_strategy_copies;
    INSERT INTO strategy_measures (id,document_id,title,unit,reporting_source_label,measurement_instructions)
      SELECT copy.document_id||'_'||measure.id,copy.document_id,measure.title,measure.unit,measure.reporting_source_label,measure.measurement_instructions
      FROM review_strategy_copies copy CROSS JOIN strategy_measures measure WHERE measure.document_id='${record.version.documentId}';
    INSERT INTO document_editions (id,document_id,number,author_id,created_at,content)
      SELECT copy.version_id,copy.document_id,edition.number,edition.author_id,edition.created_at,jsonb_set(edition.content,'{measureTargets}',COALESCE(
        (SELECT jsonb_agg(target||jsonb_build_object('measureId',copy.document_id||'_'||(target->>'measureId')))
          FROM jsonb_array_elements(edition.content->'measureTargets') target),'[]'::jsonb))
      FROM review_strategy_copies copy CROSS JOIN document_editions edition WHERE edition.id='${record.base.id}';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT document_id,version_id,'decision_'||version_id,'2026-11-10T12:00:00Z' FROM review_strategy_copies), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    COMMIT;`);
  return copies;
}

export function clearReviewStrategies(copies = reviewCopies) {
  const ids = Object.values(copies).map(({ documentId }) => `'${documentId}'`).join(',');
  sql(`BEGIN;
    DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id IN (${ids}));
    DELETE FROM work_events WHERE document_id IN (${ids});
    DELETE FROM ballot_votes WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
    DELETE FROM ballot_participation WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
    DELETE FROM ballot_seats WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
    DELETE FROM governance_decisions WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
    DELETE FROM ballots WHERE document_id IN (${ids});
    DELETE FROM proposal_candidates WHERE document_id IN (${ids});
    DELETE FROM proposals WHERE document_id IN (${ids});
    DELETE FROM effective_editions WHERE document_id IN (${ids});
    DELETE FROM strategy_measures WHERE document_id IN (${ids});
    DELETE FROM document_editions WHERE document_id IN (${ids});
    DELETE FROM documents WHERE id IN (${ids});
    COMMIT;`);
}
