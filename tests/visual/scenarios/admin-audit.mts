import { chromium, expect } from '@playwright/test';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { withProfileNames } from '../profile-names.ts';
import { session } from './governance-fixture.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import {
  argumentBody, argumentId, argumentTitle, arrangeModerationFor, decisionId, documentId, proposalId,
  restoredEvent, restrictedEvent, revisionId, slug, stageAudit, version4,
} from './admin-audit-fixture.mts';

const path = '/work/admin/audit';
const refs = 'docs/mockups/work/admin/audit';
const mock = (d,m=d+'-mobile') => ({1440:`${refs}/${d}.png`,390:`${refs}/${m}.png`});
const capture = {viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths};
const handoffParams = new URLSearchParams({proposalId,candidateVersionId:version4});
const handoffPath = path+'?'+handoffParams;
const moderationParams = new URLSearchParams({argumentId});
const moderationPath = path+'?'+moderationParams;
const edition = sitePath('document-version',{documentId,versionId:version4});
const publicEdition = sitePath('public-version',{slug,versionId:version4});
const review = sitePath('proposal-review',{proposalId})+'?'+new URLSearchParams({candidateVersionId:version4});
const argumentPath = sitePath('proposal',{proposalId})+'?'+new URLSearchParams({tab:'arguments',candidateVersionId:version4,argumentId,argumentRevisionId:revisionId});
const recent = page => page.getByRole('region',{name:'Recent events'});
const pager = page => page.getByRole('navigation',{name:'Audit pages'});
const candidate = {versionId:version4,number:4,title:'Supplier onboarding',path:edition};

async function checkAuditProjection(operator, publication) {
  const list=await operator.read('listAuditEvents',{},new URLSearchParams({limit:'5'}));
  expect(list.items.map(({event})=>event)).toEqual(['publication.published','ballot.finalized','authority_grant.revoked',
    'identity_connection.checked','proposal.candidate_saved']);
  expect(list.items[0]).toMatchObject({target:{id:publication.id,versionId:version4},reviewPath:publicEdition,
    targetLabel:'Supplier onboarding · Edition 4'});
  expect(list.items[1]).toMatchObject({id:'evt_decision_v4',target:{id:decisionId,versionId:version4},
    targetLabel:'Supplier onboarding · v4',reviewPath:sitePath('decision',{decisionId}),candidate});
  expect(list.items[2]).toMatchObject({targetLabel:'Taylor Reed'});
  expect(list.items[3]).toMatchObject({targetLabel:'Platfolio',reviewPath:sitePath('admin-identity')});
  expect(list.items[4]).toMatchObject({actorId:'sponsored-drafter',onBehalfOfId:'employee-author',onBehalfOfLabel:'Avery Chen'});
  const handoff=await operator.read('listAuditEvents',{},handoffParams);
  expect(handoff.items.map(({id})=>id)).toEqual(['evt_handoff_review','evt_handoff_save']);
  for (const event of handoff.items) expect(event).toMatchObject({target:{id:proposalId,versionId:version4},candidate,reviewPath:review});

  arrangeModerationFor('history');
  const check = new URLSearchParams({argumentId,limit:'1'});
  const first=await operator.read('listAuditEvents',{},check);
  expect(first.items[0]).toMatchObject({id:restoredEvent,result:'visible',previousVisibility:'restricted',candidate,reviewPath:argumentPath});
  expect(first.nextCursor).toBeTruthy();
  check.set('cursor',first.nextCursor);
  const second=await operator.read('listAuditEvents',{},check);
  expect(second.items[0]).toMatchObject({id:restrictedEvent,result:'restricted',previousVisibility:'visible',candidate,reviewPath:argumentPath});
  for (const params of [{argumentId,proposalId},{candidateVersionId:version4},{limit:'1',cursor:first.nextCursor}]) {
    expect((await operator.page.request.get('/api/v1/admin/audit?'+new URLSearchParams(params))).status()).toBe(400);
  }
  expect(await operator.read('listAuditEvents',{},new URLSearchParams({argumentId:'argument_unavailable'}))).toEqual({items:[],nextCursor:null});
}

