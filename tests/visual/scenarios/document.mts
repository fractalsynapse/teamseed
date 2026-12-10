import { chromium, expect } from '@playwright/test';
import { verify, verifyCopiedCitation } from './screen.mts';
import { sandboxMcpClient, sandboxToken } from '../../acceptance/live-clients.ts';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { ballotFixture, openBallotFor, proposalFixture, session } from './governance-fixture.mts';
import { adoptedStrategy, clearAdoptedStrategy, adoptionEffectiveAt } from './document-adoption-fixture.mts';
import { sql } from './invitation-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
const path='/work/knowledge/';
const strategy='doc_supplier_onboarding';
const goal='doc_improve_supplier_participation';
const browser=await chromium.launch();
let report, earlierReport;
let open, heldBallot, adopted;
try{
  const baseURL=process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
  const page=await browser.newPage({baseURL});
  await signIn(page,'/work/account','employee');
  const {client,transport}=sandboxMcpClient(await sandboxToken('mcp'));
  try{
    await client.connect(transport);
    const earlier=await withReferenceTime('2026-12-22T14:10:00Z',()=>client.callTool({name:'teamseed_record_progress_update',arguments:{
      documentId:goal,versionId:'ver_improve_supplier_participation_1',title:'Mid-December supplier participation report',
      note:'The December 11 result arrived with the December 21 upload. The observation keeps the target that applied on December 11.',
      evidence:[{type:'measure',id:'measure_supplier_review_duration'}],idempotencyKey:crypto.randomUUID(),
    }}));
    expect(earlier.isError).not.toBe(true);
    earlierReport=earlier.structuredContent.result;
    expect(earlierReport).toMatchObject({recordedVia:'mcp',editionNumber:1,documentId:goal});
    const citation=await client.readResource({uri:earlierReport.citationUri});
    expect(JSON.stringify(citation)).toContain(earlierReport.title);
  }finally{await client.close();}
  const token = await sandboxToken('api');
  const response=await withReferenceTime('2026-12-29T13:15:00Z',()=>page.request.post(`/api/v1/documents/${goal}/progress-updates`,{headers:{
    Authorization:`Bearer ${token}`,'Idempotency-Key':crypto.randomUUID(),
  },data:{versionId:'ver_improve_supplier_participation_1',title:'67% within target in December',
    note:'4 of 6 completed reviews met the targets that applied at the time. This reporting window includes reviews before and after the change.',evidence:[]}}));
  expect(response.status()).toBe(201);
  report=await response.json();
  expect(report).toMatchObject({ recordedVia:'api', editionNumber:1,documentTitle:'Improve supplier participation' });
  const operator=await session(browser,'operator');
  const author=await session(browser,'employee');
  open=await openBallotFor(operator,strategy);
  if(!open){
    const proposal=await proposalFixture(author,operator,{title:'Supplier onboarding reader review'});
    open=await ballotFixture(operator,proposal);
    heldBallot=open;
  }
  adopted=await adoptedStrategy(browser,author,operator);
}finally{await browser.close();}
sql(`BEGIN;
  CREATE TABLE visual_official_copy_backup AS
    SELECT id, content FROM governance_editions WHERE id IN ('ver_improve_supplier_participation_1','ver_supplier_onboarding_2','ver_supplier_onboarding_3');
  CREATE TABLE visual_official_date_backup AS
    SELECT version_id, effective_at FROM governance_adoptions WHERE version_id='ver_supplier_onboarding_2';
  CREATE TABLE visual_official_scope_backup AS
    SELECT book.id, book.visibility, book.team_id FROM governance_books AS book
    WHERE book.id<>'${strategy}' AND EXISTS (
      SELECT 1 FROM governance_editions AS edition
      CROSS JOIN LATERAL jsonb_array_elements(edition.content->'links') AS link
      WHERE edition.document_id=book.id AND link->>'relation'='serves_goal' AND link->'target'->>'id'='${goal}'
    );
  UPDATE governance_editions SET content=jsonb_set(content,'{successCriterion}',to_jsonb('At least 80% of complete supplier applications reviewed within the applicable target by Mar 31, 2027.'::text))
    WHERE id='ver_improve_supplier_participation_1';
  UPDATE governance_editions SET content=jsonb_set(content,'{summary}',to_jsonb(CASE
    WHEN id='ver_supplier_onboarding_2' THEN 'Set the application review target at 20 business days.'
    ELSE 'Set a 15-business-day target and give applicants a point of contact.' END))
    WHERE id IN ('ver_supplier_onboarding_2','ver_supplier_onboarding_3');
  UPDATE governance_adoptions SET effective_at='2026-10-10T12:00Z' WHERE version_id='ver_supplier_onboarding_2';
COMMIT;`);
const slug='document';
const root='docs/mockups/work/knowledge/';
const heading=(page,name,level)=>expect(page.getByRole('heading',{name,exact:true,level})).toBeVisible();
const item=(state,doc,files,check,{role='employee',query='',id=doc,...options}={})=>({state,role,path:path+id+query,
  mockup:{1440:root+doc+'/'+files[0]+'.png',390:root+doc+'/'+files[1]+'.png'},viewportCapture:true,check,...options});
