import { expect, type Browser, type Page } from '@playwright/test';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { sessionCommands } from '../../acceptance/browser/session-commands.ts';

import type { MeasureTarget } from '../../../packages/contracts/src/measure-target.ts';

export { sessionCommands };

type Actor = Awaited<ReturnType<typeof sessionCommands>>;
type ProposalDraft = {
  documentId?: string;
  title?: string;
  summary?: string;
  bodyMarkdown?: string;
  measureTargetChanges?: MeasureTarget[];
  rationale?: string;
  deliberate?: boolean;
};
type ProposalCandidate = {
  documentId: string;
  baseVersionId: string | null;
  candidateVersionId: string;
  title: string;
  rationale?: string;
  deliberate?: boolean;
};

export async function session(browser: Browser, role: NonNullable<Parameters<typeof signIn>[2]>, existingPage?: Page) {
  const baseURL=process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
  expect(process.env.TEAMSEED_AUDIT_PROJECT).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  const page=existingPage ?? await browser.newPage({baseURL});
  await signIn(page,'/work/account',role);
  return sessionCommands(page);
}

export async function proposalFixture(author: Actor,operator: Actor,{documentId='doc_supplier_onboarding',title='Supplier onboarding parity review',
  summary='Refine the application checklist and assign a backup reviewer.',bodyMarkdown,measureTargetChanges,rationale,deliberate=true}: ProposalDraft = {}){
  const {effectiveVersion:base}=await author.read('getDocument',{documentId});
  const version=await author.write('createDocumentVersion',{
    baseVersionId:base.id,title:base.title,summary,
    bodyMarkdown:bodyMarkdown??base.bodyMarkdown+'\n\n## Applicant follow-up checklist\n\nConfirm receipt with the applicant.',
    measureTargetChanges,
    links:base.links.map(({relation,target}: {relation: string; target: object})=>({relation,target})),
  },{documentId},201);
  const proposal=await submitCandidate(author,operator,{documentId,baseVersionId:base.id,candidateVersionId:version.id,title,rationale,deliberate});
  return {version,proposal,base};
}

export async function submitCandidate(author: Actor,operator: Actor,{deliberate=true,rationale='Give applicants a clear process, named contacts, and a recorded response.',...candidate}: ProposalCandidate){
  const proposal=await author.write('createProposal',{...candidate,rationale},{},201);
  const params={proposalId:proposal.id};
  const {candidateVersionId}=candidate;
  const submitted=await author.write('sendProposalForReview',{candidateVersionId,expectedRevision:proposal.revision},params);
  return deliberate ? operator.write('openDeliberation',{candidateVersionId,expectedRevision:submitted.revision},params) : submitted;
}

export async function ballotFixture(operator: Actor,{version,proposal}: {version: {id: string}; proposal: {id: string}},close: number | string = 3600,opensAt?: string,effectiveAtIfAdopted?: string){
  const params={proposalId:proposal.id};
  const preview=await operator.read('previewBallot',params,new URLSearchParams({candidateVersionId:version.id}));
  const closesAt=typeof close==='number' ? new Date(Date.now()+1000*close).toISOString() : close;
  return operator.write('openBallot',{candidateVersionId:version.id,policyVersionId:preview.policy.id,opensAt:opensAt??new Date().toISOString(),closesAt,
    ...(preview.policy.rules.effectiveTiming==='scheduled_in_ballot'?{effectiveAtIfAdopted:effectiveAtIfAdopted??closesAt}:{})},params,201);
}

export async function openBallotFor(actor: Actor, documentId = 'doc_supplier_onboarding') {
  const { items } = await actor.read('listBallots', {}, new URLSearchParams({ state: 'open', limit: '100' }));
  for (const ballot of items) {
    if (ballot.mode !== 'sandbox') continue;
    const { candidate } = await actor.read('getBallot', { ballotId: ballot.id });
    if (candidate.documentId === documentId) return ballot;
  }
}

export async function participationBallot(browser: Browser, title: string) {
  const operator = await session(browser, 'operator');
  const author = await session(browser, 'employee');
  const draft = await proposalFixture(author, operator, { documentId: 'doc_self_hosted_deployment', title });
  const ballot = await ballotFixture(operator, draft);
  return async () => operator.write('cancelBallot', {
    candidateVersionId: ballot.candidateVersionId,
    reason: 'End this disposable visual fixture.',
  }, { ballotId: ballot.id });
}
