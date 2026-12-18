import { chromium, expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { session, proposalFixture, ballotFixture } from './governance-fixture.mts';
import { clearOverviewRecords, overviewBallotDocument, overviewDecisionPath, overviewProposalPath, referenceBallotOpen, referenceClose, stageOverviewChambers, stageOverviewRecords } from './governance-overview-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
const folder='docs/mockups/work/governance';
const url='/work/governance';
const mock=(desk,mobile)=>({1440:`${folder}/${desk}.png`,390:`${folder}/${mobile}.png`});
const participant='supplier-delegate';
const viewport={desktopChromium:true,desktop:[1440,1200],mobileHeight:1450};
const browser=await chromium.launch();
await withReferenceTime(referenceBallotOpen, async () => {
  const operator=await session(browser,'operator');
  const employee=await session(browser,'employee');
  const supplier=await session(browser,'supplier');
  stageOverviewRecords();
  const ballot=await ballotFixture(operator,await proposalFixture(employee,operator,{
    documentId:overviewBallotDocument,title:'Supplier onboarding process revision',
  }),referenceClose,referenceBallotOpen);
  const voting=await supplier.read('getBallot',{ballotId:ballot.id});
  expect(voting.candidate).toMatchObject({title:'Supplier onboarding',number:4});
  expect(voting.slots.filter(({state})=>state==='eligible').map(({class:capacity})=>capacity)).toEqual(['supplier']);
  const pinned=await supplier.read('getProposal',{proposalId:ballot.proposalId});
  expect(pinned.proposal.closesAt).toBe(ballot.closesAt);
  stageOverviewChambers();
  async function basics(page){
    await expect(page.getByRole('heading',{name:'Governance',level:1})).toBeVisible();
    const discussion=page.getByRole('region',{name:'Open for discussion'});
    for(const [title,key,type] of [['Release recovery requirements','release_recovery','Strategy'],['Release review and handoff process','release_handoff','Policy']]){
      await expect(discussion.getByRole('link',{name:title,exact:true})).toHaveAttribute('href',overviewProposalPath(key));
      await expect(discussion.getByRole('listitem').filter({hasText:title})).toContainText(type+' · Candidate v2');
    }
    const decisions=page.getByRole('region',{name:'Recent decisions'});
    for(const [title,key,timing] of [['Incident escalation and ownership','incident_escalation','v2 took effect Dec 3, 2026'],
      ['Customer support response targets','support_response','v3 took effect Dec 4, 2026']]){
      await expect(decisions.getByRole('link',{name:title,exact:true})).toHaveAttribute('href',overviewDecisionPath(key));
      await expect(decisions.getByRole('listitem').filter({hasText:title})).toContainText(timing);
    }
    const chambers=page.getByRole('region',{name:'Your chambers'});
    for(const name of ['Employee','Customer','Supplier','Investor']){
      await expect(chambers.getByRole('link',{name:name+' chamber',exact:true})).toHaveAttribute('href','/work/governance/chambers/chamber_'+name.toLowerCase());
    }
    await expect(page.getByRole('link',{name:'All chambers',exact:true})).toHaveCount(0);
  }
  showThreeUnread(participant,'doc_supplier_onboarding','ver_supplier_onboarding_3');
  await withProfileNames({[participant]:'Avery Chen'},()=>verify({slug:'governance',variant:'open',...viewport,cases:[
    {state:'default',role:'supplier',path:url,mockup:mock('index','mobile'),viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
      await basics(page);
      const card=page.getByRole('region',{name:'Voting open'});
      await expect(card.getByRole('link',{name:'Review ballot'})).toHaveAttribute('href',ballot.path);
      await expect(card).toContainText('Candidate v4');
      await expect(card.locator('time')).toHaveAttribute('datetime',referenceClose);
      await expect(card).toContainText('You can vote in the Supplier chamber.');
    }},
    {state:'limited',role:'applicant',path:url,status:404,async check(page){await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();}},
  ]}));
  await supplier.page.goto(ballot.path);
  await supplier.page.getByRole('radio',{name:'Approve v'+voting.candidate.number}).check();
  await supplier.page.getByRole('button',{name:'Cast vote',exact:true}).click();
  const receipt=supplier.page.getByRole('link',{name:'Open vote receipt'});
  await expect(receipt).toBeVisible();
  const receiptPath=await receipt.getAttribute('href');
  await withProfileNames({[participant]:'Avery Chen'},()=>verify({slug:'governance',variant:'received',...viewport,cases:[
    {state:'vote-received',role:'supplier',path:url,mockup:mock('vote-received','vote-received-mobile'),viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
      await basics(page);
      const card=page.getByRole('region',{name:'Your vote is recorded'});
      await expect(card.getByRole('link',{name:'View vote receipt'})).toHaveAttribute('href',receiptPath);
      await expect(card).toContainText('Recorded in the Supplier chamber');
    }},
  ]}));
}).finally(async () => {
  try{clearOverviewRecords();}finally{clearUnreadFixture();await browser.close();}
});
