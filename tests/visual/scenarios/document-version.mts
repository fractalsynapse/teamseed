import { chromium, expect } from '@playwright/test';
import { verify, verifyCopiedCitation } from './screen.mts';
import { clearReaderFixture, doc, originalStrategy as original, stageReaderFixture } from './saved-revision-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { finalizeDocumentAdoption } from './document-adoption-fixture.mts';
import { session, submitCandidate } from './governance-fixture.mts';
import { sandboxMcpClient, sandboxToken } from '../../acceptance/live-clients.ts';
const policy='doc_cooperative_voting_policy';
const root='docs/mockups/work/knowledge/';
const path='/work/knowledge/';
stageReaderFixture({stageAdoption:false});
let decision;
let agentComparison;
async function compareThroughMcp() {
  const {client,transport}=sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const result=await client.callTool({name:'teamseed_compare_versions',arguments:{
      documentId:doc,versionId:'ver_parity_reader_4',baseVersionId:'ver_parity_reader_3',
    }});
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent.result).toMatchObject({
      baseVersion:{id:'ver_parity_reader_3'},candidateVersion:{id:'ver_parity_reader_4',decisionId:decision.id},
    });
    return result.structuredContent.result;
  } finally {
    await client.close();
  }
}
async function adoptReaderEdition() {
  const browser=await chromium.launch();
  try {
    const author=await session(browser,'employee');
    const operator=await session(browser,'operator');
    const version=await author.read('getDocumentVersion',{documentId:doc,versionId:'ver_parity_reader_4'});
    const proposal=await submitCandidate(author,operator,{
      documentId:doc,baseVersionId:'ver_parity_reader_3',candidateVersionId:version.id,title:'Supplier onboarding revision',
    });
    return await finalizeDocumentAdoption(browser,author,operator,{version,proposal});
  } finally {
    await browser.close();
  }
}
function item(state,referenced,desktop,mobile,check,options={}){
  const prefix=referenced==='policy'?policy+'/versions/ver_cooperative_voting_policy_1':original+'/versions/ver_supplier_onboarding_'+referenced;
  const actual=referenced==='policy'?prefix:doc+'/versions/ver_parity_reader_'+referenced;
  return {state,role:'employee',path:path+actual,mockup:{1440:root+prefix+'/'+desktop+'.png',390:root+prefix+'/'+mobile+'.png'},viewportCapture:true,check,...options};
}
const heading=(page,name,level)=>expect(page.getByRole('heading',{name,exact:true,level})).toBeVisible();
const version=(n)=>path+doc+'/versions/ver_parity_reader_'+n;
async function checkStrategyEdition(page,number,target) {
  const main=page.getByRole('main');
  await expect(main.getByRole('region',{name:'Measure targets'})).toContainText(target+' business days');
  await expect(main.getByRole('link',{name:'Improve supplier participation',exact:true})).toHaveAttribute('href',
    path+'doc_improve_supplier_participation/versions/ver_improve_supplier_participation_1');
  if(number===5) return;
  for(const [label,tab] of [['Updates','updates'],['Changes','changes']]) {
    await expect(main.getByRole('link',{name:label,exact:true})).toHaveAttribute('href',version(number)+'?tab='+tab);
  }
}
const cases=[
  item('policy','policy','index','mobile',async(page)=>{
    await heading(page,'Cooperative voting policy',1);
    await expect(page.getByRole('region',{name:'Chambers'}).getByRole('list',{name:'Chamber shares'}).getByRole('listitem')).toHaveCount(4);
    await expect(page.getByRole('link',{name:'Draft an amendment'})).toHaveAttribute('href',path+policy+'/revise');
    await expect(page.getByRole('link',{name:'Test with sample votes'})).toHaveAttribute('href','/work/admin/policies#sample-electorate');
    await expect(page.getByText('At least 60% combined approval',{exact:true})).toBeVisible();
    await expect(page.getByText('At least 50% of eligible slots in every chamber',{exact:true})).toBeVisible();
  },{role:'operator',async after(page) {
    const chambers = page.getByRole('region', { name: 'Chambers' });
    await chambers.locator('summary').filter({ hasText: 'Supplier' }).press('Enter');
    await expect(chambers.locator('details[open]').getByText('Share of the combined result')).toBeVisible();
    const full=page.locator('details').filter({has:page.getByText('Full document',{exact:true})});
    await full.locator(':scope > summary').click();
    await expect(full.getByRole('heading',{name:'Decision rule',exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Version history',exact:true})).toHaveAttribute('href',path+policy+'?tab=versions');
  }}),
  item('historical-reader',3,'index','mobile',async(page)=>{
    await heading(page,'Version 4 is in force',2);
    await expect(page.getByRole('link',{name:'Read the edition in force'})).toHaveAttribute('href',version(4));
    const replacement=await (await page.request.get(`/api/v1/documents/${doc}/versions/ver_parity_reader_4`)).json();
    await expect(page.locator('aside').filter({hasText:'This historical edition was replaced on'}).locator('time'))
      .toHaveAttribute('datetime',replacement.effectiveAt);
    await checkStrategyEdition(page,3,15);
    await expect(page.getByRole('link',{name:'Export this strategy'})).toHaveCount(0);
  },{role:'supplier'}),
  item('current-reader',4,'index','mobile',async(page)=>{
    await heading(page,'Supplier onboarding',1);
    await checkStrategyEdition(page,4,10);
    await expect(page.getByRole('link',{name:'Export this strategy'})).toHaveAttribute('href',path.slice(0,-1)+'/exports?documentId='+doc);
    await expect(page.getByRole('link',{name:'View adoption decision',exact:true})).toHaveAttribute('href',decision.path);
    await expect(page.locator('main ins, main del')).toHaveCount(0);
  },{role:'supplier'}),
  item('comparison',4,'comparison','comparison-mobile',async(page,{width})=>{
    await heading(page,'Changes from v3 to v4',2);
    const selector=page.getByRole('combobox',{name:'Compare with'});
    await expect(selector).toHaveValue('ver_parity_reader_3');
    await expect(selector.locator('option[value="ver_parity_reader_6"]')).toHaveCount(0);
    await expect(page.getByText('6 sections affected · 2 changed · 2 added · 1 removed · 1 moved',{exact:true})).toBeVisible();
    const summary=page.getByRole('navigation',{name:'Changed sections'});
    if(width===1440){
      for(const label of ['Onboarding commitment','Application follow-up','Review ownership and escalation','Weekly status email','Measurement and reporting'])
        await expect(summary.getByRole('link',{name:new RegExp(label)})).toBeVisible();
    }else await expect(summary).toBeHidden();
    await expect(page.getByText('≤ 15 business days → ≤ 10 business days',{exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Document',exact:true})).toHaveAttribute('href',version(4));
    await expect(page.getByRole('link',{name:'View adoption decision',exact:true})).toHaveAttribute('href',decision.path);
    await expect(page.locator('main ins').count()).resolves.toBeGreaterThan(0);
    await expect(page.locator('main del').count()).resolves.toBeGreaterThan(0);
    const api=await page.request.get(`/api/v1/documents/${doc}/versions/ver_parity_reader_4/comparison?baseVersionId=ver_parity_reader_3`);
    expect(api.status()).toBe(200);
    const compared=await api.json();
    for (const key of ['baseVersion','candidateVersion']) {
      expect(compared[key]).toMatchObject({
        id:agentComparison[key].id,bodyMarkdown:agentComparison[key].bodyMarkdown,measureTargets:agentComparison[key].measureTargets,
      });
    }
  },{path:version(4)+'?tab=changes',role:'supplier',async after(page,{width}) {
    if(width===390){
      await page.getByText('Jump to a section',{exact:true}).click();
      await expect(page.getByRole('navigation',{name:'Changed sections'}).getByRole('link',{name:/Application follow-up/})).toBeVisible();
    }
    await page.getByRole('combobox',{name:'Compare with'}).selectOption('ver_parity_reader_2');
    await page.getByRole('button',{name:'Compare',exact:true}).click();
    await expect(page).toHaveURL(/baseVersionId=ver_parity_reader_2/);
    await heading(page,'Changes from v2 to v4',2);
  }}),
  item('candidate-reader',5,'candidate-reader','candidate-reader-mobile',async(page)=>{
    await expect(page.getByText('Strategy · Candidate v5',{exact:true})).toBeVisible();
    await heading(page,'Application follow-up');
    await heading(page,'Review ownership and escalation');
    await expect(page.locator('main ins, main del')).toHaveCount(0);
    await checkStrategyEdition(page,5,10);
    await expect(page.getByRole('button',{name:'Copy citation',exact:true})).toBeVisible();
  },{role:'supplier',async after(page) {
    const response=await page.request.get(`/api/v1/documents/${doc}/versions/ver_parity_reader_5`);
    expect(response.status()).toBe(200);
    await verifyCopiedCitation(page,page.getByRole('main'),(await response.json()).citationUri);
  }}),
  {state:'explicit-base',role:'employee',path:version(4)+'?tab=changes&baseVersionId=ver_parity_reader_2',async check(page){
    await heading(page,'Changes from v2 to v4',2);
    await expect(page.getByRole('link',{name:'Read version 2',exact:true})).toHaveAttribute('href',version(2));
  }},
  {state:'oldest-edition',role:'supplier',path:version(2),async check(page){
    await heading(page,'Version 4 is in force',2);
    await expect(page.locator('aside').filter({hasText:'This historical edition was replaced on'}).locator('time'))
      .toHaveAttribute('datetime','2026-11-10T12:00:00.000Z');
  }},
  {state:'no-policy-operator-controls',role:'supplier',path:path+policy+'/versions/ver_cooperative_voting_policy_1',async check(page){
    await expect(page.getByRole('region',{name:'Policy in force'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Draft an amendment'})).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Test with sample votes'})).toHaveCount(0);
  }},
  {state:'review-candidate',role:'operator',path:version(6),async check(page){await heading(page,'Supplier onboarding',1);}},
  {state:'hidden-candidate',role:'supplier',path:version(6),status:404,async check(page){await heading(page,'Page not found',1);}},
  {state:'hidden-base',role:'supplier',path:version(4)+'?tab=changes&baseVersionId=ver_parity_reader_6',status:404,async check(page){await heading(page,'Page not found',1);}},
];
const roles={'employee-author':'Avery Chen','supplier-delegate':'Avery Chen','governance-operator':'Jordan Rivera'};
try {
  decision=await adoptReaderEdition();
  agentComparison=await compareThroughMcp();
  for(const role of Object.keys(roles)) showThreeUnread(role,original,'ver_supplier_onboarding_3');
  await withProfileNames(roles,()=>verify({slug:'document-version',variant:'exact-reader-and-comparison',cases,
    desktopChromium:true,desktop:[1440,2100],mobileHeight:3100}));
} finally {
  clearUnreadFixture();
  clearReaderFixture();
}
