export function cloneStrategy(fixture, documentId, versionId) {
  fixture(`BEGIN;
    INSERT INTO documents(id,workspace_id,document_type,title,team_id,visibility)
    SELECT '${documentId}',workspace_id,document_type,title,team_id,visibility FROM documents WHERE id='doc_supplier_onboarding';
    INSERT INTO document_editions(id,document_id,number,author_id,created_at,content)
    SELECT '${versionId}','${documentId}',3,author_id,created_at,content FROM document_editions WHERE id='ver_supplier_onboarding_3';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${documentId}','${versionId}','adoption_${documentId}',now()-interval '10 days')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    COMMIT;`);
}
