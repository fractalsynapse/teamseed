export function cloneStrategy(fixture, documentId, versionId) {
  fixture(`BEGIN;
    INSERT INTO governance_books(id,workspace_id,document_type,title,team_id,visibility)
    SELECT '${documentId}',workspace_id,document_type,title,team_id,visibility FROM governance_books WHERE id='doc_supplier_onboarding';
    INSERT INTO governance_editions(id,document_id,number,author_id,created_at,content)
    SELECT '${versionId}','${documentId}',3,author_id,created_at,content FROM governance_editions WHERE id='ver_supplier_onboarding_3';
    INSERT INTO governance_adoptions VALUES ('${documentId}','${versionId}','adoption_${documentId}',now()-interval '10 days');
    COMMIT;`);
}
