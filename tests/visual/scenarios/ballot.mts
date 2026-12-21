import { artifacts } from '../session.mts';
import { chromium,expect } from '@playwright/test';
import { readFile,writeFile } from 'node:fs/promises';
import { expectViewportContent, paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { session,ballotFixture,proposalFixture } from './governance-fixture.mts';
import { sql } from '../db.mts';
import { clearReviewStrategies, supplierStrategyCopies, stageReviewStrategies } from './proposal-review-strategies.mts';
import { clearReviewElectorate, reviewSlotCounts, stageReviewElectorate } from './proposal-review-electorate.mts';
import { referenceBallotOpen, referenceClose } from './governance-overview-fixture.mts';
import { showThreeUnread, clearUnreadFixture } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { pinVoteReceipt, referenceReceiptId } from './vote-receipt-fixture.mts';
import { stageFinalizationVotes, standardFinalizationVotes } from './finalization-votes.mts';
const mode=process.argv[2]??'verified';
const refs='docs/mockups/work/governance/ballots/ballot_supplier_onboarding_v4';
const mock=(desktop,mobile=desktop+'-mobile')=>({1440:`${refs}/${desktop}.png`,390:`${refs}/${mobile}.png`});
const file=new URL('ballot-page-fixtures-approved-014.json', artifacts('./'));
const {voting:current,record}=JSON.parse(await readFile(new URL('proposal-fixtures-approved-014-'+process.env.TEAMSEED_AUDIT_PROJECT+'.json', artifacts('./')),'utf8'));
const opening='2026-12-04T14:00:00.000Z';
const beforeOpening='2026-12-03T18:00:00.000Z';
const votingTime='2026-12-04T15:20:00.000Z';
const closedTime='2026-12-15T22:10:00.000Z';
const effectiveAt='2026-12-18T14:00:00.000Z';
const cancelledAt='2026-12-10T16:25:00.000Z';
const electorateCases=['cancel_review','finalize_preview','no_quorum','scheduled'];

function stageSecondCapacity() {
  sql(`BEGIN;
    UPDATE memberships SET organization_id='org_fixture_supplier' WHERE id='mem_fixture_customer';
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason,created_at)
      VALUES ('parity_ballot_capacity','mem_fixture_customer','org_fixture_supplier','supplier-delegate','governance-operator',
        'Test two capacities','2026-12-04T13:58:00Z');
    COMMIT;`);
}
function clearSecondCapacity() {
  sql(`BEGIN;
    DELETE FROM membership_representations WHERE id='parity_ballot_capacity';
    UPDATE memberships SET organization_id='org_fixture_customer' WHERE id='mem_fixture_customer';
    COMMIT;`);
}
const browser=await chromium.launch();
let fixtures, receiptPath;
try {
  const supplierReceiver=await session(browser,'supplier');
  const existing=await supplierReceiver.read('getBallot',{ballotId:current.ballot.id});
  const received=existing.slots.find(({receiptId})=>receiptId).receiptId;
  receiptPath=(await supplierReceiver.read('getVoteReceipt',{ballotId:current.ballot.id,receiptId:received})).path;
  fixtures=JSON.parse(await readFile(file,'utf8').catch(()=>'null'));
  if(!fixtures){
    const operator=await session(browser,'operator');
    const people=await Promise.all(['supplier','customer','employee','investor'].map(role=>session(browser,role)));
    const copies=stageReviewStrategies(record,supplierStrategyCopies('visual_ballot', [
      'adopted','rejected','closed','cancelled','ready','cast_wide','cast_mobile','view_only','two_capacity',...electorateCases,
    ]));
    async function open(key,options={}){
      const {documentId}=copies[key];
      const candidate=await proposalFixture(people[2],operator,{documentId,title:'Supplier onboarding revision',
        summary:record.version.summary,bodyMarkdown:record.version.bodyMarkdown,
        measureTargetChanges:record.version.measureTargets.map(({measureId,...target})=>({measureId:documentId+'_'+measureId,...target})),
      });
      expect(candidate.version.number).toBe(4);
      const ballot=await withReferenceTime(options.scheduled ? beforeOpening : opening,
        ()=>ballotFixture(operator,candidate,referenceClose,opening,effectiveAt));
      if(options.binding) sql(`UPDATE ballots SET mode='binding' WHERE id='${ballot.id}';`);
      return ballot;
    }
    function vote(person,ballot,choice='approve'){
      return withReferenceTime(votingTime,async()=>{
        const detail=await person.read('getBallot',{ballotId:ballot.id});
        const slot=detail.slots.find(({state})=>state==='eligible');
        expect(slot,ballot.id).toBeTruthy();
        return person.write('castVote',{candidateVersionId:ballot.candidateVersionId,participationId:slot.id,choice},{ballotId:ballot.id});
      });
    }
    const outcomes={};
    for(const [outcome,choice] of [['adopted','approve'],['rejected','reject']]){
      const ballot=await open(outcome,{binding:true});
      for(const person of people) await vote(person,ballot,choice);
      const decision=await withReferenceTime(closedTime,()=>operator.write('finalizeBallot',
        {candidateVersionId:ballot.candidateVersionId,policyVersionId:ballot.policyVersionId},{ballotId:ballot.id}));
      expect(decision.outcome).toBe(outcome);
      outcomes[outcome]={ballot,decision};
    }
    const closed=await open('closed',{binding:true});
    const closedReceipt=await vote(people[0],closed);
    const cancelled=await open('cancelled',{binding:true});
    const cancelledReceipt=await vote(people[0],cancelled);
    const cancelledRecord=await withReferenceTime(cancelledAt,()=>operator.write('cancelBallot',
      {candidateVersionId:cancelled.candidateVersionId,reason:'Check application records before opening a new vote.'},{ballotId:cancelled.id}));
    expect(cancelledRecord.cancelledAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const ready=await open('ready');
    const castWide=await open('cast_wide');
    const castMobile=await open('cast_mobile');
    const eligibilityTimestamp=sql("SELECT effective_at FROM memberships WHERE id='mem_fixture_customer'");
    sql("UPDATE memberships SET effective_at='2026-12-04T15:00:00Z' WHERE id='mem_fixture_customer'");
    let viewOnly;
    try{viewOnly=await open('view_only',{binding:true}); await operator.read('getBallot',{ballotId:viewOnly.id});}
    finally{sql(`UPDATE memberships SET effective_at='${eligibilityTimestamp}' WHERE id='mem_fixture_customer'`);}
    let twoCapacity;
    try {
      stageSecondCapacity();
      twoCapacity=await open('two_capacity');
      await operator.read('getBallot',{ballotId:twoCapacity.id});
    } finally { clearSecondCapacity(); }
    const baseline=await withReferenceTime(votingTime,()=>operator.read('getBallot',{ballotId:ready.id}));
    stageReviewElectorate(baseline.electorate.classes,'2026-12-02T18:00:00Z');
    const belowQuorum=await open('no_quorum',{binding:true});
    const belowQuorumReceipt=await vote(people[0],belowQuorum);
    stageFinalizationVotes(belowQuorum.id,votingTime,{...standardFinalizationVotes,supplier:[0,0,0]});
    const belowQuorumDecision=await withReferenceTime(closedTime,()=>operator.write('finalizeBallot',
      {candidateVersionId:belowQuorum.candidateVersionId,policyVersionId:belowQuorum.policyVersionId},{ballotId:belowQuorum.id}));
    expect(belowQuorumDecision.outcome).toBe('no_quorum');
    outcomes.no_quorum={ballot:belowQuorum,decision:belowQuorumDecision,receipt:belowQuorumReceipt};
    const cancelReview=await open('cancel_review',{binding:true});
    const finalizePreview=await open('finalize_preview',{binding:true});
    stageFinalizationVotes(finalizePreview.id,votingTime);
    const scheduled=await open('scheduled',{scheduled:true,binding:true});
    fixtures={closed,closedReceipt,cancelled,cancelledReceipt,cancelReview,finalizePreview,ready,castWide,castMobile,twoCapacity,viewOnly,outcomes,scheduled};
    await writeFile(file,JSON.stringify(fixtures,null,2));
  }
}finally{await browser.close();}
const {closed,closedReceipt,cancelled,cancelledReceipt,cancelReview,finalizePreview,ready,castWide,castMobile,twoCapacity,viewOnly,outcomes,scheduled}=fixtures;
const label=(page,name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
const votePanel=page=>page.getByRole('region',{name:'Your vote'});
const voteButton=page=>page.getByRole('button',{name:'Cast vote',exact:true});
const policyEdition='/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1';
const verifyPinnedPolicy=region=>expect(region.getByRole('link',{name:'Cooperative voting policy · v1',exact:true})).toHaveAttribute('href',policyEdition);
let capturedReceipt;
function restoreFixtureReceipt() {
  capturedReceipt?.restore();
  capturedReceipt=undefined;
}
async function eligible(page) {
  await label(page,'Review ballot');
  await expect(votePanel(page)).toContainText('Your weight in this chamber');
  await expect(page.getByRole('region',{name:'What you’re voting on'}).getByRole('link',{name:/Review.*change/})).toBeVisible();
  await verifyPinnedPolicy(page.locator('#how-votes-count'));
}
async function cast(page) {
  restoreFixtureReceipt();
  await page.getByRole('radio',{name:/^Approve v/}).check();
  const result=page.waitForResponse((response)=>response.request().method()==='POST' && new URL(response.url()).pathname.endsWith('/cast'));
  await voteButton(page).click();
  await expect(votePanel(page).getByRole('status')).toContainText('Vote received');
  const response=await result;
  expect(response.status()).toBe(200);
  const receipt=await response.json();
  const link=votePanel(page).getByRole('link',{name:'Open vote receipt'});
  await expect(link).toHaveAttribute('href',receipt.path);
  if(mode!=='verified') return;
  capturedReceipt=pinVoteReceipt(receipt);
  await page.reload();
  await expect(votePanel(page)).toContainText(referenceReceiptId);
  await expect(link).toHaveAttribute('href',capturedReceipt.path);
}
const states=[
  {state:'default',role:'supplier',path:ready.path,mockup:mock('index','mobile'),check:eligible},
  {state:'open-member',role:'supplier',path:cancelReview.path,mockup:mock('open-member'),check:eligible},
  {state:'choice-selected',role:'supplier',path:ready.path,width:1440,mockup:mock('choice-selected',null),async check(page){
    const radio=page.getByRole('radio',{name:/^Approve v/});
    await radio.check(); await expect(voteButton(page)).toBeEnabled();
    await radio.blur(); await page.mouse.move(0,0);
  }},
  {state:'choose-chamber',role:'supplier',path:twoCapacity.path,mockup:mock('choose-chamber'),async check(page){
    const options=page.getByRole('group',{name:'Choose your chamber'});
    const capacities=options.getByRole('radio');
    await expect(capacities).toHaveCount(2);
    await expect(capacities.nth(0)).toHaveAccessibleName(/^Supplier chamber Northline Systems.*40%$/);
    await expect(capacities.nth(1)).toHaveAccessibleName(/^Customer chamber Northline Systems.*25%$/);
    await expect(voteButton(page)).toBeDisabled();
  }},
  {state:'open-operator',role:'operator',path:cancelReview.path,mockup:mock('open-operator'),async check(page){
    await label(page,'Manage ballot');
    await verifyPinnedPolicy(page.getByRole('region',{name:'Pinned candidate'}));
    const electorate=page.getByRole('region',{name:'Frozen electorate'});
    for(const count of Object.values(reviewSlotCounts)) await expect(electorate.getByText(`${count} eligible slots`,{exact:true})).toBeVisible();
  }},
  {state:'cancel-review',role:'operator',path:cancelReview.path,mockup:mock('cancel-review'),async check(page){
    await page.getByText('Review cancellation',{exact:true}).click();
    const reason=page.getByLabel('Reason for cancellation');
    await expect(reason).toBeFocused();
    await reason.fill('Review a representation correction before holding a replacement vote.');
    await reason.blur();
    await expect(page.getByRole('button',{name:'Cancel ballot',exact:true})).toBeEnabled();
    await expect(page.getByRole('link',{name:'Back to ballot',exact:true})).toHaveAttribute('href',cancelReview.path);
  }},
  {state:'scheduled',role:'supplier',path:scheduled.path,mockup:mock('scheduled'),async check(page){
    await expect(page.getByRole('heading',{name:/^Voting starts /})).toBeVisible(); await expect(voteButton(page)).toHaveCount(0);
  }},
  {state:'scheduled-operator',role:'operator',path:scheduled.path,mockup:mock('scheduled-operator'),async check(page){
    await label(page,'Ballot scheduled');
    await verifyPinnedPolicy(page.getByRole('region',{name:'Pinned candidate'}));
    const electorate=page.getByRole('region',{name:'Electorate preview'});
    for(const count of Object.values(reviewSlotCounts)) await expect(electorate.getByText(`${count} eligible slots`,{exact:true})).toBeVisible();
  }},
  {state:'ineligible',role:'customer',path:viewOnly.path,mockup:mock('ineligible'),async check(page){
    await label(page,'View-only ballot'); await expect(voteButton(page)).toHaveCount(0);
  }},
  {state:'closed',role:'supplier',path:closed.path,mockup:mock('closed'),async check(page){
    await label(page,'Voting closed'); await expect(page.getByRole('link',{name:'View vote receipt'})).toHaveAttribute('href',closedReceipt.path);
  }},
  {state:'finalize',role:'operator',path:finalizePreview.path,mockup:mock('finalize'),async check(page){
    await label(page,'Review finalization');
    await verifyPinnedPolicy(page.getByRole('region',{name:'Review finalization'}));
    await expect(page.getByRole('region',{name:'Frozen tally'}).getByText('72.5%',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Finalize ballot',exact:true})).toBeEnabled();
  }},
  ...Object.entries(outcomes).map(([outcome,{ballot,decision,receipt}])=>({state:outcome==='adopted'?'finalized':'finalized-'+outcome.replace('_','-'),
    role:'supplier',path:ballot.path,mockup:mock(outcome==='adopted'?'finalized':'finalized-'+outcome.replace('_','-')),async check(page){
      await label(page,'Decision recorded');
      const summary=page.getByRole('region',{name:'Decision recorded'});
      await expect(summary).toContainText(outcome==='adopted' ? 'Version 4 was adopted' :
        outcome==='rejected' ? 'fell below the adoption threshold' : /did not reach quorum|fell short of quorum/);
      await expect(page.getByRole('link',{name:'Read decision',exact:true})).toHaveAttribute('href',decision.path);
      if(receipt){
        await expect(page.getByRole('region',{name:'Decision recorded'})).toContainText('The Supplier chamber fell short of quorum.');
        await expect(page.getByRole('link',{name:'View vote receipt',exact:true})).toHaveAttribute('href',receipt.path);
      }
    }})),
  {state:'cancelled',role:'supplier',path:cancelled.path,mockup:mock('cancelled'),async check(page){
    await label(page,'Ballot cancelled');
    await expect(page.getByRole('region',{name:'Ballot cancelled'}).locator('time')).toBeVisible();
    await expect(page.getByRole('link',{name:'View vote receipt'})).toHaveAttribute('href',cancelledReceipt.path);
    await expect(page.getByRole('link',{name:'Open deliberation'})).toBeVisible();
  }},
  ...[[1440,castWide],[390,castMobile]].map(([width,ballot])=>({state:'vote-received',role:mode==='final'?'customer':'supplier',width,path:ballot.path,
    mockup:mock('vote-received'),check:mode==='approved-014-polished'
    ? async(page)=>expect(votePanel(page).getByRole('link',{name:'Open vote receipt'})).toBeVisible() : cast,
    async after(page){
      if(!capturedReceipt) return;
      try {
        await votePanel(page).getByRole('link',{name:'Open vote receipt'}).click();
        await label(page,'Vote receipt');
        await expect(page.getByText(referenceReceiptId,{exact:true})).toBeVisible();
      } finally { restoreFixtureReceipt(); }
    }})),
  {state:'returned-receipt',role:'supplier',path:current.ballot.path,async check(page){
    await expect(votePanel(page).getByRole('link',{name:'Open vote receipt'})).toHaveAttribute('href',receiptPath);
    await expect(votePanel(page)).toContainText(receiptPath.split('/').at(-1));
    await expect(votePanel(page).locator('time')).toBeVisible();
  }},
  {state:'unauthorized',role:'applicant',path:current.ballot.path,status:404,async check(page){await label(page,'Page not found');}},
];
const profiles={'supplier-delegate':'Avery Chen','governance-operator':'Jordan Rivera','customer-delegate':'Morgan Lee'};
try {
  for (const id of Object.keys(profiles)) showThreeUnread(id,'doc_supplier_onboarding','ver_supplier_onboarding_3');
  const scenario={slug:'ballot',variant:mode,desktopChromium:true,desktop:[1440,4000],mobileHeight:5000};
  const failures=[];
  const capture=async(items,variant=mode)=>{
    const cases=items.map((state)=>({...state,viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths,async check(page, parameters) {
      await state.check(page,parameters);
      if(state.mockup) await expectViewportContent(page,page.locator('.ballot-content'));
    }}));
    try { await verify({...scenario,variant,cases}); }
    catch(error){ failures.push(error); }
  };
  await withProfileNames(profiles,async()=>{
    const scheduledStates=states.filter(({state})=>state.startsWith('scheduled'));
    const closedStates=states.filter(({state})=>/^(closed$|finaliz)/.test(state));
    const cancelledStates=states.filter(({state})=>state==='cancelled');
    const liveStates=states.filter((item)=>![...scheduledStates,...closedStates,...cancelledStates].includes(item)
      && !['choose-chamber','returned-receipt','unauthorized'].includes(item.state));
    await withReferenceTime(beforeOpening,()=>capture(scheduledStates,'scheduled'));
    await withReferenceTime(votingTime,()=>capture(liveStates));
    await withReferenceTime(closedTime,()=>capture(closedStates,'closed'));
    await withReferenceTime(cancelledAt,()=>capture(cancelledStates,'cancelled'));
    try {
      stageSecondCapacity();
      await withReferenceTime(votingTime,()=>capture(states.filter(({state})=>state==='choose-chamber'),'two-capacities'));
    } finally { clearSecondCapacity(); }
    await withReferenceTime(referenceBallotOpen,
      () => capture(states.filter(({ state }) => ['returned-receipt', 'unauthorized'].includes(state)), 'access'));
  });
  if(failures.length) throw new AggregateError(failures,'Ballot interactions failed.');
} finally {
  try {
    restoreFixtureReceipt();
    clearReviewStrategies(supplierStrategyCopies('visual_ballot',electorateCases));
  }
  finally { clearReviewElectorate(); clearUnreadFixture(); }
}
