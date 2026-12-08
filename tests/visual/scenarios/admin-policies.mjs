import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { showThreeUnread } from '../notice-count-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';
const path='/work/admin/policies';
const policyId='ver_cooperative_voting_policy_1';
const refs='docs/mockups/work/admin/policies';
const mock=(d,m=d+'-mobile')=>({1440:`${refs}/${d}.png`,390:`${refs}/${m}.png`});
const capture={viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths};
const current=async page=>(await (await page.request.get('/api/v1/voting-policies/'+policyId)).json());
const evaluate=page=>page.getByRole('button',{name:'Test policy',exact:true}).click();
showThreeUnread('governance-operator','doc_cooperative_voting_policy',policyId);
await withProfileNames({'governance-operator':'Jordan Rivera'},()=>verify({slug:'admin-policies',variant:'catalog',desktopChromium:true,partialRaster:false,desktop:[1440,1200],mobileHeight:2400,cases:[
  {state:'policy-in-force',role:'operator',path,mockup:mock('index','mobile'),...capture,async check(page,{width}){
    const summary=page.getByRole('region',{name:'Policy in force'});
    await expect(summary.getByRole('heading',{name:'Cooperative voting policy · v1',exact:true})).toBeVisible();
    for(const share of ['40%','25%','10%']) await expect(summary.getByText(share,{exact:true}).first()).toBeVisible();
    await expect(summary).toContainText('At least 60% combined approval');
    await expect(summary).toContainText('At least 50% of eligible slots in every chamber');
    await expect(summary.getByRole('link',{name:'Read exact policy edition'})).toHaveAttribute('href',`/work/knowledge/doc_cooperative_voting_policy/versions/${policyId}`);
    await expect(summary.getByRole('link',{name:'Draft an amendment'})).toHaveAttribute('href','/work/knowledge/doc_cooperative_voting_policy/revise');
    const jump=summary.getByRole('link',{name:'Test with sample votes'});
    if(width===390) await expect(jump).toHaveAttribute('href','#sample-electorate');
    else await expect(jump).toBeHidden();
  }},
  {state:'sample-outcome',role:'operator',path,mockup:mock('sample-outcome'),...capture,async check(page){
    const before=await current(page);
    const completed=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/v1/voting-policy-evaluations');
    await evaluate(page);
    const response=await completed;
    expect(response.status()).toBe(200);
    expect((await response.json()).outcome).toBe('adopted');
    const result=page.getByRole('status');
    await expect(result).toContainText('72.5% weighted approval');
    await expect(result).toContainText('Quorum met in all four chambers');
    await expect(result.getByRole('listitem').filter({hasText:'Supplier'})).toContainText('75% approval · 18 of 25 voted');
    await page.mouse.move(0,0);
    expect(await current(page)).toEqual(before);
  }},
  {state:'no-quorum-and-rejected',role:'operator',path,async check(page){
    const before=await current(page);
    const supplier=page.getByRole('group',{name:'Supplier',exact:true});
    await supplier.getByLabel('Eligible slots').fill('50');
    await evaluate(page);
    const result=page.getByRole('status');
    await expect(result).toContainText('Quorum was not met in this test');
    await expect(result.getByRole('listitem').filter({hasText:'Supplier'})).toContainText('Below quorum');
    await supplier.getByLabel('Eligible slots').fill('25');
    for(const [name,rejected] of [['Supplier','16'],['Customer','10'],['Employee','10'],['Investor','4']]){
      const chamber=page.getByRole('group',{name,exact:true});
      await chamber.getByLabel('Approve',{exact:true}).fill('0');
      await chamber.getByLabel('Reject',{exact:true}).fill(rejected);
    }
    await evaluate(page);
    await expect(result).toContainText('Rejected in this test');
    expect(await current(page)).toEqual(before);
  }},
  {state:'employee-cannot-evaluate',role:'employee',path,status:404,async check(page){
    await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
    expect((await page.request.get('/api/v1/voting-policies/'+policyId)).status()).toBe(403);
  }},
]}));
