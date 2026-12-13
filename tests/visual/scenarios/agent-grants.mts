import { chromium, expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { sandboxMcpClient, sponsoredToken } from '../../acceptance/live-clients.ts';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
import { sql } from '../db.mts';
const path='/work/account/agents';
const root='docs/mockups/work/account/agents';
const variant=process.argv[2]??'baseline';
const focused=variant!=='baseline';
function match(name,mobile=true){
  return {1440:`${root}/${name==='default'?'index':name}.png`,...(mobile?{390:`${root}/${name==='default'?'mobile':name+'-mobile'}.png`}:{})};
}
function state(name,check,{location=path,role='employee',mobile=true,after,width}={}){
  const prepareImage = ['new-grant','team-scope','draft-grant','handoff-grant-active','handoff-revoke'].includes(name)
    ? async (page) => {
      await page.mouse.move(0,0);
      await paintWorkspaceAtReferenceWidths(page);
    } : undefined;
  return {state:name,role,path:location,mockup:match(name,mobile),viewportCapture:true,prepareImage,check,after,width};
}
const heading=(page, name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
const browser=await chromium.launch();
const sponsor='employee-author';
const agentId='sponsored-drafter';
const profiles={ [sponsor]:'Avery Chen' };
const revokedAt='2026-12-04T19:25:00.000Z';
const grantExpiry='2026-12-11T22:00:00.000Z';
const expiredAt='2026-11-30T22:00:00.000Z';
const handoffId='grant_supplier_draft';
const issuedId=/^grant_[a-f0-9-]+$/;
const capture=(options)=>withProfileNames(profiles,()=>verify({ slug:'agent-grants',desktopChromium:true,
  desktop:[1440,1510],mobileHeight:1700,...options }));
async function run() {
  try {
    const session=await browser.newPage({baseURL:process.env.TEAMSEED_ACCEPTANCE_ORIGIN});
    await signIn(session,'/work/account','employee');
    const csrf=await session.locator('input[name="csrf"]').inputValue();
    const headers=()=>({'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID()});
    async function activeGrant(scopes,targetIds,expiresAt=grantExpiry){
      const response=await session.request.post('/api/v1/agent-grants',{headers:headers(),data:{agentId,scopes,targetIds,expiresAt}});
      expect(response.status(),await response.text()).toBe(201);
      const grant = await response.json();
      expect(grant.id).toMatch(issuedId);
      return grant;
    }
    async function revoke(grant){
      const response=await session.request.post(`/api/v1/agent-grants/${grant.id}/revoke`,{headers:headers(),data:{expectedRevision:grant.revision,reason:'Complete the isolated visual audit.'}});
      expect(response.status()).toBe(200);
    }
    async function choose(page,title){
      await page.getByRole('button',{name:'Record: Choose a document'}).click();
      await page.getByRole('searchbox',{name:'Search record options'}).fill(title);
      const id=title==='Supplier onboarding'?'doc_supplier_onboarding':'doc_improve_supplier_participation';
      const exact=page.getByRole('button',{name:title,exact:true});
      const named=page.getByRole('button',{name:`${title} ${id}`,exact:true});
      await expect(exact.or(named)).toBeVisible();
      await exact.or(named).click();
    }
    async function setExpiry(page){
      await page.clock.setFixedTime(new Date(revokedAt));
      await page.getByLabel('Agent ID').fill(agentId);
      await page.getByLabel('Expires in your local time').fill('2026-12-11T17:00');
    }
    async function selected(page,title){
      await expect(page.getByRole('list',{name:'Selected documents'}).getByRole('link',{name:title})).toBeVisible();
      await expect(page.getByRole('button',{name:'Create grant',exact:true})).toBeEnabled();
    }
    const active=(page)=>page.getByRole('region',{name:'Active grants'});
    showThreeUnread(sponsor,'doc_supplier_onboarding','ver_supplier_onboarding_3');
    const saved=await activeGrant(['knowledge:read'],['doc_supplier_participation']);
    await revoke(saved);
    const baseline=await activeGrant(['knowledge:read'],['doc_supplier_onboarding']);
    try {
      await capture({ variant:'catalog-list', cases:[state('default',async page=>{
        await heading(page,'Agent grants');
        const active=page.getByRole('region',{name:'Active grants'});
        await expect(active.getByRole('listitem')).toHaveCount(1);
        await expect(active.getByText(agentId,{exact:true})).toBeVisible();
        await expect(active.getByRole('link',{name:'Supplier onboarding'})).toHaveAttribute('href','/work/knowledge/doc_supplier_onboarding');
        const earlier=page.getByRole('region',{name:'Previous grants'});
        await expect(earlier.getByText(agentId,{exact:true})).toBeVisible();
        const ledger=(await (await page.request.get('/api/v1/agent-grants')).json()).items;
        const revoked=ledger.find(({id})=>id===saved.id);
        expect(revoked).toMatchObject({state:'revoked',agentId,revokedAt});
        await expect(earlier.locator('time')).toHaveAttribute('datetime',revoked.revokedAt);
      },{async after(page){
        await page.getByRole('link',{name:'New grant',exact:true}).click();
        await expect(page).toHaveURL(/\/work\/account\/agents\?new=1$/);
      }}),
        state('new-grant',async page=>{
          await setExpiry(page);
          await choose(page,'Supplier onboarding');
          await selected(page,'Supplier onboarding');
          const permissions = page.locator('details').filter({has:page.getByText('More permissions',{exact:true})});
          await expect(permissions).not.toHaveAttribute('open');
        },{location:path+'?new=1',async after(page){
          await choose(page,'Improve supplier participation');
          const records=page.getByRole('list',{name:'Selected documents'});
          await expect(records.getByRole('listitem')).toHaveCount(2);
          await records.getByRole('button',{name:'Remove Improve supplier participation'}).click();
          await expect(records.getByRole('listitem')).toHaveCount(1);
          await page.getByText('More permissions',{exact:true}).click();
          await expect(page.getByLabel('Read proposals',{exact:true})).toBeVisible();
        }}),
        state('team-scope',async page=>{
          await setExpiry(page);
          await page.getByRole('radio',{name:'Working group',exact:true}).check();
          await page.getByRole('combobox',{name:'Working group',exact:true}).selectOption({label:'Operations'});
          await expect(page.getByRole('region',{name:'Review access'})).toContainText('Operations');
          await expect(page.getByRole('button',{name:'Create grant',exact:true})).toBeEnabled();
        },{location:path+'?new=1',mobile:false}),
        state('grant-created',async page=>{
          await setExpiry(page);
          await choose(page,'Supplier onboarding');
          await page.getByRole('button',{name:'Create grant',exact:true}).click();
          await heading(page,'Grant created');
          const grant=new URL(page.url()).searchParams.get('grant');
          expect(grant).toMatch(/^grant_/);
          const response=await page.request.get('/api/v1/agent-grants');
          expect(response.ok()).toBe(true);
          const {items}=await response.json();
          expect(items.find(({id})=>id===grant)).toMatchObject({ agentId, state:'active', targetIds:['doc_supplier_onboarding'] });
        },{location:path+'?new=1',mobile:false,width:1440,async after(page){
          const id=new URL(page.url()).searchParams.get('grant');
          expect(id).toMatch(/^grant_[a-f0-9-]+$/);
          await page.getByRole('link',{name:'View agent brief'}).click();
          await expect(page).toHaveURL(path+'?grant='+id+'&view=handoff');
          await expect(page.getByLabel('Brief for the agent')).toHaveValue(new RegExp(id));
          const {items}=await (await page.request.get('/api/v1/agent-grants')).json();
          await revoke(items.find((item)=>item.id===id));
          sql(`DELETE FROM agent_grants WHERE id='${id}';`);
        }}),
        state('revoke-grant',async page=>{
          const row=active(page).getByRole('listitem').and(page.locator(`[data-grant-id="${baseline.id}"]`));
          await row.getByText('Revoke',{exact:true}).click();
          await expect(row.getByLabel('Reason for revoking')).toBeVisible();
        },{mobile:false}),
      ] });
    } finally {
      await revoke(baseline);
      expect(baseline.id).toMatch(/^grant_[a-f0-9-]+$/);
      sql(`DELETE FROM agent_grants WHERE id='${baseline.id}';`);
    }
    const liveExpiry = new Date(Math.max(Date.parse(grantExpiry), Date.now() + 75 * 60_000)).toISOString();
    const handoff=await activeGrant(['knowledge:read','knowledge:draft','proposals:read','proposals:draft'],
      ['doc_supplier_onboarding','doc_improve_supplier_participation'],liveExpiry);
    // Pin the grant reference before the agent creates any records against it.
    sql(`UPDATE agent_grants SET id='${handoffId}' WHERE id='${handoff.id}';
      UPDATE agent_grants SET revoked_at=NULL, expires_at='${expiredAt}', revoke_reason=NULL, revision=1 WHERE id='${saved.id}';`);
    handoff.id=handoffId;
    const handoffPath=path+'?grant='+handoff.id+(focused?'&view=handoff':'');
    const connectionBrief = [
      `Connect to ${new URL('/mcp', process.env.TEAMSEED_ACCEPTANCE_ORIGIN)} as ${agentId}.`,
      `Grant ${handoffId} expires at ${grantExpiry}.`,
      'Permissions: Draft revisions, Read documents, Prepare private proposals, Read proposals.',
      'Scope: Improve supplier participation (doc_improve_supplier_participation), Supplier onboarding (doc_supplier_onboarding).',
      'Return exact citations and links to any draft for the sponsor to review.',
    ].join('\n');
    let reviewPath;
    let activeFailure;
    let revokedInBrowser=false;
    try{
      const known=await sponsoredToken('mcp');
      const {client,transport}=sandboxMcpClient(known);
      try{
        await client.connect(transport);
        expect((await client.callTool({name:'teamseed_get_document_version',arguments:{documentId:'doc_supplier_onboarding',versionId:'ver_supplier_onboarding_3'}})).isError).not.toBe(true);
        const doc=await client.callTool({name:'teamseed_draft_version',arguments:{documentId:'doc_supplier_onboarding',baseVersionId:'ver_supplier_onboarding_3',
          idempotencyKey:crypto.randomUUID(),title:'Supplier onboarding',summary:'Retain a precise handoff link after the grant ends.',
          bodyMarkdown:'## Supplier commitment\n\nReview complete applications within 15 business days.',
          links:[{relation:'serves_goal',target:{type:'document',id:'doc_improve_supplier_participation',versionId:'ver_improve_supplier_participation_1'}}]}});
        expect(doc.isError,JSON.stringify(doc.structuredContent)).not.toBe(true);
        const draft=await client.callTool({name:'teamseed_draft_proposal',arguments:{documentId:'doc_supplier_onboarding',baseVersionId:'ver_supplier_onboarding_3',
          candidateVersionId:doc.structuredContent.result.id,idempotencyKey:crypto.randomUUID(),title:'Supplier onboarding retained draft',rationale:'Verify the same candidate after revocation.'}});
        expect(draft.isError,JSON.stringify(draft.structuredContent)).not.toBe(true);
        reviewPath=draft.structuredContent.result.reviewPath;
      }finally{await client.close();}
      sql(`UPDATE agent_grants SET expires_at='${grantExpiry}' WHERE id='${handoffId}';`);
      clearUnreadFixture();
      showThreeUnread(sponsor,'doc_supplier_onboarding','ver_supplier_onboarding_3');

      await capture({variant,cases:[
        state('draft-grant',async page=>{
          await setExpiry(page);
          await page.getByLabel('Draft revisions').check();
          if(focused) await page.getByLabel('Prepare private proposals',{exact:true}).check();
          await selected(page,'Supplier onboarding');
          await expect(page.getByRole('region',{name:'Review access'})).toContainText('A person reviews and sends any proposal the agent prepares.');
        },{location:path+'?documentId=doc_supplier_onboarding'}),
        state('handoff-grant-active',async page=>{
          await heading(page,'Grant created');
          const discovery = await page.request.get('/.well-known/oauth-protected-resource/mcp');
          expect(discovery.ok()).toBe(true);
          const { resource } = await discovery.json();
          expect(connectionBrief.split('\n')[0]).toBe(`Connect to ${resource} as ${agentId}.`);
          await expect(page.getByLabel('Brief for the agent')).toHaveValue(connectionBrief);
          await expect(page.getByRole('button',{name:'Copy brief'})).toBeEnabled();
        },{location:handoffPath,async after(page){
          await page.context().grantPermissions(['clipboard-read','clipboard-write'], { origin: process.env.TEAMSEED_ACCEPTANCE_ORIGIN });
          await page.getByRole('button',{name:'Copy brief'}).click();
          await expect(page.getByRole('status').getByText('Brief copied.')).toBeVisible();
          expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(connectionBrief);
          await page.getByRole('link',{name:'Revoke access'}).click();
          await expect(page).toHaveURL(path+'?revoke='+handoffId+'&view=handoff');
        }}),
        state('handoff-revoke',async page=>{
          if(!focused) await active(page).getByRole('listitem').filter({has:page.getByRole('link',{name:'Supplier onboarding',exact:true})}).getByText('Revoke',{exact:true}).click();
          const reason = page.getByLabel('Reason for revoking');
          await reason.fill('The draft is ready for human review. The assistant’s access can end.');
          await reason.blur();
          await expect(page.getByRole('button',{name:'Revoke grant',exact:true})).toBeVisible();
          if(focused) await expect(page.getByRole('link',{name:'Keep grant',exact:true})).toHaveAttribute('href',handoffPath);
        },{location:focused?path+'?revoke='+handoff.id+'&view=handoff':path,async after(page,{width}){
          if(!focused) return;
          if(width===1440){
            await page.getByRole('link',{name:'Keep grant',exact:true}).click();
            await heading(page,'Grant created');
            return;
          }
          const response=page.waitForResponse((reply)=>reply.request().method()==='POST' && reply.url().endsWith(`/${handoff.id}/revoke`));
          await page.getByRole('button',{name:'Revoke grant',exact:true}).click();
          expect((await response).status()).toBe(200);
          revokedInBrowser=true;
          await heading(page,'Grant revoked');
        }}),
        {state:'restricted-access',role:'applicant',path,status:404,async check(page){
          await heading(page,'Page not found');
          await expect(page.getByText('sponsored-drafter')).toHaveCount(0);
        }},
      ]}).catch((error) => { activeFailure = error; });
    }finally{
      if(!revokedInBrowser) await revoke(handoff);
    }
    await capture({variant:variant+'-history',cases:[state('handoff-grant-history',async page=>{
      await heading(page,'Grant revoked');
      await expect(page.getByRole('link',{name:'Open saved proposal'})).toHaveAttribute('href',reviewPath);
      const entries=await (await page.request.get('/api/v1/agent-grants')).json();
      const stored=entries.items.find(({id})=>id===handoff.id);
      expect(stored.revokedAt).toBe(revokedAt);
      expect(stored.retainedProposalReviews).toContainEqual(expect.objectContaining({path:reviewPath}));
      expect((await page.request.get(reviewPath)).status()).toBe(200);
      const history=page.getByRole('region',{name:focused?'Past grants':'Previous grants'});
      await expect(history.getByRole('link',{name:'Supplier onboarding'}).first()).toBeVisible();
      await expect(history.getByText(/Revoked/).first()).toBeVisible();
    },{location:path+'?revoked='+handoff.id+(focused?'&view=handoff':'')})]});
    if (activeFailure) throw activeFailure;
  } finally { clearUnreadFixture(); await browser.close(); }
}

await withReferenceTime(revokedAt, run);
