import { expect } from '@playwright/test';
import { signIn, submitProvider, submitProviderPassword } from '../../acceptance/browser/sign-in.ts';
import { sql } from './invitation-fixture.mjs';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { showThreeUnread } from '../notice-count-fixture.mjs';

const connections='/work/admin/identity';
const path='/work/admin/identity/recoveries/';
const api='/api/v1/admin/identity-recoveries/';
const refs='docs/mockups/work/admin/identity/identity-recovery-review';
const contextByWidth=new Map();
const proofAt = '2026-12-04T14:05:00.000Z';
const proofExpiry = '2026-12-04T14:20:00.000Z';
const me=async page=>(await (await page.request.get('/api/v1/me')).json());
async function start(page,width){
  const browser=page.context().browser();
  const baseURL=new URL(page.url()).origin;
  const primary=await browser.newPage({baseURL});
  const secondary=await browser.newPage({baseURL});
  contextByWidth.set(width,{primary,secondary});
  await signIn(primary,'/work/account','investor');
  await signIn(secondary,'/work/account','customer');
  const before=await me(primary);
  await primary.getByRole('button',{name:'Link Platfolio',exact:true}).click();
  await primary.getByRole('button',{name:'Continue with Platfolio'}).click();
  await submitProvider(primary,'customer');
  await expect(primary.getByRole('heading',{name:'Identity recovery'})).toBeVisible();
  const account=await me(primary);
  expect(account.identities).toEqual(before.identities);
  const record=account.identityRecoveries.find(item=>['proof_required','review_ready'].includes(item.state));
  expect(record?.id).toMatch(/^recovery_[a-zA-Z0-9-]+$/);
  sql(`UPDATE identity_recovery_proofs SET verified_at=NULL,expires_at=NULL WHERE recovery_id='${record.id}'`);
  await primary.goto("/work/account");
  const context=contextByWidth.get(width);
  Object.assign(context,{id:record.id,before,api:api+record.id,path:path+record.id});
  return context;
}
const heading=(page,name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
const disposition=(page)=>page.getByRole('button',{name:'Keep accounts separate',exact:true});
sql("UPDATE identity_recovery_cases SET workspace_id='visual_recovery_other_workspace';");
showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
await withProfileNames({ 'governance-operator': 'Jordan Rivera' }, () => withReferenceTime(proofAt, () => verify({
  slug:'admin-identity-recovery',variant:'catalog',desktopChromium:true,partialRaster:false,mobileHeight:1400,cases:[
  {state:'one-fresh-proof',role:'operator',path:connections,mockup:{1440:refs+'.png',390:refs+'-mobile.png'},
    reportPath:path+'{recoveryId}', viewportCapture:true, prepareImage:paintWorkspaceAtReferenceWidths,
    async check(page,{width}){
      const {primary,secondary,id,path,api}=await start(page,width);
      expect((await primary.request.get(api)).status()).toBe(403);
      expect((await secondary.goto(path)).status()).toBe(404);
      await page.reload();
      await page.getByRole('region',{name:'Identity recovery cases'}).locator(`a[href$="/${id}"]`).click();
      await heading(page,'Account reconciliation needs verification');
      await expect(page.getByText('Proof pending',{exact:true})).toHaveCount(2);
      const unknown=(await (await page.request.get(api)).json()).proofs;
      expect(unknown.every(({accountSummary})=>!accountSummary)).toBe(true);
      await expect(page.getByText(/Jules Investor|Casey Customer/)).toHaveCount(0);
      await primary.getByRole('button',{name:'Verify Fractal Synapse'}).click();
      await submitProvider(primary,'investor');
      await expect(primary.getByText('Your proof is recorded.')).toBeVisible();
      await page.reload();
      await heading(page,'Account reconciliation needs verification');
      await expect(page.getByText('Proof recorded',{exact:true})).toHaveCount(1);
      await expect(page.getByText('Proof pending',{exact:true})).toHaveCount(1);
      await expect(disposition(page)).toHaveCount(0);
      const proven=(await (await page.request.get(api)).json()).proofs;
      expect(proven.find(({provider})=>provider==='teamseed').accountSummary).toMatchObject({displayName:'Jules Investor'});
      expect(proven.find(({provider})=>provider==='platfolio').accountSummary).toBeUndefined();
      expect(proven.find(({provider})=>provider==='teamseed')).toMatchObject({verifiedAt:proofAt, expiresAt:proofExpiry});
      await expect(page.getByText(/Jules Investor/)).toBeVisible();
      await expect(page.locator('time[datetime="' + proofAt + '"]')).toBeVisible();
      await expect(page.locator('time[datetime="' + proofExpiry + '"]')).toBeVisible();
      await expect(page.getByText('Casey Customer',{exact:true})).toHaveCount(0);
      await withReferenceTime('2026-12-04T14:21:00.000Z', async () => {
        await page.reload();
        await expect(page.getByText('Proof expired',{exact:true})).toBeVisible();
        await expect(page.getByText(/Jules Investor/)).toHaveCount(0);
      });
      await page.reload();
    }},
  {state:'both-proofs-ready',role:'operator',path:connections,async check(page,{width}){
    const {primary,secondary,path,api}=contextByWidth.get(width);
    await page.goto('/work/account');
    const csrf=await page.locator('input[name=csrf]').inputValue();
    const review=await (await page.request.get(api)).json();
    expect(review.state).toBe('proof_required');
    const blocked=await page.request.post(api+'/disposition',{headers:{'Idempotency-Key':crypto.randomUUID(),'X-CSRF-Token':csrf},
      data:{expectedRevision:review.revision,decision:'keep_separate',reason:'The reviewer needs both proofs.',reviewedCategories:review.impacts.map(item=>item.kind)}});
    expect(blocked.status()).toBe(409);
    await secondary.goto('/work/account');
    await secondary.getByRole('button',{name:'Verify Platfolio',exact:true}).click();
    await expect(secondary).toHaveURL(/\/realms\/platfolio-local\//);
    const username=secondary.getByLabel('Username or email',{exact:true});
    if(await username.isVisible()) await username.fill('customer-delegate');
    await submitProviderPassword(secondary,'customer');
    await expect(secondary.getByText('Ready for administrator review.')).toBeVisible();
    await page.goto(path);
    await heading(page,'Both accounts are verified');
    await expect(page.getByText('Proof recorded',{exact:true})).toHaveCount(2);
    const detailed=(await (await page.request.get(api)).json()).proofs;
    expect(detailed.find(({provider})=>provider==='platfolio').accountSummary).toMatchObject({
      displayName:'Casey Customer',holdings:expect.arrayContaining([expect.objectContaining({class:'customer',organizationName:'Pine Signal',capacity:'authorized_representative'})]),
    });
    const directory=(await (await page.request.get('/api/v1/admin/identity-recoveries')).json()).items.find(({id})=>id===contextByWidth.get(width).id);
    expect(directory.proofs.every(({accountSummary})=>!accountSummary)).toBe(true);
    const checkboxes=page.getByRole('group',{name:'Records reviewed'}).getByRole('checkbox');
    await expect(checkboxes).toHaveCount(4);
    for(const category of await checkboxes.all()) await category.check();
    await page.getByLabel('Reason for disposition').fill('Both verified identities and their rights stay separate.');
    const written=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname===api+'/disposition');
    await disposition(page).click();
    const response=await written;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON().reviewedCategories.sort()).toEqual(review.impacts.map(item=>item.kind).sort());
    await heading(page,'Disposition recorded');
    const recorded=await (await page.request.get(api)).json();
    expect(recorded.disposition).toMatchObject({decision:'keep_separate',reason:'Both verified identities and their rights stay separate.'});
    await primary.reload();
    await secondary.reload();
    const account=await me(primary);
    expect(account.identities).toEqual(contextByWidth.get(width).before.identities);
    expect((await me(secondary)).participantId).toBe('customer-delegate');
  },async after(page,{width}){
    const {primary,secondary}=contextByWidth.get(width);
    await primary.context().close();
    await secondary.context().close();
  }},
  {state:'hidden-case',role:'operator',path:path+'unavailable-record',status:404,async check(page){
    await heading(page,'Page not found');
  }},
]})));