const goalCases=[
  item('goal-default',goal,['index','mobile'],async(page)=>{
    await heading(page,'Improve supplier participation',1);
    await heading(page,'Success criterion');
    await expect(page.getByRole('region',{name:'Success criterion'})).toContainText('At least 80% of complete supplier applications');
    await expect(page.getByRole('region',{name:'Related governance documents'}).getByRole('link',{name:'Supplier participation',exact:true}))
      .toHaveAttribute('href',/doc_supplier_participation/);
    await expect(page.getByRole('link',{name:'Read goal updates'})).toHaveAttribute('href',report.path);
    await expect(page.getByRole('link',{name:'Versions',exact:true})).toHaveAttribute('href', `${path}${goal}?tab=versions`);
    await expect(page.getByRole('button',{name:'Copy citation',exact:true})).toBeVisible();
    await expect(page.locator('details').filter({hasText:'Goal text'})).toHaveJSProperty('open',false);
  },{role:'supplier',async after(page) {
    const details=page.locator('details').filter({hasText:'Goal text'});
    await details.locator(':scope > summary').click();
    await expect(details.getByRole('heading',{name:'Goal',exact:true})).toBeVisible();
    const { selectedVersion }=await (await page.request.get(`/api/v1/documents/${goal}`)).json();
    await verifyCopiedCitation(page,page.getByRole('main'),selectedVersion.citationUri);
    await page.getByRole('link',{name:'Versions',exact:true}).click();
    await heading(page,'Version history',2);
  }}),
  item('goal-updates',goal,['updates','updates-mobile'],async(page)=>{
    await heading(page,'Goal updates',2);
    const update=page.getByRole('listitem').filter({has:page.getByRole('heading',{name:report.title,exact:true})}).first();
    await expect(update).toBeVisible();
    await expect(update).toContainText('API');
    await expect(update.getByRole('link',{name:'Goal edition 1',exact:true})).toHaveAttribute('href',/ver_improve_supplier_participation_1$/);
    const earlier=page.getByRole('listitem').filter({has:page.getByRole('heading',{name:earlierReport.title,exact:true})});
    await expect(earlier).toContainText('MCP');
    await expect(earlier.getByRole('link',{name:/measure_supplier_review_duration/})).toHaveAttribute('href','/work/progress/measures/measure_supplier_review_duration');
    await expect(page.getByRole('article',{name:'Cited update'})).toHaveCount(0);
    await expect(update.getByRole('link',{name:'Open exact update',exact:true})).toHaveAttribute('href',report.path);
    await expect(update.getByRole('button',{name:'Copy citation',exact:true})).toBeVisible();
    await expect(update.locator('time')).toHaveAttribute('datetime',report.recordedAt);
    await expect(earlier.locator('time')).toHaveAttribute('datetime',earlierReport.recordedAt);
  },{role:'supplier',query:'?tab=updates',async after(page) {
    const update=page.getByRole('listitem').filter({has:page.getByRole('heading',{name:report.title,exact:true})}).first();
    await verifyCopiedCitation(page,update,report.citationUri);
    await update.getByRole('link',{name:'Open exact update',exact:true}).click();
    await expect(page.getByRole('article',{name:'Cited update'})).toBeFocused();
  }}),
  {state:'exact-update',role:'employee',path:report.path,async check(page){
    const row=page.getByRole('article',{name:'Cited update'});
    await expect(row.getByRole('heading',{name:report.title})).toBeVisible();
    await expect(row).toBeFocused();
    await expect(row.getByRole('link',{name:'Read exact goal edition'})).toHaveAttribute('href',/ver_improve_supplier_participation_1$/);
  }},
];
const readerCases=[
  item('strategy-default',strategy,['index','mobile'],async(page,{width})=>{
    await heading(page,'Supplier onboarding',1);await heading(page,'Strategy text',2);
    await expect(page.getByRole('region',{name:'Measure targets'})).toContainText('≤ 15 business days');
    await expect(page.getByRole('link',{name:'Progress',exact:true}).and(page.getByRole('navigation',{name:'Edition view'}).locator('a'))).toHaveAttribute('href',path+strategy+'/progress');
    await expect(page.getByRole('heading',{name:'Onboarding commitment'})).toBeVisible();
    await expect(page.getByRole('link',{name:'View ballot'})).toHaveAttribute('href',open.path);
    await expect(page.getByRole('region',{name:'Related governance documents'}).getByRole('link',{name:'Improve supplier participation'}))
      .toHaveAttribute('href',path+goal);
    await expect(page.getByText('The proposal is open for voting.',{exact:true})).toBeVisible();
    await expect(page.locator('[data-edition-contents]')).toHaveJSProperty('open',width===1440);
  },{role:'supplier',async after(page) {
    const contents=page.getByRole('navigation',{name:'Contents',exact:true});
    if (!await contents.isVisible()) await page.locator('[data-edition-contents] summary').click();
    await contents.getByRole('link',{name:'Onboarding commitment',exact:true}).click();
    await expect(page).toHaveURL(/#onboarding-commitment$/);
    await page.getByRole('link',{name:'View ballot',exact:true}).click();
    await expect(page).toHaveURL(new URL(open.path,page.url()).href);
  }}),
  item('versions',strategy,['versions','versions-mobile'],async(page)=>{
    await heading(page,'Version history',2);
    await expect(page.getByText('Voting is open. Version 3 is in force.',{exact:true})).toBeVisible();
    const review=page.getByRole('link',{name:'Review proposal',exact:true});
    await expect(review).toHaveAttribute('href',/\/work\/governance\/proposals\/[\w-]+$/);
    const proposalId=new URL(await review.getAttribute('href'),'http://localhost').pathname.split('/').at(-1);
    const detail=await (await page.request.get(`/api/v1/proposals/${proposalId}`)).json();
    expect(detail.proposal).toMatchObject({ballotId:open.id,candidateVersionId:open.candidateVersionId});
    const previousEdition=page.getByRole('link',{name:'Version 3',exact:true});
    const more=page.getByRole('link',{name:'More versions',exact:true});
    while(!await previousEdition.count()&&await more.count()) await more.click();
    await expect(previousEdition).toHaveAttribute('href',/ver_supplier_onboarding_3$/);
    await expect(page.getByRole('link',{name:'Version 2',exact:true})).toHaveAttribute('href',/ver_supplier_onboarding_2$/);
    await expect(page.getByRole('link',{name:'View adoption decision'})).toHaveCount(0);
    expect((await (await page.request.get(`/api/v1/documents/${strategy}/versions`)).json()).items)
      .toEqual(expect.arrayContaining([expect.objectContaining({id:'ver_supplier_onboarding_3',decisionId:null})]));
  },{role:'supplier',query:'?tab=versions'}),
  item('versions-after-adoption',strategy,['versions-after-adoption','versions-after-adoption-mobile'],async(page)=>{
    await heading(page,'Version history',2);
    await expect(page.getByRole('link',{name:'Version 4',exact:true})).toHaveAttribute('href',adopted.version.path);
    await expect(page.getByRole('link',{name:'Version 3',exact:true})).toHaveAttribute('href',`${path}${adopted.documentId}/versions/${adopted.baseVersionId}`);
    await expect(page.getByRole('link',{name:'Version 2',exact:true})).toHaveAttribute('href',`${path}${adopted.documentId}/versions/${adopted.priorVersionId}`);
    await expect(page.getByRole('link',{name:'Compare with v3',exact:true})).toHaveAttribute('href',`${adopted.version.path}?tab=changes`);
    await expect(page.getByText('Historical',{exact:true})).toHaveCount(2);
    await expect(page.locator(`time[datetime="${adoptionEffectiveAt}"]`)).toHaveCount(2);
    await expect(page.getByRole('link',{name:'View adoption decision'})).toHaveAttribute('href',adopted.decision.path);
  },{id:adopted.documentId,query:'?tab=versions',async after(page) {
    await page.getByRole('link',{name:'View adoption decision'}).click();
    await expect(page).toHaveURL(new URL(adopted.decision.path,page.url()).href);
    await expect(page.getByRole('region',{name:'Decision record'}).getByRole('link',{name:'Adopted strategy · v4',exact:true}))
      .toHaveAttribute('href',adopted.version.path);
  }}),
  {state:'publisher',role:'operator',path:path+strategy,async check(page){
    await expect(page.getByRole('link',{name:'Preview public edition',exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Propose revision',exact:true})).toBeVisible();
  }},
  {state:'restricted',role:'applicant',path:path+strategy,status:404,async check(page){await heading(page,'Page not found',1);}},
  {state:'hidden-scope',role:'supplier',path:path+'doc_supplier_review_handoff',status:404,async check(page){await heading(page,'Page not found',1);}},
];
const roles=['employee-author','supplier-delegate'];
for(const role of roles) showThreeUnread(role,strategy,'ver_supplier_onboarding_3');
try {
  const options={slug,desktopChromium:true,desktop:[1440,1600],mobileHeight:2500};
  await withProfileNames(Object.fromEntries(roles.map(role=>[role,'Avery Chen'])),async()=>{
    const failures=[];
    sql("UPDATE governance_books SET visibility='team',team_id='team_audit_hidden' WHERE id IN (SELECT id FROM visual_official_scope_backup)");
    try {
      await verify({...options,variant:'goal-reader',cases:goalCases});
    } catch (error) {
      failures.push(error);
    } finally {
      sql('UPDATE governance_books AS book SET visibility=backup.visibility,team_id=backup.team_id FROM visual_official_scope_backup AS backup WHERE book.id=backup.id');
    }
    await verify({...options,variant:'reader-and-history',cases:readerCases}).catch(error=>failures.push(error));
    if (failures.length) throw new AggregateError(failures,'Official document interactions failed.');
  });
} finally {
  clearUnreadFixture();
  sql(`BEGIN;
    UPDATE governance_editions AS edition SET content=backup.content
      FROM visual_official_copy_backup AS backup WHERE edition.id=backup.id;
    UPDATE governance_adoptions AS adoption SET effective_at=backup.effective_at FROM visual_official_date_backup AS backup WHERE adoption.version_id=backup.version_id;
    DROP TABLE visual_official_copy_backup, visual_official_date_backup, visual_official_scope_backup;
  COMMIT;`);
  const reportIds=[report.id,earlierReport.id].filter(id=>/^[\w-]+$/.test(id));
  sql(`DELETE FROM progress_updates WHERE id IN (${reportIds.map(id=>`'${id}'`).join(',')});`);
  if(heldBallot){
    const cleanup=await chromium.launch();
    try{
      const operator=await session(cleanup,'operator');
      await operator.write('cancelBallot',{candidateVersionId:heldBallot.candidateVersionId,
        reason:'Complete the disposable reader fixture.'},{ballotId:heldBallot.id});
    }finally{ await cleanup.close(); }
  }
  clearAdoptedStrategy();
}
