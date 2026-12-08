import { expect } from '@playwright/test';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { signIn } from '../../acceptance/browser/sign-in.ts';

export async function session(browser, role, existingPage) {
  const baseURL=process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
  expect(process.env.TEAMSEED_AUDIT_PROJECT).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  const page=existingPage ?? await browser.newPage({baseURL});
  await signIn(page,'/work/account',role);
  const csrf=await page.locator('input[name=csrf]').inputValue();
  const location=(operation,params)=>expandPath(apiEndpoint(operation),params);
  const read=async(operation,params={},query=new URLSearchParams())=>{
    const response=await page.request.get(location(operation,params)+(query.size?'?'+query:''));
    expect(response.status(),operation).toBe(200);
    return response.json();
  };
  const write=async(operation,data,params={},status=200,method='POST')=>{
    const response=await page.request.fetch(location(operation,params),{method,headers:{'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID()},data});
    expect(response.status(),operation+' '+await response.text()).toBe(status);
    return response.json();
  };
  return {page,read,write};
}

export async function proposalFixture(author,operator,{documentId='doc_supplier_onboarding',title='Supplier onboarding parity review',
  summary='Refine the application checklist and assign a backup reviewer.',bodyMarkdown,measureTargetChanges,rationale,deliberate=true}={}){
  const {effectiveVersion:base}=await author.read('getDocument',{documentId});
  const version=await author.write('createDocumentVersion',{
    baseVersionId:base.id,title:base.title,summary,
    bodyMarkdown:bodyMarkdown??base.bodyMarkdown+'\n\n## Applicant follow-up checklist\n\nConfirm receipt with the applicant.',
    measureTargetChanges,
    links:base.links.map(({relation,target})=>({relation,target})),
  },{documentId},201);
  const proposal=await submitCandidate(author,operator,{documentId,baseVersionId:base.id,candidateVersionId:version.id,title,rationale,deliberate});
  return {version,proposal,base};
}

export async function submitCandidate(author,operator,{deliberate=true,rationale='Give applicants a clear process, named contacts, and a recorded response.',...candidate}){
  const proposal=await author.write('createProposal',{...candidate,rationale},{},201);
  const params={proposalId:proposal.id};
  const {candidateVersionId}=candidate;
  const submitted=await author.write('sendProposalForReview',{candidateVersionId,expectedRevision:proposal.revision},params);
  return deliberate ? operator.write('openDeliberation',{candidateVersionId,expectedRevision:submitted.revision},params) : submitted;
}

export async function ballotFixture(operator,{version,proposal},close=3600,opensAt,effectiveAtIfAdopted){
  const params={proposalId:proposal.id};
  const preview=await operator.read('previewBallot',params,new URLSearchParams({candidateVersionId:version.id}));
  const closesAt=typeof close==='number' ? new Date(Date.now()+1000*close).toISOString() : close;
  return operator.write('openBallot',{candidateVersionId:version.id,policyVersionId:preview.policy.id,opensAt:opensAt??new Date().toISOString(),closesAt,
    ...(preview.policy.rules.effectiveTiming==='scheduled_in_ballot'?{effectiveAtIfAdopted:effectiveAtIfAdopted??closesAt}:{})},params,201);
}

export async function openBallotFor(actor, documentId = 'doc_supplier_onboarding') {
  const { items } = await actor.read('listBallots', {}, new URLSearchParams({ state: 'open', limit: '100' }));
  for (const ballot of items) {
    if (ballot.mode !== 'sandbox') continue;
    const { candidate } = await actor.read('getBallot', { ballotId: ballot.id });
    if (candidate.documentId === documentId) return ballot;
  }
}

export async function participationBallot(browser, title) {
  const operator = await session(browser, 'operator');
  const author = await session(browser, 'employee');
  const draft = await proposalFixture(author, operator, { documentId: 'doc_self_hosted_deployment', title });
  const ballot = await ballotFixture(operator, draft);
  return async () => operator.write('cancelBallot', {
    candidateVersionId: ballot.candidateVersionId,
    reason: 'End this disposable visual fixture.',
  }, { ballotId: ballot.id });
}
