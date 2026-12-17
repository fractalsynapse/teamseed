import { readFileSync } from 'node:fs';
import { sql } from '../db.mts';

export function stageCatalogGuides() {
  sql(`BEGIN;
    INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content)
      SELECT 'ver_visual_catalog_handoff_2',document_id,2,id,author_id,created_at,
        jsonb_set(content,'{links}','[{"relation":"governed_by","target":{"type":"document","id":"doc_supplier_onboarding","versionId":"ver_supplier_onboarding_3"}}]')
      FROM document_editions WHERE id='ver_supplier_review_handoff_1';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('doc_supplier_review_handoff','ver_visual_catalog_handoff_2','decision_visual_catalog_handoff',now()-interval '1 hour')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    INSERT INTO documents (id,workspace_id,document_type,title,team_id,visibility)
      SELECT 'doc_visual_catalog_incident',workspace_id,'guide','Operations incident checklist',team_id,visibility
      FROM documents WHERE id='doc_supplier_review_handoff';
    INSERT INTO document_editions (id,document_id,number,author_id,created_at,content)
      SELECT 'ver_visual_catalog_incident_1','doc_visual_catalog_incident',1,author_id,created_at,
        jsonb_set(content,'{title}','"Operations incident checklist"') FROM document_editions WHERE id='ver_supplier_review_handoff_1';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('doc_visual_catalog_incident','ver_visual_catalog_incident_1','decision_visual_catalog_incident',now()-interval '1 hour')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    INSERT INTO documents (id,workspace_id,document_type,title,team_id,visibility)
      SELECT 'doc_visual_catalog_checklist',workspace_id,'guide','Supplier application checklist',team_id,visibility
      FROM documents WHERE id='doc_supplier_review_handoff';
    INSERT INTO document_editions (id,document_id,number,author_id,created_at,content)
      SELECT 'ver_visual_catalog_checklist_1','doc_visual_catalog_checklist',1,'employee-author',clock_timestamp(),
        jsonb_set(content,'{title}','"Supplier application checklist"')
      FROM document_editions WHERE id='ver_visual_catalog_handoff_2';
  COMMIT;`);
}

export function clearCatalogGuides() {
  sql(`BEGIN;
    DELETE FROM effective_editions WHERE version_id IN ('ver_visual_catalog_handoff_2','ver_visual_catalog_incident_1');
    DELETE FROM document_editions WHERE id IN ('ver_visual_catalog_handoff_2','ver_visual_catalog_incident_1','ver_visual_catalog_checklist_1');
    DELETE FROM documents WHERE id IN ('doc_visual_catalog_incident','doc_visual_catalog_checklist');
  COMMIT;`);
}

const catalogFile = readFileSync(new URL('./knowledge-catalog-fixture.json', import.meta.url));
export const catalogFixture = JSON.parse(catalogFile);
const ordinaryIds = new Set([
  'doc_fractal_synapse_bylaws', 'doc_visual_knowledge_purpose', 'doc_visual_knowledge_individual_ownership',
  'doc_supplier_participation', 'doc_improve_supplier_participation', 'doc_visual_knowledge_self_hosted_deployments',
  'doc_supplier_onboarding', 'doc_visual_knowledge_guided_self_hosted_deployment',
]);
export const ordinaryCatalog = [
  ...catalogFixture.filter(({ id }) => ordinaryIds.has(id)),
  { id: 'doc_supplier_review_handoff', title: 'Supplier review handoff', type: 'guide', number: 2, operations: true,
    parent: 'doc_supplier_onboarding', reuse: true },
  { id: 'doc_visual_catalog_incident', title: 'Operations incident checklist', type: 'guide', number: 1, operations: true, reuse: true },
  { id: 'doc_visual_catalog_checklist', type: 'guide', reuse: true, draft: true },
];

