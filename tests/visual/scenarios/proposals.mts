import { chromium, expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';
import { clearOverviewRecords, overviewBallotDocument, overviewProposalPath, referenceClose, stageOverviewRecords } from './governance-overview-fixture.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';

const path='/work/governance/proposals';
const profiles={'employee-author':'Avery Chen','governance-operator':'Jordan Rivera'};
const folder='docs/mockups/work/governance/proposals';
const mock=(desktop,mobile)=>({1440:`${folder}/${desktop}.png`,390:`${folder}/${mobile}.png`});
const pager=page=>page.getByRole('navigation',{name:'Proposal pages'});
const past=page=>page.getByRole('region',{name:'Past proposals'});
const heading=page=>expect(page.getByRole('heading',{name:'Proposals',level:1})).toBeVisible();
const view={slug:'proposals',desktopChromium:true,desktop:[1440,1300],mobileHeight:1650};
const image={viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths};
const draftTitle='Supplier application checklist';
const ballotTitle='Supplier onboarding process revision';
const authoring={documentId:overviewBallotDocument,title:ballotTitle};
const stage=new URLSearchParams({state:'in_review',documentId:overviewBallotDocument});
const reviewFilter=path+'?'+stage;
const browser=await chromium.launch();

try{
  const author=await session(browser,'employee');
  const operator=await session(browser,'operator');
  stageOverviewRecords({proposals:true});
  const candidate=await proposalFixture(author,operator,authoring);
  const closesAt=Date.parse(referenceClose)>Date.now()+60_000
    ? referenceClose : new Date(Date.now()+7*86_400_000).toISOString();
  const ballot=await ballotFixture(operator,candidate,closesAt);
  clearUnreadFixture();
  showThreeUnread('employee-author','doc_supplier_onboarding','ver_supplier_onboarding_3');
  await withProfileNames(profiles,()=>verify({...view,variant:'catalog',cases:[
    {state:'default',role:'employee',path,mockup:mock('index','mobile'),...image,async check(page){
      await heading(page);
      await expect(page.getByLabel('Stage')).toHaveValue('');
      const active=page.getByRole('region',{name:'Active and draft proposals'});
      await expect(active.getByRole('listitem')).toHaveCount(5);
      await expect(active.getByText('Voting',{exact:true})).toBeVisible();
      await expect(active.getByRole('link',{name:'Review ballot'})).toHaveAttribute('href',ballot.path);
      await expect(active.getByRole('link',{name:draftTitle})).toHaveAttribute('href',new RegExp(overviewProposalPath('supplier_checklist')+'/review'));
      await expect(active).toContainText('Guide · Candidate v1 · Your draft');
      await expect(past(page).getByRole('listitem')).toHaveCount(3);
      await expect(past(page)).toContainText('Candidate v2 · Decided Dec 1, 2026');
    }},
    {state:'page-2',role:'employee',path,mockup:mock('page-2','page-2-mobile'),...image,async check(page){
      await expect(pager(page).getByText('Page 1',{exact:true})).toBeVisible();
      const first=await past(page).getByRole('link').allTextContents();
      await pager(page).getByRole('link',{name:'Next page'}).click();
      await expect(pager(page).getByText('Page 2',{exact:true})).toBeVisible();
      await expect(past(page).getByRole('listitem')).toHaveCount(8);
      const second=await past(page).getByRole('link').allTextContents();
      expect(second.some(title=>first.includes(title))).toBe(false);
      expect(second[0]).toBe('Supplier documentation requirements');
      expect(second.at(-1)).toBe('Agent access review cadence');
      await expect(pager(page).getByRole('link',{name:'Previous page'})).toHaveAttribute('href',path);
    },async after(page){
      await page.getByLabel('Stage').selectOption('voting');
      await expect(page).toHaveURL((url)=>url.searchParams.get('state')==='voting' &&
        !url.searchParams.has('cursor') && !url.searchParams.get('documentId'));
      await expect(page.getByRole('region',{name:'1 matching proposal'})).toContainText(ballotTitle);
      await page.getByRole('button',{name:'Document: All documents'}).click();
      await page.getByRole('searchbox',{name:'Search document options'}).fill('Supplier onboarding');
      await page.getByRole('button',{name:'Supplier onboarding',exact:true}).click();
      await expect(page).toHaveURL(path+'?state=voting&documentId='+overviewBallotDocument);
    }},
    {state:'supplier',role:'supplier',path,async check(page){
      await heading(page);
      await expect(page.getByRole('link',{name:draftTitle,exact:true})).toHaveCount(0);
    }},
    {state:'unauthorized',role:'applicant',path,status:404,async check(page){
      await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
    }},
  ]}));
  const scheduledProposal=await operator.read('getProposal',{proposalId:'proposal_overview_investment_reporting'});
  const scheduled=await ballotFixture(operator,{proposal:scheduledProposal.proposal,version:scheduledProposal.comparison.candidateVersion},
    new Date(Date.now()+2*86_400_000).toISOString(),new Date(Date.now()+86_400_000).toISOString());
  expect(scheduled.state).toBe('scheduled');
  await verify({...view,variant:'scheduled',cases:[
    {state:'scheduled-ballot',role:'employee',path:path+'?state=voting',async check(page){
      const row=page.getByRole('listitem').filter({hasText:scheduledProposal.proposal.title});
      await expect(row.getByText('Voting',{exact:true})).toBeVisible();
      await expect(row.getByText('Voting open',{exact:true})).toHaveCount(0);
      await expect(row.getByRole('link',{name:'Review ballot'})).toHaveAttribute('href',scheduled.path);
    }},
  ]});
  clearOverviewRecords();
  clearUnreadFixture();
  stageOverviewRecords();
  const review=await proposalFixture(author,operator,{...authoring,deliberate:false});
  showThreeUnread('governance-operator','doc_supplier_onboarding','ver_supplier_onboarding_3');
  await withProfileNames(profiles,()=>verify({...view,variant:'review',cases:[
    {state:'filtered',role:'operator',path:reviewFilter,mockup:mock('in-review','in-review-mobile'),...image,async check(page){
      await heading(page);
      await expect(page.getByLabel('Stage')).toHaveValue('in_review');
      await expect(page.getByRole('button',{name:'Document: Supplier onboarding'})).toBeVisible();
      const match=page.getByRole('region',{name:'1 matching proposal'});
      await expect(match.getByRole('link',{name:'Review proposal'})).toHaveAttribute('href',review.proposal.reviewPath);
      await expect(match).toContainText('Strategy · Candidate v4 · Submitted by Avery Chen');
      await expect(page.getByRole('link',{name:'Clear filters'})).toHaveAttribute('href',path);
    },async after(page,{width}){
      if(width===390) await page.getByRole('button',{name:'Menu',exact:true}).click();
      await expect(page.getByRole('navigation',{name:'Workspace',exact:true}).getByRole('link',{name:'Administration',exact:true}))
        .toHaveAttribute('href','/work/admin');
    }},
    {state:'private-review',role:'supplier',path:reviewFilter,async check(page){
      await heading(page);
      await expect(page.getByRole('link',{name:ballotTitle,exact:true})).toHaveCount(0);
    }},
  ]}));
}finally{
  try{clearOverviewRecords();}finally{clearUnreadFixture();await browser.close();}
}
