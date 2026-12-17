import { sql as fixture } from '../db.mts';
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { signIn } from '../../acceptance/browser/sign-in.ts';
const project=process.env.TEAMSEED_AUDIT_PROJECT;
expect(project).toMatch(/^teamseed-audit-\d+$/);
expect(project).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
expect(project).toBe(process.env.COMPOSE_PROJECT_NAME);
const phase=process.argv[2];
const book='doc_library_check_supplier';
const slug='supplier-onboarding-public-check';
const v3='ver_library_check_supplier_3';
const v4='ver_library_check_supplier_4';
const browser=await chromium.launch();
try {
  const page=await browser.newPage({baseURL:process.env.TEAMSEED_ACCEPTANCE_ORIGIN});
  await signIn(page,'/work/account','operator');
  const csrf=await page.locator('input[name="csrf"]').inputValue();
  async function post(path,data,status) {
    const response=await page.request.post(path,{data,headers:{'X-CSRF-Token':csrf,'Idempotency-Key':randomUUID()}});
    const result=await response.json();
    expect(response.status(),JSON.stringify(result)).toBe(status);
    return result;
  }
  async function publish(documentId,versionId,slug) {
    const current=await page.request.get(`/api/v1/public/records/${slug}?versionId=${versionId}`);
    if(current.ok()) return;
    const preview=await post('/api/v1/publication-previews',{slug,source:{kind:'document',documentId,versionId}},201);
    expect(preview.canPublish,JSON.stringify(preview.blockers)).toBe(true);
    await post(`/api/v1/publication-previews/${preview.id}/publish`,{digest:preview.digest},201);
  }
  if(phase==='before') {
    fixture(`BEGIN;
      DELETE FROM publication_audit WHERE publication_id IN (SELECT id FROM publications WHERE slug='browser-cooperative-bylaws');
      DELETE FROM publications WHERE slug='browser-cooperative-bylaws';
      DELETE FROM publication_series WHERE slug='browser-cooperative-bylaws';
      INSERT INTO documents (id,workspace_id,document_type,title,visibility)
      SELECT '${book}',workspace_id,document_type,title,visibility FROM documents WHERE id='doc_supplier_onboarding' ON CONFLICT (id) DO NOTHING;
      INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content)
      SELECT '${v3}','${book}',3,NULL,author_id,created_at,content FROM document_editions WHERE id='ver_supplier_onboarding_3' ON CONFLICT (id) DO NOTHING;
      WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${book}','${v3}','decision_library_check_3',now()-interval '1 day')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
      COMMIT;`);
    await publish('doc_fractal_synapse_bylaws','ver_fractal_synapse_bylaws_1','bylaws');
    await publish('doc_supplier_participation','ver_supplier_participation_1','supplier-participation-public-check');
    await publish('doc_improve_supplier_participation','ver_improve_supplier_participation_1','supplier-goal-public-check');
    await publish('doc_self_hosted_deployment','ver_self_hosted_deployment_1','guided-self-hosted-deployment');
    await publish(book,v3,slug);
    fixture(`UPDATE publications SET created_at = '2026-11-10T12:00:00Z' WHERE slug IN
      ('bylaws','supplier-participation-public-check','supplier-goal-public-check','guided-self-hosted-deployment','${slug}');`);
  } else if(phase==='withdraw') {
    fixture(`BEGIN;
      INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content)
      SELECT '${v4}','${book}',4,'${v3}',author_id,now(),jsonb_set(jsonb_set(content,'{bodyMarkdown}',to_jsonb(replace(content->>'bodyMarkdown','15 business days','10 business days'))),'{measureTargets,0,target}','"10"')
      FROM document_editions WHERE id='${v3}' ON CONFLICT (id) DO NOTHING;
      WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${book}','${v4}','decision_library_check_4',now()-interval '1 minute')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
      COMMIT;`);
    await publish(book,v4,slug);
    const response=await page.request.get('/api/v1/public/knowledge-export?shelves=strategies');
    expect(response.status()).toBe(200);
    const text=await response.text();
    expect(text).toContain(v4);
    expect(text).not.toContain(v3);
    const id=fixture(`SELECT id FROM publications WHERE slug='${slug}' AND version_id='${v4}';`);
    expect(id).toMatch(/^publication_[0-9a-f-]+$/);
    await post(`/api/v1/publications/${id}/withdraw`,{versionId:v4,reason:'Verify that a fresh public export excludes a withdrawn edition.'},200);
  } else if (phase === 'large') {
    for (let index = 1; index <= 32; index++) {
      const id = String(index).padStart(2, '0');
      await publish('doc_supplier_strategy_' + id, 'ver_supplier_strategy_' + id + '_1', 'audit-library-strategy-' + id);
    }
  } else if (phase === 'clear') {
    fixture(`BEGIN;
      DELETE FROM publication_audit WHERE publication_id IN
        (SELECT id FROM publications WHERE slug='${slug}' OR slug LIKE 'audit-library-strategy-%');
      DELETE FROM publications WHERE slug='${slug}' OR slug LIKE 'audit-library-strategy-%';
      DELETE FROM publication_series WHERE slug='${slug}' OR slug LIKE 'audit-library-strategy-%';
      DELETE FROM publication_previews WHERE preview->'source'->>'documentId'='${book}';
      DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id='${book}');
      DELETE FROM work_events WHERE document_id='${book}';
      DELETE FROM effective_editions WHERE document_id='${book}';
      DELETE FROM document_editions WHERE document_id='${book}';
      DELETE FROM documents WHERE id='${book}';
      COMMIT;`);
  } else throw new Error(`Unsupported fixture phase ${phase}`);
  console.log(`Public library fixture: ${phase}`);
} finally { await browser.close(); }
