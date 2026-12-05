import type { Principal } from '../../access/src/principal.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks, type BookSnapshot, type Edition } from '../../knowledge/src/books.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { Executor } from './proposal-records.ts';
import type { VotingRules } from './voting-tally.ts';

function projectPolicy(snapshot: BookSnapshot, edition: Edition) {
  const state = snapshot.effective(edition.document_id)?.id === edition.id ? 'effective' as const
    : edition.effectiveAt ? 'historical' as const : 'sandbox' as const;
  return { id: edition.id, documentId: edition.document_id, title: edition.content.title,
    state, rules: edition.content.votingRules as VotingRules,
    path: sitePath('document-version', { documentId: edition.document_id, versionId: edition.id }) };
}

async function readPolicies(db: Executor, actor: Principal, now: Date) {
  const snapshot = await readBooks(db, actor, now);
  const policies = [...snapshot.books.values()].filter(({ document_type }) => document_type === 'policy');
  const effectiveIds = new Set(policies.map(({ id }) => snapshot.effective(id)?.id));
  const editions = policies.flatMap((book) => snapshot.history(book.id)
    .filter((edition) => edition.content.votingRules && (!edition.effectiveAt || edition.effectiveAt <= now)));
  editions.sort((a, b) => Number(effectiveIds.has(b.id)) - Number(effectiveIds.has(a.id))
    || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
  return { snapshot, editions };
}

export async function listVotingPolicies(db: Executor, actor: Principal, input: PageInput, now = new Date()) {
  const { snapshot, editions } = await readPolicies(db, actor, now);
  return membershipPage(db, actor, input, ['voting-policies'], async (after, limit) => {
    const from = editions.findIndex(({ id }) => id === after) + 1;
    return editions.slice(from, from + limit).map((edition) => projectPolicy(snapshot, edition));
  });
}

export async function getVotingPolicy(db: Executor, actor: Principal, policyVersionId: string, now = new Date()) {
  const { snapshot, editions } = await readPolicies(db, actor, now);
  const edition = editions.find(({ id }) => id === policyVersionId);
  if (!edition) throw unavailableRecord();
  return projectPolicy(snapshot, edition);
}
