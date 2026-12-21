import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { accountMemberships } from '../../access/src/membership/memberships.ts';
import { withChamberLabels, type ChamberLabel } from '../../access/src/membership/chamber-labels.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { AmendmentConsent, VotingRules } from './voting-rules.ts';
import { documentChoice, namedChoices, type ChoiceQuery } from '../../access/src/named-choices.ts';
import { bookTitle, readBooks, type Book } from '../../knowledge/src/books.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';
import type { tallyElectorate } from './voting-tally.ts';

type Tally = ReturnType<typeof tallyElectorate>;
export type DecisionRow = {
  id: string; ballot_id: string; proposal_id: string; document_id: string; candidate_version_id: string; policy_version_id: string;
  mode: 'sandbox' | 'binding'; outcome: Tally['outcome']; class_tallies: Tally['classTallies']; tally_visibility: VotingRules['tallyVisibility'];
  decided_at: Date; effective_at: Date | null; adopted_version_id: string | null;
  chamber_labels: ChamberLabel[] | null;
  amendment_consent: AmendmentConsent | null;
  bylaw_approval_evidence: { reference: string; confirmedAt: string; confirmedBy: string } | null;
};

const selectDecision = `SELECT d.*, b.proposal_id, b.document_id, b.candidate_version_id, b.policy_version_id, b.mode,
  b.chamber_labels, b.amendment_consent FROM governance_decisions d JOIN ballots b ON b.id = d.ballot_id`;
type StoredDecision = Omit<DecisionRow, 'tally_visibility'>;

async function decisionRules(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, workspace: string, rows: StoredDecision[]) {
  const rules = await publishing.versions.workspaceEditions<{ votingRules?: VotingRules }>(db, workspace, rows.map(row => row.policy_version_id));
  return rows.flatMap(row => {
    const edition = rules.get(row.policy_version_id);
    return edition ? [{ ...row, tally_visibility: edition.content.votingRules?.tallyVisibility ?? 'operator_only' as const }] : [];
  });
}

function authorized(actor: Principal, book: Book) {
  return canWriteProposal(actor, book, 'decisions:read') && (actor.kind === 'human'
    || Boolean(selectRecordAuthority(actor, 'decisions:read', book.id, book.team_id, book.visibility)));
}

async function projectDecision(db: Executor, actor: Principal, book: Book, row: DecisionRow, documentTitle?: string) {
  const operator = actor.kind === 'human' && canWriteProposal(actor, book, 'ballots:finalize');
  const memberId = actor.kind === 'human' ? actor.id : selectRecordAuthority(actor, 'decisions:read', book.id, book.team_id, book.visibility)?.sponsorId;
  const member = row.tally_visibility !== 'operator_only' && memberId
    && (await accountMemberships(db, { ...actor, id: memberId })).some(({ state }) => state === 'active');
  return { id: row.id, ballotId: row.ballot_id, proposalId: row.proposal_id, documentId: row.document_id,
    candidateVersionId: row.candidate_version_id, policyVersionId: row.policy_version_id, mode: row.mode, outcome: row.outcome,
    decidedAt: row.decided_at.toISOString(), effectiveAt: row.effective_at?.toISOString() ?? null, adoptedVersionId: row.adopted_version_id,
    ...(documentTitle && { documentTitle }),
    ...(operator || member ? { classTallies: withChamberLabels(row.class_tallies, row.chamber_labels),
      ...(row.amendment_consent && { amendmentConsent: row.amendment_consent }) } : {}),
    ...(operator && row.bylaw_approval_evidence && { bylawApprovalEvidence: row.bylaw_approval_evidence }),
    path: sitePath('decision', { decisionId: row.id }), citationUri: `teamseed://decisions/${row.id}` };
}

export async function listDecisions(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, input: PageInput & { documentId?: string }, at = new Date()) {
  const snapshot = await readBooks(publishing, db, actor, at);
  const ids = [...snapshot.books.values()].filter((book) => authorized(actor, book)).map(({ id }) => id);
  if (input.documentId && !ids.includes(input.documentId)) throw unavailableRecord();
  return membershipPage(db, actor, input, ['decisions', input.documentId ?? null, ids], async (after, limit) => {
    const { rows } = await db.query<StoredDecision>(`${selectDecision}
      LEFT JOIN governance_decisions previous ON previous.id = $2
      WHERE b.document_id = ANY($1::text[]) AND ($3::text IS NULL OR b.document_id = $3)
      AND (previous.id IS NULL OR (d.decided_at, d.id COLLATE "C") < (previous.decided_at, previous.id COLLATE "C"))
      ORDER BY d.decided_at DESC, d.id COLLATE "C" DESC LIMIT $4`, [ids, after, input.documentId ?? null, limit]);
    const decisions = await decisionRules(publishing, db, actor.workspaceId, rows);
    return Promise.all(decisions.map((row) => projectDecision(db, actor, snapshot.book(row.document_id), row,
      snapshot.exact(row.document_id, row.candidate_version_id)?.content.title)));
  });
}

export function listDecisionDocumentOptions(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, input: ChoiceQuery & { documentId?: string }, at = new Date()) {
  return namedChoices(publishing.workspaces, db, actor, input, ['decision-documents'], input.documentId, async () => {
    const snapshot = await readBooks(publishing, db, actor, at);
    if (input.documentId) {
      const book = snapshot.book(input.documentId);
      if (!authorized(actor, book)) throw unavailableRecord();
      return [documentChoice(book.id, bookTitle(snapshot, book))];
    }
    const ids = [...snapshot.books.values()].filter((book) => authorized(actor, book)).map(({ id }) => id);
    const { rows } = await db.query<{ document_id: string }>(`SELECT DISTINCT b.document_id
      FROM governance_decisions d JOIN ballots b ON b.id = d.ballot_id WHERE b.document_id = ANY($1::text[])`, [ids]);
    return rows.map(({ document_id: id }) => documentChoice(id, bookTitle(snapshot, snapshot.book(id))));
  });
}

export async function readAuthorizedDecision(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, at = new Date()) {
  const { rows } = await db.query<StoredDecision>(`${selectDecision} WHERE d.id = $1`, [id]);
  const [row] = await decisionRules(publishing, db, actor.workspaceId, rows);
  if (!row) throw unavailableRecord();
  const snapshot = await readBooks(publishing, db, actor, at);
  const book = snapshot.book(row.document_id);
  const candidate = snapshot.exact(row.document_id, row.candidate_version_id);
  if (!authorized(actor, book) || !candidate) throw unavailableRecord();
  return { book, row, candidate };
}

export async function getDecision(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, at = new Date()) {
  const { row, book, candidate } = await readAuthorizedDecision(publishing, db, actor, id, at);
  return projectDecision(db, actor, book, row, candidate.content.title);
}
