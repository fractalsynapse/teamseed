import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { accountMemberships, listMemberships, type projectMembership } from '../../access/src/membership/memberships.ts';
import { membershipPage, type ChamberClass, type PageInput } from '../../access/src/membership/records.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';
import { listProposals } from './proposal-lists.ts';
import { effectiveVotingPolicy } from './voting-policy.ts';

export type ChamberMembership = ReturnType<typeof projectMembership>;
type ChamberActivity = { target: { type: string; id: string; versionId?: string }; title: string; stateLabel: string; path: string; candidateNumber?: number };
const classes: ChamberClass[] = ['employee', 'customer', 'supplier', 'investor'];
const chamberId = (chamber: ChamberClass) => `chamber_${chamber}`;

export function chamberPath(chamber: ChamberClass) {
  return sitePath('chamber', { chamberId: chamberId(chamber) });
}

export function chamberRegistry() {
  return classes.map((chamberClass) => {
    return { id: chamberId(chamberClass), class: chamberClass,
      name: `${chamberClass[0].toUpperCase()}${chamberClass.slice(1)} chamber`, path: chamberPath(chamberClass) };
  });
}

type Chamber = ReturnType<typeof chamberRegistry>[number] & { memberships: ChamberMembership[] };

async function actorChambers(db: Executor, actor: Principal) {
  const memberships = await accountMemberships(db, actor);
  return chamberRegistry().map((chamber) => ({ ...chamber, memberships: memberships.filter((membership) => membership.class === chamber.class) }));
}

export async function listChambers(db: Executor, actor: Principal, input: PageInput) {
  const chambers = await actorChambers(db, actor);
  return membershipPage(db, actor, input, ['chambers'], async (after, limit) => {
    const index = chambers.findIndex(({ id }) => id === after);
    return chambers.slice(index + 1, index + 1 + limit);
  });
}

async function activeRoster(db: Executor, actor: Principal, chamber: ChamberClass) {
  const roster: ChamberMembership[] = [];
  let cursor: string | undefined;
  do {
    const page = await listMemberships(db, actor, { limit: 100, class: chamber, state: 'active', cursor });
    roster.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return roster;
}

async function chamberActivity(db: Executor, actor: Principal, chamber: ChamberClass): Promise<ChamberActivity[]> {
  const at = new Date();
  const snapshot = await readBooks(db, actor, at);
  const readableIds = (scope: string) => [...snapshot.books.values()].filter((book) => canWriteProposal(actor, book, scope)).map(({ id }) => id);
  const context = `FROM ballots b JOIN governance_editions rule ON rule.id = b.policy_version_id
    JOIN governance_editions edition ON edition.id = b.candidate_version_id`;
  const includesClass = `rule.content -> 'votingRules' -> 'chambers' @> jsonb_build_array(jsonb_build_object('class', $2::text))`;
  type Activity = { id: string; proposal_id: string; document_id: string; version_id: string; title: string };
  function candidateMetadata(item: Activity) {
    const edition = snapshot.exact(item.document_id, item.version_id);
    return edition ? { title: item.title, candidateNumber: edition.number } : { title: item.title };
  }
  const [open, decided, policy] = await Promise.all([
    db.query<Activity>(`SELECT b.id, b.proposal_id, b.document_id, edition.id AS version_id, edition.content ->> 'title' AS title ${context}
      WHERE b.document_id = ANY($1::text[]) AND ${includesClass} AND b.terminal_state IS NULL AND b.opens_at <= $3 AND b.closes_at > $3
      ORDER BY b.closes_at, b.id LIMIT 4`, [readableIds('ballots:read'), chamber, at]),
    db.query<Activity & { outcome: string }>(`SELECT d.id, b.proposal_id, b.document_id, edition.id AS version_id, edition.content ->> 'title' AS title, d.outcome
      ${context} JOIN governance_decisions d ON d.ballot_id = b.id WHERE b.document_id = ANY($1::text[]) AND ${includesClass}
      ORDER BY d.decided_at DESC, d.id LIMIT 4`, [readableIds('decisions:read'), chamber]),
    effectiveVotingPolicy(db, actor, at),
  ]);
  const discussion = policy?.rules.chambers.some(({ class: capacity }) => capacity === chamber)
    ? await listProposals(db, actor, { state: 'deliberation', limit: 4 }, at) : undefined;
  const openBallots = open.rows.map((item) => ({ target: { type: 'proposal', id: item.proposal_id, versionId: item.version_id },
    ...candidateMetadata(item), stateLabel: 'Open', path: sitePath('ballot', { ballotId: item.id }) }));
  const openProposals = (discussion?.items ?? []).map((item) => ({
    target: { type: 'proposal', id: item.id, versionId: item.candidateVersionId },
    title: item.title, ...(item.candidateNumber && { candidateNumber: item.candidateNumber }), stateLabel: 'In deliberation', path: item.path,
  }));
  const ballotCount = Math.max(2, 4 - openProposals.length);
  return [
    ...[...openBallots.slice(0, ballotCount), ...openProposals].slice(0, 4),
    ...decided.rows.map((item) => ({ target: { type: 'decision', id: item.id, versionId: item.version_id },
      ...candidateMetadata(item), stateLabel: item.outcome === 'adopted' ? 'Adopted' : item.outcome === 'rejected' ? 'Rejected' : 'No quorum',
      path: sitePath('decision', { decisionId: item.id }) })),
  ];
}

export async function getChamber(db: Executor, actor: Principal, chamberId: string): Promise<{
  chamber: Chamber; visibleActivity: ChamberActivity[]; roster?: ChamberMembership[];
}> {
  const chamber = (await actorChambers(db, actor)).find(({ id }) => id === chamberId);
  if (!chamber) throw unavailableRecord();
  const [visibleActivity, roster] = await Promise.all([chamberActivity(db, actor, chamber.class),
    scopedCapability(actor, 'membership:admin', null) ? activeRoster(db, actor, chamber.class) : undefined]);
  return { chamber, visibleActivity, ...(roster ? { roster } : {}) };
}
