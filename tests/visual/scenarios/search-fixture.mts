import { sql } from '../db.mts';

export const strategy = 'doc_visual_search_supplier';
export const current = 'ver_visual_search_supplier_3';
export const earlier = 'ver_visual_search_supplier_2';
export const measure = 'measure_visual_search_review_time';
export const operationsGuide = 'ver_visual_search_handoff_2';
const operationsStrategy = 'doc_visual_search_operations';
const source = 'doc_supplier_onboarding';

const previous = () => Buffer.from(sql(`SELECT row_to_json(b) FROM governance_books b WHERE id='${source}'`)).toString('base64');

export function seedSearch() {
  const saved = previous();
  sql(`BEGIN;
    INSERT INTO governance_books (id, workspace_id, document_type, title, team_id, visibility)
      SELECT '${strategy}', workspace_id, document_type, title, NULL, 'organization' FROM governance_books WHERE id='${source}';
    UPDATE governance_books SET visibility='team', team_id='team_restricted' WHERE id='${source}';
    INSERT INTO governance_editions (id, document_id, number, author_id, created_at, content)
      SELECT 'ver_visual_search_supplier_' || number, '${strategy}', number, author_id, created_at,
        jsonb_set(content, '{measureTargets}', COALESCE((SELECT jsonb_agg(jsonb_set(target,'{measureId}','"${measure}"'))
          FROM jsonb_array_elements(content->'measureTargets') target WHERE target->>'measureId'='measure_supplier_review_duration'), '[]'))
      FROM governance_editions WHERE id IN ('ver_supplier_onboarding_2','ver_supplier_onboarding_3');
    INSERT INTO governance_adoptions (document_id, version_id, decision_id, effective_at)
      VALUES ('${strategy}','${earlier}','decision_visual_search_2','2026-10-10T12:00:00Z'),
        ('${strategy}','${current}','decision_visual_search_3','2026-11-10T12:00:00Z');
    INSERT INTO strategy_measures (id, document_id, title, unit, reporting_source_label, measurement_instructions)
      SELECT '${measure}', '${strategy}', title, unit, reporting_source_label, measurement_instructions
      FROM strategy_measures WHERE id='measure_supplier_review_duration';
  COMMIT;`);
  return saved;
}

export function markLaterEditionEffective(versionId) {
  sql(`INSERT INTO governance_adoptions (document_id,version_id,decision_id,effective_at)
    VALUES ('${strategy}','${versionId}','decision_visual_search_4','2026-11-27T12:00:00Z');`);
}

export function clearLaterEdition() {
  sql("DELETE FROM governance_adoptions WHERE decision_id='decision_visual_search_4';");
}

export function seedOperations() {
  sql(`BEGIN;
    INSERT INTO governance_books (id, workspace_id, document_type, title, team_id, visibility)
      SELECT '${operationsStrategy}', workspace_id, document_type, title, 'team_operations', 'team'
      FROM governance_books WHERE id='${strategy}';
    INSERT INTO governance_editions (id, document_id, number, author_id, created_at, content)
      SELECT 'ver_visual_search_operations_3','${operationsStrategy}',number,author_id,created_at,jsonb_set(content,'{measureTargets}','[]')
      FROM governance_editions WHERE id='${current}';
    INSERT INTO governance_editions (id, document_id, number, parent_version_id, author_id, created_at, content)
      SELECT '${operationsGuide}', document_id, 2, id, author_id, '2026-11-07T12:00:00Z', content
      FROM governance_editions WHERE id='ver_supplier_review_handoff_1';
    INSERT INTO governance_adoptions (document_id, version_id, decision_id, effective_at)
      VALUES ('${operationsStrategy}','ver_visual_search_operations_3','decision_visual_search_operations_3','2026-11-10T12:00:00Z'),
        ('doc_supplier_review_handoff','${operationsGuide}','decision_visual_search_handoff_2','2026-11-07T12:00:00Z');
  COMMIT;`);
}

export function clearOperations() {
  sql(`BEGIN;
    DELETE FROM governance_adoptions WHERE decision_id IN ('decision_visual_search_operations_3','decision_visual_search_handoff_2');
    DELETE FROM governance_editions WHERE document_id='${operationsStrategy}' OR id='${operationsGuide}';
    DELETE FROM governance_books WHERE id='${operationsStrategy}';
  COMMIT;`);
}

export function clearSearch(saved) {
  clearOperations();
  sql(`BEGIN;
    DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id='${strategy}');
    DELETE FROM work_events WHERE document_id='${strategy}';
    DELETE FROM ballot_participation WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id='${strategy}');
    DELETE FROM ballot_seats WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id='${strategy}');
    DELETE FROM ballots WHERE document_id='${strategy}';
    DELETE FROM proposal_candidates WHERE document_id='${strategy}';
    DELETE FROM proposals WHERE document_id='${strategy}';
    DELETE FROM strategy_measures WHERE document_id='${strategy}';
    DELETE FROM governance_adoptions WHERE document_id='${strategy}';
    DELETE FROM governance_editions WHERE document_id='${strategy}';
    DELETE FROM governance_books WHERE id='${strategy}';
    UPDATE governance_books b SET team_id=saved.team_id, visibility=saved.visibility
      FROM jsonb_populate_record(NULL::governance_books,convert_from(decode('${saved}','base64'),'UTF8')::jsonb) saved
      WHERE b.id=saved.id;
  COMMIT;`);
}
