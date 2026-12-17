import { sql } from './invitation-fixture.mts';
import { clearReviewStrategies } from './proposal-review-strategies.mts';

export const doc = 'doc_parity_edition_reader';
export const originalStrategy = 'doc_supplier_onboarding';

export const approvedStrategyWording=[
  '## Scope','The member admission bylaw governs admission decisions.',
  '## Onboarding commitment','Review complete supplier applications within 10 business days. Give each applicant a named point of contact and show their current application status.',
  '## Applicant contact','Applicants can contact the onboarding team for help with a pending application.',
  '## Application follow-up','Confirm receipt within two business days. If information is missing, send one list of requirements. The review period starts when the required information is received.',
  '## Review ownership and escalation','Operations assigns a reviewer and a backup for each complete application. If a review is at risk of missing its target, the reviewer escalates it to the Operations lead and updates the applicant.',
  '## Measurement and reporting','Report application review time and the share of reviews that meet the target each month. Keep the target that applied on the date of each observation.',
  '## Record handling','Keep application materials with the review record and restrict access to authorized participants.',
].join('\n\n');
const encoded=Buffer.from(approvedStrategyWording).toString('base64');
const candidate=Buffer.from(approvedStrategyWording
  .replace('when the required information is received.','when the required information is received. The status page shows who is handling the application and where to send questions.')
  .replace('updates the applicant.','updates the applicant. If the assigned reviewer is unavailable, the backup sends the update and records the handover.')).toString('base64');
export function stageReaderFixture({ includeCandidates = true, stageAdoption = true } = {}) {
  sql(`BEGIN;
 INSERT INTO documents(id,workspace_id,document_type,title,team_id,visibility)
  SELECT '${doc}',workspace_id,document_type,title,team_id,visibility FROM documents WHERE id='${originalStrategy}' ON CONFLICT DO NOTHING;
 INSERT INTO strategy_measures(id,document_id,title,unit,measurement_instructions)
  SELECT 'measure_parity_reader', '${doc}', title, unit, measurement_instructions FROM strategy_measures WHERE id='measure_supplier_review_duration' ON CONFLICT DO NOTHING;
 INSERT INTO document_editions(id,document_id,number,parent_version_id,author_id,created_at,content,review_visible,participant_visible)
  SELECT 'ver_parity_reader_'||seq.n,'${doc}',seq.n,CASE WHEN seq.n>2 THEN 'ver_parity_reader_'||(seq.n-1) END,'employee-author',now(),
  jsonb_set(jsonb_set(src.content,'{bodyMarkdown}',
    CASE WHEN seq.n>4 THEN to_jsonb(convert_from(decode('${candidate}','base64'),'UTF8'))
      WHEN seq.n=4 THEN to_jsonb(convert_from(decode('${encoded}','base64'),'UTF8')) ELSE src.content->'bodyMarkdown' END),
    '{measureTargets}',jsonb_build_array(jsonb_build_object('measureId','measure_parity_reader','comparison','at_most','target',CASE WHEN seq.n>3 THEN '10' WHEN seq.n=3 THEN '15' ELSE '20' END))),
    seq.n=6,seq.n=5
 FROM (VALUES (2,2),(3,3),(4,3)${includeCandidates ? ',(5,3),(6,3)' : ''}) seq(n,source)
 JOIN document_editions src ON src.id='ver_supplier_onboarding_'||seq.source ORDER BY seq.n ON CONFLICT DO NOTHING;
 WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT '${doc}', 'ver_parity_reader_'||n,'decision_parity_reader_'||n,CASE n WHEN 2 THEN '2026-10-10T12:00Z'::timestamptz
    WHEN 3 THEN '2026-11-10T12:00Z'::timestamptz ELSE LEAST(now()-interval '1 minute','2026-12-18T12:00Z'::timestamptz) END
  FROM generate_series(2,${stageAdoption ? 4 : 3}) n), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
 COMMIT;`);
}

export function clearReaderFixture() {
  clearReviewStrategies({ reader: { documentId: doc } });
}