export function stageLibrary(books = catalogFixture) {
  const shelfData = Buffer.from(JSON.stringify(books)).toString('base64');
  sql(`BEGIN;
    CREATE TEMP TABLE visual_library_rows AS SELECT * FROM
      jsonb_to_recordset(convert_from(decode('${shelfData}','base64'),'UTF8')::jsonb)
        AS item(id text,title text,type text,number integer,parent text,reuse boolean,operations boolean);
    CREATE TABLE visual_library_scope AS
      SELECT id,team_id,visibility FROM documents
      WHERE workspace_id=(SELECT workspace_id FROM documents WHERE id='doc_supplier_onboarding');
    UPDATE documents SET visibility='team',team_id='team_visual_knowledge_excluded'
      WHERE id IN (SELECT id FROM visual_library_scope) AND id NOT IN (SELECT id FROM visual_library_rows WHERE reuse);
    UPDATE documents AS book SET team_id='team_operations'
      FROM visual_library_rows AS item WHERE book.id=item.id AND item.reuse AND item.operations;
    INSERT INTO documents(id,workspace_id,document_type,title,team_id,visibility)
      SELECT item.id,source.workspace_id,item.type,item.title,CASE WHEN item.operations THEN 'team_operations' END,'organization'
      FROM visual_library_rows item CROSS JOIN documents source
      WHERE source.id='doc_supplier_onboarding' AND item.reuse IS NOT TRUE;
    INSERT INTO document_editions(id,document_id,number,author_id,created_at,content)
      SELECT 'ver_'||item.id||'_'||item.number,item.id,item.number,'employee-author','2026-11-10T12:00:00Z',
        jsonb_build_object('title',item.title,'summary',item.title||'.','bodyMarkdown','## Scope'||E'\\n\\n'||item.title||'.',
          'measureTargets',jsonb_build_array(),'links',CASE WHEN parent.id IS NULL THEN jsonb_build_array() ELSE
            jsonb_build_array(jsonb_build_object('relation',CASE parent.type WHEN 'goal' THEN 'serves_goal'
              WHEN 'objective' THEN 'serves_objective' ELSE 'governed_by' END,'target',jsonb_build_object(
                'type','document','id',parent.id,'versionId',CASE WHEN parent.reuse THEN adopted.version_id
                  ELSE 'ver_'||parent.id||'_'||parent.number END))) END)
      FROM visual_library_rows item LEFT JOIN visual_library_rows parent ON parent.id=item.parent
      LEFT JOIN LATERAL (SELECT version_id FROM effective_editions WHERE document_id=parent.id AND effective_at<=now()
        ORDER BY effective_at DESC LIMIT 1) adopted ON parent.reuse
      WHERE item.reuse IS NOT TRUE;
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT id,'ver_'||id||'_'||number,'decision_'||id,'2026-11-10T12:00:00Z'
      FROM visual_library_rows WHERE reuse IS NOT TRUE), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  COMMIT;`);
}

export function clearLibrary() {
  sql(`BEGIN;
    DELETE FROM effective_editions WHERE starts_with(document_id,'doc_visual_knowledge_');
    DELETE FROM document_editions WHERE starts_with(document_id,'doc_visual_knowledge_');
    DELETE FROM documents WHERE starts_with(id,'doc_visual_knowledge_');
    UPDATE documents AS book SET team_id=prior.team_id,visibility=prior.visibility FROM visual_library_scope prior WHERE book.id=prior.id;
    DROP TABLE visual_library_scope;
  COMMIT;`);
}
const suffix=process.env.TEAMSEED_KNOWLEDGE_SUFFIX??'first';
if(!/^[a-z]+$/.test(suffix)) throw new Error('Expected a fixture suffix.');
export const cutoffBook=`doc_parity_export_cutover_${suffix}`;
export const cutoffOld=`ver_parity_export_cutover_${suffix}_3`;
export const cutoffNew=`ver_parity_export_cutover_${suffix}_4`;
export const publicationSlug=`supplier-onboarding-cutover-${suffix}`;
export const cutoverEffectiveAt = '2026-12-06T14:00:00.000Z';
export function stageCutover(){
  sql(`BEGIN;
    INSERT INTO documents(id,workspace_id,document_type,title,visibility)
      SELECT '${cutoffBook}',workspace_id,document_type,title,'organization' FROM documents WHERE id='doc_supplier_onboarding';
    INSERT INTO document_editions(id,document_id,number,parent_version_id,author_id,created_at,content)
      SELECT '${cutoffOld}','${cutoffBook}',3,NULL,author_id,created_at,jsonb_set(content,'{measureTargets}','[]')
      FROM document_editions WHERE id='ver_supplier_onboarding_3';
    INSERT INTO document_editions(id,document_id,number,parent_version_id,author_id,created_at,content)
      SELECT '${cutoffNew}','${cutoffBook}',4,id,author_id,'2026-12-06T13:30:00Z',
        jsonb_set(content,'{bodyMarkdown}',to_jsonb(replace(content->>'bodyMarkdown','15 business days','10 business days')))
      FROM document_editions WHERE id='${cutoffOld}';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${cutoffBook}','${cutoffOld}','decision_${cutoffOld}','2026-11-10T12:00:00Z'),
      ('${cutoffBook}','${cutoffNew}','decision_${cutoffNew}','2099-01-01T00:00:00Z')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    COMMIT;`);
}
