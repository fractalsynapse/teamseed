import { artifacts } from '../session.mts';
import { chromium,expect } from '@playwright/test';
import { readFile,writeFile } from 'node:fs/promises';
import { expectViewportContent, paintWorkspaceAtReferenceWidths,verify } from './screen.mts';
import { ballotFixture,session,submitCandidate } from './governance-fixture.mts';
import { sandboxMcpClient,sponsoredToken } from '../../acceptance/live-clients.ts';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture,showThreeUnread } from '../notice-count-fixture.mts';
import { clearReviewElectorate,reviewSlotCounts,stageReviewElectorate } from './proposal-review-electorate.mts';
import { sql } from '../db.mts';
import { clearReviewStrategies,stageReviewStrategies } from './proposal-review-strategies.mts';
import { bookSections } from '../../../packages/ui/src/work/book-sections.ts';
const stateFile=new URL('proposal-review-fixtures-approved-014.json', artifacts('./'));
const refs='docs/mockups/work/governance/proposals/pr_supplier_onboarding_v4/review';
const mock=(desktop,mobile=desktop+'-mobile')=>({1440:`${refs}/${desktop}.png`,390:`${refs}/${mobile}.png`});
const reviewerId='platfolio-observer';
const reviewerTeam='team_supplier_operations';
const scopedReviewer={role:'team-reviewer',signInAs:'observer'};
const browser=await chromium.launch();
let fixtures;
try {
  fixtures=JSON.parse(await readFile(stateFile,'utf8').catch(()=>'null'));
  if(!fixtures){
    const author=await session(browser,'employee');
    const operator=await session(browser,'operator');
    const {record,replacement:later}=JSON.parse(await readFile(new URL('proposal-fixtures-approved-014-'+process.env.TEAMSEED_AUDIT_PROJECT+'.json', artifacts('./')),'utf8'));
    const documentId=record.version.documentId;
    const candidateVersionId=record.version.id;
    const baseVersionId=record.base.id;
    const body=record.version.bodyMarkdown;
    const notes='Please clarify who sends the applicant update when the primary reviewer is unavailable.';
    const candidate={documentId,candidateVersionId,baseVersionId,title:record.proposal.title,rationale:record.proposal.rationale};
    const pending=()=>submitCandidate(author,operator,{...candidate,deliberate:false});
    const returnForChanges=(proposal)=>operator.write('requestProposalChanges',{candidateVersionId:proposal.candidateVersionId,expectedRevision:proposal.revision,notes},{proposalId:proposal.id});
    const revisionInput={baseVersionId,title:record.version.title,summary:'Clarify the application handoff.',measureTargetChanges:record.version.measureTargets,
      links:record.version.links.map(({relation,target})=>({relation,target}))};
    const returned=await returnForChanges(await pending());
    const resub=await returnForChanges(await pending());
    const replacing=await author.write('replaceProposalCandidate',{candidateVersionId:later.id,expectedCandidateVersionId:resub.candidateVersionId,
      rationale:'Avery clarified who sends updates when the assigned reviewer is away.'},{proposalId:resub.id});
    const resubmitted=await author.write('sendProposalForReview',{candidateVersionId:later.id,expectedRevision:replacing.revision},{proposalId:resub.id});
    sql(`UPDATE proposal_review_notes SET created_at='2026-11-26T17:00:00Z' WHERE proposal_id IN ('${returned.id}','${resub.id}');`);
    const deliberate={...record,proposal:await submitCandidate(author,operator,{...candidate,title:'Supplier onboarding revision'})};
    const {electorate:reviewElectorate}=await operator.read('previewBallot',{proposalId:deliberate.proposal.id},
      new URLSearchParams({candidateVersionId}));
    const book=await author.write('createDocument',{type:'guide',title:'Supplier application checklist'},{},201);
    const guide=await author.write('createDocumentVersion',{baseVersionId:null,title:'Supplier application checklist',summary:'Record the application contacts.',
      bodyMarkdown:'## Applicant follow-up\n\nConfirm a point of contact for each applicant.',links:[]},{documentId:book.id},201);
    const scheduleProposal=await author.write('createProposal',{documentId:book.id,candidateVersionId:guide.id,baseVersionId:null,
      title:guide.title,rationale:'Standardize the application checklist.'},{},201);
    const scheduleReview=await author.write('sendProposalForReview',{candidateVersionId:guide.id,expectedRevision:scheduleProposal.revision},{proposalId:scheduleProposal.id});
    const scheduledCandidate=await operator.write('openDeliberation',{candidateVersionId:guide.id,expectedRevision:scheduleReview.revision},{proposalId:scheduleReview.id});
    const preview=await operator.read('previewBallot',{proposalId:scheduleReview.id},new URLSearchParams({candidateVersionId:guide.id}));
    const before=new Date(Date.now()+86_400_000).toISOString(), after=new Date(Date.now()+172_800_000).toISOString();
    const savedPinned=await author.write('createDocumentVersion',{baseVersionId:null,title:guide.title,summary:'Record a backup contact.',
      bodyMarkdown:'## Applicant follow-up\n\nAdd a backup contact to the applicant record.',links:[],
      draftReviewContext:{proposalId:scheduledCandidate.id,candidateVersionId:guide.id}},{documentId:book.id},201);
    const pinned=await operator.write('openBallot',{candidateVersionId:guide.id,policyVersionId:preview.policy.id,opensAt:before,closesAt:after,
      effectiveAtIfAdopted:after},{proposalId:scheduleReview.id},201);
    const strategies=stageReviewStrategies(record);
    const copyInput=({documentId,baseVersionId})=>({...revisionInput,baseVersionId,
      measureTargetChanges:record.version.measureTargets.map(({measureId,...target})=>({measureId:documentId+'_'+measureId,...target}))});
    const teamReview=strategies.team_review;
    sql(`UPDATE governance_books SET team_id='${reviewerTeam}', visibility='team' WHERE id='${teamReview.documentId}';`);
    const teamCandidate=await author.write('createDocumentVersion',{...copyInput(teamReview),bodyMarkdown:body},{documentId:teamReview.documentId},201);
    const ready=await submitCandidate(author,operator,{...candidate,...teamReview,candidateVersionId:teamCandidate.id,deliberate:false});
    const pinnedStrategy=strategies.pinned_ballot;
    const strategyVersion=await author.write('createDocumentVersion',{...copyInput(pinnedStrategy),bodyMarkdown:body},{documentId:pinnedStrategy.documentId},201);
    const strategyProposal=await submitCandidate(author,operator,{...pinnedStrategy,candidateVersionId:strategyVersion.id,
      title:'Supplier onboarding revision',rationale:candidate.rationale});
    const strategyDraft=await author.write('createDocumentVersion',{...copyInput(pinnedStrategy),bodyMarkdown:later.bodyMarkdown,
      draftReviewContext:{proposalId:strategyProposal.id,candidateVersionId:strategyVersion.id}},{documentId:pinnedStrategy.documentId},201);
    const strategyBallot=await ballotFixture(operator,{proposal:strategyProposal,version:strategyVersion},after,before);
    const grant=await author.write('createAgentGrant',{agentId:'sponsored-drafter',targetIds:[strategies.agent_draft.documentId,
      strategies.agent_submitted.documentId,'doc_improve_supplier_participation'],
      scopes:['knowledge:draft','proposals:draft','proposals:read'],expiresAt:new Date(Date.now()+900000).toISOString()},{},201);
    const {client,transport}=sandboxMcpClient(await sponsoredToken('mcp'));
    const makeAgent=async(copy)=>{
      const version=await client.callTool({name:'teamseed_draft_version',arguments:{documentId:copy.documentId,...copyInput(copy),
        bodyMarkdown:body,idempotencyKey:crypto.randomUUID()}});
      expect(version.isError,JSON.stringify(version.structuredContent)).not.toBe(true);
      expect(version.structuredContent.result.number).toBe(4);
      const result=await client.callTool({name:'teamseed_draft_proposal',arguments:{...copy,candidateVersionId:version.structuredContent.result.id,
        title:candidate.title,rationale:candidate.rationale,idempotencyKey:crypto.randomUUID()}});
      expect(result.isError,JSON.stringify(result.structuredContent)).not.toBe(true);
      return result.structuredContent.result;
    };
    let agentDraft, agentSubmitted;
    try{
      await client.connect(transport);
      agentDraft=await makeAgent(strategies.agent_draft);
      const queued=await makeAgent(strategies.agent_submitted);
      agentSubmitted=await author.write('sendProposalForReview',{candidateVersionId:queued.candidateVersionId,expectedRevision:queued.revision},{proposalId:queued.id});
    }finally{
      await client.close();
      await author.write('revokeAgentGrant',{expectedRevision:grant.revision,reason:'The scoped review fixture is saved.'},{grantId:grant.id});
    }
    sql(`UPDATE proposal_candidates SET saved_at='2026-12-03T18:40:00Z' WHERE proposal_id IN ('${agentDraft.id}','${agentSubmitted.id}');`);
    fixtures={ready,returned,resub,resubmitted,deliberate,guide,scheduledCandidate,pinned,savedPinned,agentDraft,agentSubmitted,later,
      strategyVersion,strategyProposal,strategyDraft,strategyBallot,notes,reviewElectorate};
    await writeFile(stateFile,JSON.stringify(fixtures,null,2));
  }
}finally{await browser.close();}
const {ready,returned,resub,resubmitted,deliberate,guide,scheduledCandidate,savedPinned,agentDraft,agentSubmitted,
  strategyVersion,strategyProposal,strategyDraft,strategyBallot,notes,later}=fixtures;