const cases = [
  {state:'default',role:'operator',path,mockup:mock('index','mobile'),...capture,before(){arrangeModerationFor('directory');},async check(page){
    await expect(recent(page).getByRole('listitem')).toHaveCount(5);
    await expect(pager(page).getByRole('link',{name:'Next page'})).toBeVisible();
  },async after(page){
    const row=recent(page).getByRole('listitem').filter({hasText:'Public edition published'});
    await row.locator('summary').click();
    await expect(row.getByRole('link',{name:'Supplier onboarding · Edition 4'})).toHaveAttribute('href',publicEdition);
  }},
  {state:'event-details',role:'operator',path,mockup:mock('event-details'),...capture,async check(page){
    const row=recent(page).getByRole('listitem').filter({hasText:'Ballot finalized'});
    await row.locator('summary').click();
    await expect(row.getByText('Outcome',{exact:true})).toBeVisible();
    await expect(row.getByRole('link',{name:'Supplier onboarding · v4',exact:true})).toHaveAttribute('href',sitePath('decision',{decisionId}));
    await expect(row.getByRole('link',{name:'Supplier onboarding · Candidate v4'})).toHaveAttribute('href',edition);
    for (const id of ['evt_decision_v4','governance-operator',decisionId,version4]) await expect(row.getByText(id,{exact:true})).toBeVisible();
    await row.locator('summary').evaluate(element=>element.blur());
  }},
  {state:'agent-handoff-events',role:'operator',path:handoffPath,reportPath:path+'?proposalId={proposalId}&candidateVersionId={versionId}',
    mockup:mock('agent-handoff-events'),...capture,async check(page){
      const region=page.getByRole('region',{name:'Handoff audit'});
      const submitted=region.getByRole('article').filter({hasText:'Proposal submitted for review'});
      const saved=region.getByRole('article').filter({hasText:'Private proposal saved'});
      await expect(submitted.getByRole('link').first()).toHaveAttribute('href',review);
      await expect(saved.getByText('sponsored-drafter',{exact:true})).toBeVisible();
      await expect(saved.getByText('Avery Chen',{exact:true})).toBeVisible();
      await expect(saved.getByRole('link').last()).toHaveAttribute('href',edition);
    },async after(page){
      const saved=page.getByRole('article').filter({hasText:'Private proposal saved'});
      await saved.locator('summary').click();
      await expect(saved).toContainText('evt_handoff_save · sponsored-drafter · employee-author · '+proposalId+' · '+version4);
    }},
  {state:'argument-visibility-event',role:'operator',path:moderationPath,reportPath:path+'?argumentId={argumentId}',
    mockup:mock('argument-visibility-event'),...capture,before(){arrangeModerationFor('history');},async check(page){
      const region=page.getByRole('region',{name:'Moderation events'});
      await expect(region.getByRole('article')).toHaveCount(2);
      const restored=region.getByRole('article').filter({hasText:'Argument visibility restored'});
      const restricted=region.getByRole('article').filter({hasText:'Argument visibility restricted'});
      await expect(restored.getByText('Restricted → Visible',{exact:true})).toBeVisible();
      await expect(restricted.getByText('Visible → Restricted',{exact:true})).toBeVisible();
      await expect(restored.getByText(revisionId,{exact:true})).toBeVisible();
      await expect(restored.getByRole('link',{name:argumentTitle,exact:true})).toHaveAttribute('href',argumentPath);
    },async after(page){
      await page.getByRole('link',{name:argumentTitle,exact:true}).first().click();
      const dialog=page.getByRole('dialog',{name:argumentTitle});
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(argumentBody,{exact:true})).toBeVisible();
    }},
  {state:'next-page',role:'operator',path,before(){arrangeModerationFor('directory');},async check(page){
    const previous=await recent(page).getByRole('listitem').allTextContents();
    await pager(page).getByRole('link',{name:'Next page'}).click();
    await expect(page).toHaveURL(/cursor=/);
    expect(await recent(page).getByRole('listitem').allTextContents()).not.toEqual(previous);
    await pager(page).getByRole('link',{name:'Previous page'}).click();
    await expect(page).toHaveURL(path);
    await expect(recent(page).getByRole('listitem')).toHaveCount(5);
  }},
  {state:'hidden-handoff',role:'employee',path:handoffPath,status:404,async check(page){
    await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
    expect((await page.request.get('/api/v1/admin/audit')).status()).toBe(403);
  }},
];

await withProfileNames({'governance-operator':'Jordan Rivera','employee-author':'Avery Chen','platfolio-observer':'Taylor Reed'},async()=>{
  const browser=await chromium.launch();
  try {
    const operator=await session(browser,'operator');
    const publication=await stageAudit(operator);
    arrangeModerationFor('directory');
    await checkAuditProjection(operator,publication);
    await verify({slug:'admin-audit',variant:'catalog',desktopChromium:true,partialRaster:false,desktop:[1440,1600],mobileHeight:1800,cases});
    for (const visibility of ['restricted','visible']) {
      const changed=await operator.write('moderateArgument',{visibility,reason:'Verify newly recorded moderation evidence.'},{proposalId,argumentId});
      const audit=await operator.read('listAuditEvents',{},new URLSearchParams({argumentId,limit:'1'}));
      expect(audit.items[0]).toMatchObject({occurredAt:changed.recordedAt,result:visibility,
        previousVisibility:visibility==='restricted'?'visible':'restricted',candidate,reviewPath:argumentPath});
    }
    await operator.write('withdrawEdition',{versionId:version4,reason:'Check authorized audit navigation after withdrawal.'},{publicationId:publication.id});
    const audit=await operator.read('listAuditEvents',{},new URLSearchParams({limit:'100'}));
    expect(audit.items.find(({event,target})=>event==='publication.published'&&target.id===publication.id)).toMatchObject({
      reviewPath:sitePath('admin-publications')+'?'+new URLSearchParams({record:publication.id}),
    });
    expect((await operator.page.request.get(publicEdition)).status()).toBe(404);
  } finally {
    await browser.close();
  }
});
