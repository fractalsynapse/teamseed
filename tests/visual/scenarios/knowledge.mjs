import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { sql } from '../db.mjs';
import { catalogFixture, clearCatalogGuides, clearLibrary, ordinaryCatalog, stageLibrary, stageCatalogGuides, stageCutover,
  cutoffBook, cutoffOld, cutoffNew, cutoverEffectiveAt, publicationSlug } from './knowledge-fixture.mjs';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { sandboxMcpClient,sponsoredToken } from '../../acceptance/live-clients.ts';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
import { withReferenceTime } from '../reference-time.mjs';

const mode=process.argv[2]??'catalog';
const path='/work/knowledge';
const root='docs/mockups/work/knowledge';
const exportCutoff = '2026-12-06T15:30:00.000Z';
const beforeCutover = '2026-12-06T13:45:00.000Z';
const afterCutover = '2026-12-06T14:15:00.000Z';
const mock=(name)=>({1440:`${root}/${name==='default'?'index':name}.png`,390:`${root}/${name==='default'?'mobile':name+'-mobile'}.png`});
const item=(state,check,query='',opts={})=>({state,path:path+query,role:'employee',mockup:mock(state),viewportCapture:true,check,...opts});
async function variants(variant,...cases){
  showThreeUnread('employee-author','doc_supplier_onboarding','ver_supplier_onboarding_3');
  try {
    await withProfileNames({'employee-author':'Avery Chen'},()=>verify({slug:'knowledge',variant,cases,
      desktopChromium:true,desktop:[1440,1800],mobileHeight:3200}));
  } finally {
    clearUnreadFixture();
  }
}
const heading=(page,name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
const searchLink=(page,name,id)=>page.getByRole('link',{name,exact:true}).and(page.locator(`a[href*="${id}"]`));
if(mode==='catalog'){
  const baseline=[item('default',async(page)=>{
    await heading(page,'Knowledge');
    for(const shelf of ['Bylaws','Purpose and objectives','Goals','Strategies','Policies and guides']) await heading(page,shelf);
    await expect(page.getByRole('link',{name:'New document'})).toHaveAttribute('href',path+'/new');
    const goals=page.getByRole('region',{name:'Goals',exact:true});
    await expect(goals.getByRole('link',{name:'Supplier participation',exact:true})).toHaveAttribute('href',path+'/doc_supplier_participation');
  }),item('operations',async(page)=>{
    await heading(page,'Strategies');await heading(page,'Policies and guides');
    await expect(page.getByRole('combobox',{name:'Scope',exact:true})).toHaveValue('team_operations');
    await expect(page.getByRole('region',{name:'Strategies',exact:true}).getByRole('link',{name:'Supplier onboarding',exact:true})).toBeVisible();
    const guides=page.getByRole('region',{name:'Policies and guides',exact:true});
    const handoff=guides.getByRole('article').filter({has:page.getByRole('heading',{name:'Supplier review handoff',exact:true})});
    await expect(handoff.getByText('Governing strategy',{exact:true})).toBeVisible();
    await expect(handoff.getByRole('link',{name:'Supplier onboarding',exact:true})).toHaveAttribute('href',path+'/doc_supplier_onboarding/versions/ver_supplier_onboarding_3');
    await expect(guides.getByRole('heading',{name:'Operations incident checklist',exact:true})).toBeVisible();
  },'?teamId=team_operations'),item('drafts',async(page)=>{
    await heading(page,'Draft documents');
    await expect(page.getByRole('link',{name:'Clear filters'})).toHaveAttribute('href',path);
    await expect(page.getByRole('article').first().locator('h3 a')).toHaveAttribute('href',/\/versions\/[^/]+$/);
    await expect(page.getByRole('link',{name:'Supplier onboarding',exact:true})).toHaveAttribute('href',path+'/doc_supplier_onboarding/versions/ver_supplier_onboarding_3');
  },'?edition=draft'),{state:'unavailable',role:'applicant',path,status:404,async check(page){await heading(page,'Page not found');}}];
  if(process.argv[3]!=='keep-large') {
    stageCatalogGuides();
    stageLibrary(ordinaryCatalog);
    try {
      await variants('ordinary',...baseline,{state:'supplier-reader',role:'supplier',path,async check(page){
        await heading(page,'Knowledge');
        await expect(page.getByRole('link',{name:'New document'})).toHaveCount(0);
      }},{state:'supplier-hidden-scope',role:'supplier',path:path+'?teamId=team_operations',status:404,async check(page){
        await heading(page,'Page not found');
      }});
    } finally {
      clearLibrary();
      clearCatalogGuides();
    }
  }
  stageLibrary();
  const strategy='?types=strategy';
  const orderedStrategies = catalogFixture.filter(({ type }) => type === 'strategy').sort((left, right) =>
    left.title.localeCompare(right.title, 'en') || left.id.localeCompare(right.id, 'en'));
  const titles = (books) => books.map(({ title }) => title);
  const cardTitles = (page) => page.getByRole('article').getByRole('heading', { level: 3 });
  try {
    await variants('large',
      item('large-library',async(page)=>{
        for(const shelf of ['Bylaws','Purpose and objectives','Goals','Strategies','Policies and guides']) await heading(page,shelf);
        await expect(page.getByRole('region',{name:'Strategies',exact:true}).getByRole('article')).toHaveCount(3);
        await expect(page.getByRole('link',{name:'View all 36 strategies',exact:true})).toHaveAttribute('href',path+strategy);
        await expect(page.getByText('63 documents in force',{exact:true})).toBeVisible();
      }),
      item('strategies',async(page)=>{
        await heading(page,'36 strategies');
        await expect(page.getByRole('article')).toHaveCount(9);
        await expect(cardTitles(page)).toHaveText(titles(orderedStrategies.slice(0, 9)));
        await expect(page.getByRole('navigation',{name:'Document pages'})).toContainText('Page 1');
        const first=await (await page.request.get('/api/v1/documents?types=strategy&limit=9')).json();
        expect(first.total).toBe(36);
        expect(first.items[0].listedEdition).toMatchObject({number:expect.any(Number),status:'in_force'});
        await expect(page.getByText(`Showing 1–9 of ${first.total}`,{exact:true})).toBeVisible();
      },strategy),
      item('strategies-page-2',async(page)=>{
        const first=await page.getByRole('article').first().locator('h3').textContent();
        await page.getByRole('link',{name:'Next page'}).click();
        await expect(page).toHaveURL(/cursor=/);
        await expect(page.getByRole('navigation',{name:'Document pages'})).toContainText('Page 2');
        await expect(page.getByRole('link',{name:'Previous page'})).toBeVisible();
        await expect(page.getByText('Showing 10–18 of 36',{exact:true})).toBeVisible();
        await expect(cardTitles(page)).toHaveText(titles(orderedStrategies.slice(9, 18)));
        await expect(page.getByRole('article').first().locator('h3')).not.toHaveText(first);
      },strategy,{
        async after(page){
          await page.evaluate(() => sessionStorage.removeItem(`teamseed.page:cursor:${location.pathname}${location.search}`));
          await page.reload();
          await expect(page.getByText('9 shown · 36 documents',{exact:true})).toBeVisible();
          await expect(page.getByRole('link',{name:'First page'})).toBeVisible();
        },
      }),
      item('strategies-by-goal',async(page)=>{
        await heading(page,'3 strategies');
        await expect(page.getByRole('combobox',{name:'Goal',exact:true})).toHaveValue('doc_improve_supplier_participation');
        await expect(page.getByRole('article')).toHaveCount(3);
        await expect(cardTitles(page)).toHaveText(titles(orderedStrategies.filter(({ parent }) =>
          parent === 'doc_improve_supplier_participation')));
        await expect(searchLink(page,'Improve supplier participation','doc_improve_supplier_participation').first()).toBeVisible();
        const exact=(await searchLink(page,'Supplier onboarding','doc_supplier_onboarding').getAttribute('href'));
        expect(exact).toBe('/work/knowledge/doc_supplier_onboarding');
      },strategy+'&goalId=doc_improve_supplier_participation'));
  } finally {
    clearLibrary();
  }
}else{
  const browser=await chromium.launch();
  try{
    const baseURL=process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
    const employee=await browser.newPage({baseURL});
    const operator=await browser.newPage({baseURL});
    await signIn(employee,'/work/account','employee'); await signIn(operator,'/work/account','operator');
    const accountCsrf=await employee.locator('input[name=csrf]').inputValue();
    const operatorCsrf=await operator.locator('input[name=csrf]').inputValue();
    async function post(page,url,data,csrf,status){
      const response=await page.request.post(url,{data,headers:{'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID()}});
      expect(response.status(),`${url} ${await response.text()}`).toBe(status);
      return response.json();
    }
    async function browserPack(documentIds, cutoff = exportCutoff) {
      const pack = await withReferenceTime(cutoff, () => post(employee, '/api/v1/knowledge-exports',
        documentIds ? { documentIds } : {}, accountCsrf, 201));
      expect(pack.asOf).toBe(cutoff);
      return pack;
    }
    async function readPack(page,receipt){
      const response=await page.request.get(receipt.downloadPath);
      expect(response.status()).toBe(200);
      const bytes=await response.body();
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(receipt.sha256);
      const markdown = bytes.toString();
      expect(markdown).toContain(`Approved workspace editions in force as of ${receipt.asOf}.`);
      return markdown;
    }
    const queryFor=(receipt)=>'?'+new URL(receipt.previewPath,baseURL).searchParams;
    const snapshot=(name,receipt,version,check,opts={})=>item(name,async(page)=>{
      await heading(page,'Export knowledge');
      await expect(page.getByRole('main').locator('time')).toHaveAttribute('datetime', receipt.asOf);
      await expect(page.getByRole('main').getByText(receipt.filename, { exact: true })).toBeVisible();
      if(version) await expect(page.getByRole('link',{name:'Read exact edition',exact:true})).toHaveAttribute('href',new RegExp(version+'$'));
      await expect(page.getByRole('link',{name:'Download Markdown',exact:true})).toHaveAttribute('href',receipt.downloadPath);
      await check?.(page);
    },queryFor(receipt),opts);
    if(mode!=='cutover'){
    const approved='doc_supplier_onboarding';
    const original=await browserPack([approved]);
    async function chooseDocuments(page){
      await page.getByRole('radio',{name:'Selected documents'}).check();
      for(const [name,id] of [['Fractal Synapse bylaws','doc_fractal_synapse_bylaws'],['Supplier onboarding','doc_supplier_onboarding']]){
        const search=page.getByRole('searchbox',{name:'Find approved documents'});
        await search.fill(name);await search.press('Enter');
        await page.getByRole('checkbox',{name,exact:true}).or(page.getByRole('checkbox',{name:`${name} ${id}`,exact:true})).check();
      }
      await expect(page.getByRole('button',{name:'Preview 2 documents'})).toBeEnabled();
      await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
      await expect(page.getByRole('checkbox')).toHaveCount(1);
      await expect(page.getByRole('checkbox', { name: 'Supplier onboarding', exact: true })).toBeChecked();
    }
    stageLibrary();
    try {
      const all=await browserPack();
      expect(all.documentCount).toBe(63);
      await variants('exports',
        snapshot('export',all,'ver_doc_visual_knowledge_accessible_ai_1',async(page)=>{
          await heading(page,'Included editions');
          const excerpt = page.getByRole('region', { name: 'Markdown preview', exact: true });
          await expect(excerpt.getByRole('heading', { name: 'Accessible AI', exact: true })).toBeVisible();
          const markdown = await readPack(page,all);
          expect(markdown).toContain('Fractal Synapse knowledge pack');
          expect(/^## (.+)$/m.exec(markdown)?.[1]).toBe('Accessible AI');
        }, {
          async after(page){
            const manifest=page.getByRole('region',{name:'Included editions',exact:true});
            const bylaws=manifest.locator('details').filter({has:page.getByText('Bylaws',{exact:true})});
            await bylaws.locator('summary').click();
            const exact=bylaws.getByRole('link',{name:'Fractal Synapse bylaws',exact:true});
            await expect(exact).toHaveAttribute('href',path+'/doc_fractal_synapse_bylaws/versions/ver_fractal_synapse_bylaws_1');
            await expect(bylaws.getByText('v1',{exact:true})).toBeVisible();
            await page.getByRole('link', { name: 'Change scope' }).click();
            await expect(page).toHaveURL((url) => url.pathname === path && url.searchParams.get('export') === 'new');
            await heading(page, 'Download snapshot');
            await page.goto(all.previewPath);
            expect(await readPack(page, all)).toContain('Fractal Synapse knowledge pack');
          },
        }),
        snapshot('export-supplier-onboarding',original,'ver_supplier_onboarding_3',async(page)=>{expect(await readPack(page,original)).toContain('15 business days');}),
        item('choose-documents',chooseDocuments,'?export=new', {
          async prepareImage(page) {
            // The reference shows the retained selection after the pointer leaves the checkbox.
            await page.mouse.move(0, 0);
            await paintWorkspaceAtReferenceWidths(page);
          },
        }),
        item('selected-documents-preview',async(page)=>{
          await chooseDocuments(page);
          await withReferenceTime(exportCutoff, async () => {
            await page.getByRole('button',{name:'Preview 2 documents'}).click();
            await expect(page).toHaveURL(/view=selection/);
          });
          const id = new URL(page.url()).searchParams.get('export');
          expect(id).toMatch(/^pack_[a-f0-9-]+$/);
          const response = await page.request.get(`/api/v1/knowledge-exports/${id}`);
          expect(response.status()).toBe(200);
          const { receipt: selected } = await response.json();
          expect(selected).toMatchObject({ documentCount: 2, selection: 'selected_documents', asOf: exportCutoff });
          await heading(page,'Selected documents');
          await expect(searchLink(page,'Fractal Synapse bylaws · Edition 1','ver_fractal_synapse_bylaws_1')).toBeVisible();
          await expect(searchLink(page,'Supplier onboarding · Edition 3','ver_supplier_onboarding_3')).toBeVisible();
          await expect(page.getByRole('link',{name:'Download Markdown',exact:true})).toHaveAttribute('href',/\/file$/);
          const markdown = await readPack(page, selected);
          expect(markdown).toContain('## Fractal Synapse bylaws');
          expect(markdown).toContain('## Supplier onboarding');
        },'?export=new'),
        item('download-started',async(page)=>{
          const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download Markdown',exact:true}).click()]);
          expect(createHash('sha256').update(await readFile(await download.path())).digest('hex')).toBe(original.sha256);
          await heading(page,'Markdown download requested');
        },queryFor(original)),
        item('download-interrupted',async(page)=>{
          await page.route(url=>url.pathname===original.downloadPath,async(route)=>route.abort('failed'));
          try{
            await page.getByRole('link',{name:'Download Markdown',exact:true}).click();
            await heading(page,'Markdown download requested');
            await expect(page.getByRole('link',{name:'Retry download',exact:true})).toHaveAttribute('href',original.downloadPath);
          }finally{await page.unroute(url=>url.pathname===original.downloadPath);}
        },queryFor(original), {
          async prepareImage(page, { width }) {
            if (width === 390) await paintWorkspaceAtReferenceWidths(page);
          },
          async after(page) {
            const [download] = await Promise.all([
              page.waitForEvent('download'), page.getByRole('link', { name: 'Retry download', exact: true }).click(),
            ]);
            expect(createHash('sha256').update(await readFile(await download.path())).digest('hex')).toBe(original.sha256);
          },
        }),
      );
    } finally {
      clearLibrary();
    }
    const grant=await post(employee,'/api/v1/agent-grants',{agentId:'sponsored-drafter',scopes:['knowledge:read','knowledge:export'],targetIds:[approved],
      expiresAt:new Date(Date.now()+30*60_000).toISOString()},accountCsrf,201);
    const {client,transport}=sandboxMcpClient(await sponsoredToken('mcp'));
    try{
      await client.connect(transport);
      const created = await withReferenceTime(exportCutoff, () => client.callTool({
        name:'teamseed_export_knowledge', arguments:{documentIds:[approved], idempotencyKey:crypto.randomUUID()},
      }));
      expect(created.isError,JSON.stringify(created.structuredContent)).not.toBe(true);
      const receipt=created.structuredContent.result;
      expect(receipt.asOf).toBe(exportCutoff);
      const inspected=await client.readResource({uri:receipt.resourceUri});
      expect(JSON.stringify(inspected)).toContain('15 business days');
      await variants('agent',snapshot('agent-export-snapshot',receipt,'ver_supplier_onboarding_3',async(page)=>{
        expect(receipt.origin).toBe('mcp');
        expect(receipt.selection).toBe('selected_documents');
        await expect(page.getByRole('heading',{name:'Snapshot details'})).toBeVisible();
        await expect(page.getByText('MCP export',{exact:true})).toBeVisible();
        await expect(page.getByText('Selected strategy · Supplier onboarding',{exact:true})).toBeVisible();
        expect(await readPack(page,receipt)).toContain('15 business days');
      }));
    }finally{
      await client.close();
      await post(employee,`/api/v1/agent-grants/${grant.id}/revoke`,{expectedRevision:grant.revision,reason:'Complete export verification.'},accountCsrf,200);
    }
    }
    stageCutover();
    const before=await browserPack([cutoffBook], beforeCutover);
    await variants('before-effective',snapshot('snapshot-before-effective',before,cutoffOld,async(page)=>{
      expect(await readPack(page,before)).toContain('15 business days');
      await expect(page.getByRole('region',{name:'New edition available'})).toHaveCount(0);
    }));
    sql(`UPDATE governance_adoptions SET effective_at='${cutoverEffectiveAt}' WHERE version_id='${cutoffNew}';`);
    const current=await browserPack([cutoffBook], afterCutover);
    await variants('after-effective',
      snapshot('earlier-snapshot',before,cutoffOld,async(page)=>{
        await heading(page,'A new edition is now in force');
        await expect(page.getByRole('link',{name:'Create a current snapshot'})).toHaveAttribute('href',path+'?export=new&documentId='+cutoffBook);
      }),snapshot('snapshot-before-publication',current,cutoffNew,async(page)=>{
        expect(await readPack(page,current)).toContain('10 business days');
      }));
    const preview=await post(operator,'/api/v1/publication-previews',{slug:publicationSlug,source:{kind:'document',documentId:cutoffBook,versionId:cutoffNew}},operatorCsrf,201);
    expect(preview.canPublish,JSON.stringify(preview.blockers)).toBe(true);
    const publication=await post(operator,`/api/v1/publication-previews/${preview.id}/publish`,{digest:preview.digest},operatorCsrf,201);
    await post(operator,`/api/v1/publications/${publication.id}/withdraw`,{versionId:cutoffNew,reason:'Verify internal export after withdrawing the public reading.'},operatorCsrf,200);
    const withdrawn=await browserPack([cutoffBook]);
    await variants('withdrawn',snapshot('snapshot-after-public-withdrawal',withdrawn,cutoffNew,async(page)=>{
      expect(await readPack(page,withdrawn)).toContain('10 business days');
      expect((await page.request.get('/api/v1/public/records/'+publicationSlug)).status()).toBe(404);
    }));
    sql(`UPDATE governance_books SET visibility='team',team_id='team_audit_hidden' WHERE id='${cutoffBook}';`);
    try{await variants('changed-access',item('snapshot-access-changed',async(page)=>{
      await heading(page,'This snapshot is unavailable');
      await expect(page.getByRole('link',{name:'Download Markdown',exact:true})).toHaveCount(0);
      expect((await page.request.get(current.downloadPath)).status()).toBe(404);
    },queryFor(current),{status:404, async after(page) {
      await page.getByRole('link', { name: 'Create a new snapshot' }).click();
      await expect(page).toHaveURL((url) => url.pathname === path && url.searchParams.get('export') === 'new');
      await heading(page, 'Download snapshot');
    }}));}finally{
      sql(`UPDATE governance_books SET visibility='organization',team_id=NULL WHERE id='${cutoffBook}';`);
    }
  }finally{await browser.close();}
}