const review=(item,tab)=>item.reviewPath+(tab?'&tab='+tab:'');
const heading=(page,name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
const form=(page)=>page.getByRole('region',{name:'Review actions'});
const windowPanel=(page)=>page.getByRole('region',{name:'Voting window'});
const historyLink=(page)=>page.getByRole('link',{name:'Candidate history',exact:true});
async function fitsViewport(page,region) {
  await expectViewportContent(page,page.getByRole('region',{name:region,exact:true}));
}
async function fillBallotWindow(page,scheduled) {
  const window=windowPanel(page);
  if(scheduled) await window.getByLabel('Voting opens').fill('2026-12-04T09:00');
  await window.getByLabel('Voting closes').fill('2026-12-15T17:00');
  await window.getByLabel('Effective if adopted').fill('2026-12-18T09:00');
  await window.getByLabel('Effective if adopted').blur();
  await expect(window.getByText('Times shown in Eastern Time.',{exact:true})).toBeVisible();
}
const handoverSections=bookSections(later.bodyMarkdown).flatMap(({heading,body},index)=>
  ['Application follow-up','Review ownership and escalation'].includes(heading) ? [{label:`${index+1}. ${heading}`,body}] : []);
async function selectSection(page, section) {
  await page.getByLabel('Section to edit').selectOption({label:section.label});
  return page.getByLabel('Section text');
}
async function fillReview(page){
  for (const section of handoverSections) await (await selectSection(page,section)).fill(section.body);
  const rationale=page.getByLabel('Proposal rationale');
  await rationale.fill('Clarify who sends updates and where applicants can find their assigned contact.');
  await rationale.blur();
}
const profiles={'employee-author':'Avery Chen','governance-operator':'Jordan Rivera','supplier-delegate':'Morgan Lee',[reviewerId]:'Jordan Rivera'};
const authorityBrowser=await chromium.launch();
let authority;
let grant;
try {
  authority=await session(authorityBrowser,'operator');
  grant=await authority.write('createAuthorityGrant',{participantId:reviewerId,teamId:reviewerTeam,capabilities:['proposals:review'],
    reason:'Verify proposal review with authority limited to Supplier Operations.'},{},201);
  for (const id of Object.keys(profiles)) showThreeUnread(id,'doc_supplier_onboarding','ver_supplier_onboarding_3');
  stageReviewElectorate(fixtures.reviewElectorate.classes);
  await withProfileNames(profiles,()=>verify({slug:'proposal-review',variant:process.argv[2]??'verified',desktopChromium:true,partialRaster:false,
    desktop:[1440,5000],mobileHeight:5000,cases:[
  {state:'default',...scopedReviewer,path:review(ready),mockup:mock('index','mobile'),async check(page){
    await heading(page,'Review proposal'); await heading(page,'Review changes');
    await expect(page.getByRole('link',{name:'Administration',includeHidden:true})).toHaveCount(0);
    await expect(form(page).getByRole('button',{name:'Open deliberation'})).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Candidate view'}).getByRole('link',{name:'Candidate history'})).toHaveAttribute('href',/tab=history/);
    await expect(page.locator('.edition-target-changes')).toContainText('≤ 15 business days → ≤ 10 business days');
    expect((await page.request.get(review(resubmitted))).status()).toBe(404);
  }},
  ...['closed','open'].map(state => ({
    state:'contextual-help-'+state, ...scopedReviewer, path:review(ready), viewportCapture:true,
    mockup:mock('proposal-help-'+state+'-desktop','proposal-help-'+state+'-mobile'),
    async check(page) {
      const opener=page.getByRole('button',{name:'Help: From proposal to decision'});
      await expect(opener).toBeVisible();
      if (state==='open') {
        await opener.press('Enter');
        await expect(page.getByRole('dialog',{name:'From proposal to decision'}).getByRole('button',{name:'Close'})).toBeFocused();
      }
    },
    async after(page) {
      if (state!=='open') return;
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button',{name:'Help: From proposal to decision'})).toBeFocused();
      await expect(form(page).getByRole('button',{name:'Open deliberation'})).toBeVisible();
    },
  })),
  {state:'full-document',...scopedReviewer,path:review(ready,'full'),mockup:mock('full-document'),async check(page){
    const reader=page.getByRole('region',{name:'Full candidate document'});
    await expect(reader.getByText('Candidate · Version 4')).toBeVisible();
    await expect(reader.getByRole('heading',{name:'Review ownership and escalation'})).toBeVisible();
    await expect(reader.getByRole('region',{name:'Measure targets'})).toHaveCount(0);
    await expect(reader.getByRole('link',{name:'Changes only'})).toHaveAttribute('href',review(ready));
    await expect(reader.getByRole('link',{name:'Candidate history'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Review changes',exact:true})).toHaveCount(0);
  }},
  {state:'request-changes',...scopedReviewer,path:review(ready),mockup:mock('request-changes'),async check(page){
    await form(page).getByText('Request changes',{exact:true}).click();
    const wording=form(page).getByLabel('What should the author change?');
    await expect(wording).toBeFocused();
    await expect(wording).toHaveAttribute('maxlength','8000');
    await wording.fill(notes);
    await wording.blur();
    await expect(form(page).getByRole('button',{name:'Send review note'})).toBeEnabled();
  }},
  {state:'changes-requested',role:'employee',path:review(returned),mockup:mock('changes-requested'),async check(page){
    await heading(page,'Changes requested');
    const reviewNotes=page.getByRole('region',{name:'Review notes'});
    await expect(reviewNotes).toContainText(notes);
    await expect(reviewNotes).toContainText('Reviewer ·');
    await expect(page.getByRole('link',{name:'Edit candidate',exact:true})).toHaveAttribute('href',review(returned,'edit'));
    await expect(page.getByRole('button',{name:'Send for review',exact:true})).toHaveCount(0);
  }},
  {state:'edit-candidate',role:'employee',path:review(returned,'edit'),mockup:mock('edit-candidate'),async check(page){
    await heading(page,'Revise candidate');
    await fillReview(page);
    await expect(page.getByRole('button',{name:'Send for review',exact:true})).toBeEnabled();
    const context=page.getByRole('region',{name:'Current candidate context'});
    await expect(context).toContainText(notes);
    await expect(context).toContainText('Reviewer ·');
    await expect(page.getByRole('link',{name:'Back to review note'})).toHaveAttribute('href',review(returned)+'#review-notes');
  }},
  {state:'resubmitted',role:'operator',path:review(resubmitted),mockup:mock('resubmitted'),async check(page){
    await expect(page.getByRole('region',{name:'Resubmitted candidate'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Since candidate v4',exact:true})).toHaveAttribute('aria-current','page');
    await expect(page.getByRole('region',{name:'Review changes'})).toContainText('2 sections affected');
    await expect(page.getByRole('link',{name:'See review note on v4'})).toHaveAttribute('href','#previous-review-note');
    await expect(page.locator('#previous-review-note')).toContainText(notes);
  }},
  {state:'resubmitted-against-current',role:'operator',path:review(resubmitted,'base'),mockup:mock('resubmitted-against-current'),async check(page){
    await expect(page.getByRole('link',{name:'Against v3 in force',exact:true})).toHaveAttribute('aria-current','page');
    await expect(page.getByRole('region',{name:'Review changes'})).toContainText('6 sections affected');
  }},
  {state:'agent-draft-review',role:'employee',path:review(agentDraft),mockup:mock('agent-draft-review'),async check(page){
    await heading(page,'Check agent draft');
    const provenance=page.getByRole('region',{name:'Draft provenance'});
    await expect(provenance).toContainText('sponsored-drafter');
    await expect(provenance).toContainText('Avery Chen');
    await expect(provenance.getByRole('link',{name:'Open handoff audit'})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Send v4 for review',exact:true})).toBeVisible();
  }},
  {state:'agent-draft-submitted',role:'operator',path:review(agentSubmitted),mockup:mock('agent-draft-submitted'),async check(page){
    await heading(page,'Review proposal');
    const provenance=page.getByRole('region',{name:'Draft provenance'});
    await expect(provenance).toContainText('sponsored-drafter');
    await expect(provenance).toContainText('employee-author');
    await expect(provenance.getByRole('link',{name:'Open handoff audit'})).toHaveAttribute('href',/candidateVersionId=ver_/);
    await expect(form(page).getByRole('button',{name:'Open deliberation'})).toBeEnabled();
  }},
  {state:'agent-link-earlier-candidate',role:'employee',path:review(resub),mockup:mock('agent-link-earlier-candidate'),viewportCapture:'mobile',async check(page){
    const warning=page.getByRole('region',{name:'Displaced review link'});
    await expect(warning.getByRole('link',{name:'Review current candidate v5'})).toHaveAttribute('href',review(resubmitted));
    await expect(page.getByRole('region',{name:'Proposal versions'})).toBeVisible();
    await expect(historyLink(page)).toHaveAttribute('href',/tab=history/);
    await fitsViewport(page,'Proposal versions');
  }},
  {state:'agent-link-unavailable',role:'supplier',path:review(agentDraft),status:404,mockup:mock('agent-link-unavailable'),viewportCapture:true,async check(page){
    await heading(page,'Review link unavailable'); await expect(page.getByRole('link',{name:'Return to Home'})).toHaveAttribute('href','/work');
  }},
  {state:'deliberation',role:'operator',path:review(deliberate.proposal),mockup:mock('deliberation'),viewportCapture:'mobile',
    prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
    await expect(page.getByRole('region',{name:'Deliberation'}).getByRole('link',{name:'Prepare ballot'})).toHaveAttribute('href',review(deliberate.proposal,'ballot'));
    await fitsViewport(page,'Candidate for review');
  }},
  {state:'edit-during-deliberation',role:'employee',path:review(deliberate.proposal,'edit'),mockup:mock('edit-during-deliberation'),async check(page){
    await heading(page,'Revise candidate'); await fillReview(page);
    await expect(page.getByRole('button',{name:'Review replacement'})).toBeEnabled();
    await expect(page.getByRole('button',{name:'Save and replace candidate'})).toHaveCount(0);
    const context=page.getByRole('region',{name:'Current candidate context'});
    await expect(context.getByRole('link',{name:'Open v4 discussion'})).toHaveAttribute('href',
      deliberate.proposal.path+'?tab=arguments&candidateVersionId='+deliberate.version.id);
    const position=await context.boundingBox();
    const fields=await page.getByRole('heading',{name:'Revise the wording'}).boundingBox();
    if(page.viewportSize().width<960) expect(position.y+position.height).toBeLessThanOrEqual(fields.y);
    else expect(position.x).toBeGreaterThan(fields.x);
  }},
  {state:'saved-replacement',role:'employee',path:review(deliberate.proposal,'edit'),async check(page){
    await fillReview(page);
    await page.getByRole('button',{name:'Save draft',exact:true}).click();
    await expect(page).toHaveURL(/replacementVersionId=ver_/);
    const reopen=page.url();
    await page.reload();
    for (const section of handoverSections) await expect(await selectSection(page,section)).toHaveValue(section.body);
    const proposal=await page.request.get('/api/v1/proposals/'+deliberate.proposal.id);
    expect((await proposal.json()).proposal.candidateVersionId).toBe(deliberate.version.id);
    const reopenParams=new URL(reopen).searchParams;
    const unexpected=await page.goto(review(ready,'edit')+'&replacementVersionId='+reopenParams.get('replacementVersionId'));
    expect(unexpected.status()).toBe(404);
  }},
  {state:'saved-with-pinned-ballot',role:'employee',path:review(scheduledCandidate,'edit')+'&replacementVersionId='+savedPinned.id,async check(page){
    await heading(page,'The scheduled ballot pins v'+guide.number);
    const draft=page.getByRole('region',{name:'Saved candidate'}).getByRole('link',{name:`v${savedPinned.number} · Saved`});
    await expect(draft).toHaveAttribute('href',savedPinned.path);
    await draft.click();
    await expect(page.getByText('Add a backup contact to the applicant record.',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Save draft'})).toHaveCount(0);
  }},
  {state:'another-author-cannot-restore',role:'operator',path:review(scheduledCandidate,'edit')+'&replacementVersionId='+savedPinned.id,status:404,async check(page){
    await heading(page,'Page not found');
  }},
  {state:'replace-candidate',role:'employee',path:review(deliberate.proposal,'edit'),mockup:mock('replace-candidate'),async check(page){
    await fillReview(page);
    await page.getByRole('button',{name:'Review replacement'}).click();
    const compare=page.getByRole('region',{name:'Replace candidate'});
    await expect(compare).toContainText('2 sections affected');
    await expect(compare.getByRole('button',{name:'Save and replace candidate'})).toBeEnabled();
    await compare.getByRole('button',{name:'Full document',exact:true}).click();
    const wording=compare.getByRole('article',{name:'Full replacement draft'});
    await expect(wording.getByRole('heading',{name:'1. Scope'})).toBeVisible();
    await expect(wording.getByRole('heading',{name:'7. Record handling'})).toBeVisible();
    await expect(wording).toContainText('the backup sends the update and records the handover');
    await compare.getByRole('button',{name:'Changes only',exact:true}).click();
    await expect(wording).toHaveCount(0);
    const rationale=compare.getByLabel('What changed for members?');
    await rationale.fill('The backup now sends the applicant update when the assigned reviewer is away.');
    await rationale.blur();
  }},
  {state:'prepare-ballot',role:'operator',path:review(deliberate.proposal,'ballot'),mockup:mock('prepare-ballot'),viewportCapture:'mobile',
    prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
    await heading(page,'Prepare ballot');
    await expect(windowPanel(page).getByRole('radio',{name:'Schedule for later'})).toBeChecked();
    await fillBallotWindow(page,true);
    await expect(page.getByRole('region',{name:'Candidate and policy'})).toContainText('60% weighted approval and quorum in all four chambers');
    const electorate=page.getByRole('region',{name:'Electorate preview'});
    for (const count of Object.values(reviewSlotCounts)) await expect(electorate.getByText(`${count} eligible slots`,{exact:true})).toBeVisible();
    await fitsViewport(page,'Electorate preview');
  }},
  {state:'open-now',role:'operator',path:review(deliberate.proposal,'ballot'),mockup:mock('open-now'),viewportCapture:'mobile',
    prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
    const window=windowPanel(page);
    await fillBallotWindow(page,true);
    await window.getByRole('radio',{name:'Open now'}).check();
    await expect(window.getByLabel('Voting opens')).toHaveCount(0);
    await window.getByRole('radio',{name:'Schedule for later'}).check();
    await expect(window.getByLabel('Voting opens')).toHaveValue('2026-12-04T09:00');
    await window.getByRole('radio',{name:'Open now'}).check();
    await expect(window.getByRole('button',{name:'Open ballot'})).toBeVisible();
    await window.getByRole('radio',{name:'Open now'}).blur();
    await page.mouse.move(0,0);
    await fitsViewport(page,'Electorate preview');
  }},
  {state:'ballot-pinned',role:'employee',path:review(strategyProposal,'edit')+'&replacementVersionId='+strategyDraft.id,
    mockup:mock('ballot-pinned'),viewportCapture:'mobile',async check(page){
    await heading(page,'The scheduled ballot pins v'+strategyVersion.number);
    await expect(page.getByRole('link',{name:'View scheduled ballot'})).toHaveAttribute('href',strategyBallot.path);
    const records=page.getByRole('region',{name:'Saved candidate'});
    await expect(records.getByRole('link',{name:'v4 · Scheduled'})).toHaveAttribute('href',strategyVersion.path);
    await expect(records.getByRole('link',{name:'v5 · Saved'})).toHaveAttribute('href',strategyDraft.path);
    await fitsViewport(page,'Saved candidate');
  }},
  ]}));
} finally {
  try {
    if (grant) await authority.write('revokeAuthorityGrant',{expectedRevision:grant.revision,
      reason:'Close the scoped visual review fixture.'},{grantId:grant.id});
  } finally {
    await authorityBrowser.close();
    clearReviewElectorate();
    clearUnreadFixture();
    clearReviewStrategies();
  }
}
