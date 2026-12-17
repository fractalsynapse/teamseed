import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks, type BookSnapshot, type Edition } from '../../knowledge/src/books.ts';
import { designatedPolicyId } from '../../knowledge/src/cooperative-policy.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { Executor } from './proposal-records.ts';

function projectPolicy(snapshot: BookSnapshot, edition: Edition) {
  const state = snapshot.effective(edition.document_id)?.id === edition.id ? 'effective' as const
    : edition.effectiveAt ? 'historical' as const : 'sandbox' as const;
  return { id: edition.id, documentId: edition.document_id, title: edition.content.title,
    state, rules: edition.content.votingRules!,
    ...(edition.chamber_labels && { chamberLabels: edition.chamber_labels }),
    path: sitePath('document-version', { documentId: edition.document_id, versionId: edition.id }) };
}

export async function readVotingPolicies(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, now: Date) {
  const documentId = await designatedPolicyId(db, actor.workspaceId);
  const snapshot = await readBooks(publishing, db, actor, now);
  const eligibleId = documentId && snapshot.books.get(documentId)?.document_type === 'policy' ? documentId : undefined;
  const effectiveId = eligibleId ? snapshot.effective(eligibleId)?.id : undefined;
  const editions = eligibleId ? snapshot.history(eligibleId)
    .filter((edition) => edition.content.votingRules && (!edition.effectiveAt || edition.effectiveAt <= now)) : [];
  editions.sort((a, b) => Number(b.id === effectiveId) - Number(a.id === effectiveId) || b.number - a.number);
  return { snapshot, editions, effectiveId };
}

export async function effectiveVotingPolicy(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, now: Date) {
  const { snapshot, editions, effectiveId } = await readVotingPolicies(publishing, db, actor, now);
  const current = editions.find(({ id }) => id === effectiveId);
  return current ? projectPolicy(snapshot, current) : undefined;
}

export async function listVotingPolicies(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, input: PageInput, now = new Date()) {
  const { snapshot, editions } = await readVotingPolicies(publishing, db, actor, now);
  return membershipPage(db, actor, input, ['voting-policies'], async (after, limit) => {
    const from = editions.findIndex(({ id }) => id === after) + 1;
    return editions.slice(from, from + limit).map((edition) => projectPolicy(snapshot, edition));
  });
}

export async function getVotingPolicyWithEditionNumber(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, policyVersionId: string, now = new Date()) {
  const { snapshot, editions } = await readVotingPolicies(publishing, db, actor, now);
  const edition = editions.find(({ id }) => id === policyVersionId);
  if (!edition) throw unavailableRecord();
  return { policy: projectPolicy(snapshot, edition), policyEditionNumber: edition.number };
}

export async function getVotingPolicy(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, policyVersionId: string, now = new Date()) {
  const { policy } = await getVotingPolicyWithEditionNumber(publishing, db, actor, policyVersionId, now);
  return policy;
}
