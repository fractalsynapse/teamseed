import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { participantName, participantsNamed } from '../../access/src/local-accounts.ts';
import { accountMemberships } from '../../access/src/membership/memberships.ts';
import { activeChamberClasses, membershipPage, scopedPageCursor, type ChamberClass, type PageInput } from '../../access/src/membership/records.ts';
import { proposalDiscussionPath } from '../../ui/src/site/routes.ts';
import { readBooks, type BookSnapshot, type DocumentLink } from '../../knowledge/src/books.ts';
import type { PassageAnchor } from '../../knowledge/src/reader-markdown.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { canWriteProposal, getProposal, proposalById, type Executor } from './proposal-records.ts';
import { getDecision } from './decision-records.ts';

export type Visibility = 'visible' | 'restricted';
export type Evidence = DocumentLink['target'];
export type ArgumentRow = { id: string; proposal_id: string; candidate_version_id: string; position: 'support' | 'oppose';
  author_id: string; author_class: ChamberClass | null; author_chamber_name: string | null; author_display_name: string | null;
  created_at: Date; revision_id: string; visibility: Visibility;
  title: string; body_markdown: string; evidence: Evidence[]; revision: number; revised_at: Date; current_revision_id: string;
  upvote_count: number; cursor_date: string; anchor: PassageAnchor | null };

function argumentSelect(exact = false) {
  const latest = 'SELECT * FROM proposal_argument_revisions WHERE argument_id = a.id ORDER BY revision DESC LIMIT 1';
  const join = exact ? 'JOIN proposal_argument_revisions r ON r.argument_id = a.id' : `JOIN LATERAL (${latest}) r ON true`;
  const current = exact ? `(SELECT id FROM (${latest}) current)` : 'r.id';
  return `SELECT a.*, a.created_at::text AS cursor_date,
    r.id AS revision_id, r.title, r.body_markdown, r.evidence, r.revision, r.created_at AS revised_at,
    ${current} AS current_revision_id, (SELECT count(*)::int FROM proposal_argument_upvotes u WHERE u.argument_revision_id = r.id) AS upvote_count
    FROM proposal_arguments a ${join}`;
}

export async function labelArguments(data: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, workspace: string, rows: ArgumentRow[]) {
  const labels = await data.workspaces.participantDisplayNames(db, workspace, rows.filter(row => row.visibility === 'visible').map(row => row.author_id));
  return rows.map(row => ({ ...row, author_display_name: labels.get(row.author_id) ?? null }));
}

export async function proposalDiscussion(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, proposalId: string, capability: string, lock = false) {
  const proposal = await proposalById(db, actor.workspaceId, proposalId, lock);
  const books = await readBooks(publishing, db, actor, new Date());
  const book = books.book(proposal.document_id);
  if (!canWriteProposal(actor, book, capability)) throw unavailableRecord();
  if (actor.grants && !selectRecordAuthority(actor, capability, book.id, book.team_id, book.visibility)) throw unavailableRecord();
  const moderator = actor.kind === 'human' && canWriteProposal(actor, book, 'arguments:moderate');
  return { proposal, book, moderator };
}

export async function argumentById(db: Executor, proposalId: string, argumentId: string, lock = false, revisionId?: string) {
  const { rows: [row] } = await db.query<ArgumentRow>(`${argumentSelect(Boolean(revisionId))} WHERE a.proposal_id = $1 AND a.id = $2
    ${revisionId ? 'AND r.id = $3' : ''} ${lock ? 'FOR UPDATE OF a' : ''}`, [proposalId, argumentId, ...(revisionId ? [revisionId] : [])]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function activeArgumentMember(db: Executor, actor: Principal) {
  const holdings = actor.kind === 'human' ? await accountMemberships(db, actor) : [];
  const classes = activeChamberClasses(holdings);
  const chamber = classes.length === 1 ? holdings.find(holding => holding.class === classes[0]) : undefined;
  return classes.length ? { authorClass: chamber?.class ?? null, authorChamberName: chamber?.chamberName ?? null } : undefined;
}

async function visibleEvidence(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, record: Evidence, snapshot: BookSnapshot, progress?: BookSnapshot) {
  if (record.type === 'document') {
    const book = snapshot.books.get(record.id);
    return Boolean(book && scopedCapability(actor, 'knowledge:read', book.team_id)
      && (!record.versionId || snapshot.exact(record.id, record.versionId)));
  }
  if (record.type === 'measure' && !record.versionId) {
    const { rows: [result] } = await db.query<{ document_id: string }>('SELECT document_id FROM strategy_measures WHERE id = $1', [record.id]);
    const strategy = result ? progress?.books.get(result.document_id) : undefined;
    return Boolean(strategy && scopedCapability(actor, 'progress:read', strategy.team_id));
  }
  if (!['proposal', 'decision'].includes(record.type) || record.versionId) return false;
  try {
    if (record.type === 'proposal') await getProposal(publishing, db, { ...actor, operationCapability: 'proposals:read' }, record.id);
    else await getDecision(publishing, db, { ...actor, operationCapability: 'decisions:read' }, record.id);
    return true;
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return false;
    throw error;
  }
}

export async function filterEvidence(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, evidence: Evidence[], books?: BookSnapshot) {
  if (!evidence.length) return evidence;
  const at = new Date();
  const [snapshot, progress] = await Promise.all([
    books ?? readBooks(publishing, db, { ...actor, operationCapability: 'knowledge:read' }, at),
    evidence.some(({ type }) => type === 'measure') ? readBooks(publishing, db, { ...actor, operationCapability: 'progress:read' }, at) : undefined,
  ]);
  const visible = await Promise.all(evidence.map((record) => visibleEvidence(publishing, db, actor, record, snapshot, progress)));
  return evidence.filter((_, index) => visible[index]);
}

export function projectArgument(row: ArgumentRow, evidence = row.evidence, anchor = row.anchor) {
  const authorLabel = row.visibility === 'visible' ? row.author_display_name ?? participantName(row.author_id) : undefined;
  return { id: row.id, proposalId: row.proposal_id, candidateVersionId: row.candidate_version_id, position: row.position,
    title: row.title, bodyMarkdown: row.body_markdown, evidence, authorId: row.author_id, authorClass: row.author_class,
    ...(authorLabel && { authorLabel }),
    ...(row.visibility === 'visible' && row.author_chamber_name && { authorChamberName: row.author_chamber_name }),
    createdAt: row.created_at.toISOString(), argumentRevisionId: row.revision_id, revision: row.revision, revisedAt: row.revised_at.toISOString(),
    upvoteCount: row.upvote_count, ...(anchor ? { anchor } : {}),
    path: `${proposalDiscussionPath(row.proposal_id, row.candidate_version_id)}&${new URLSearchParams({ argumentId: row.id, argumentRevisionId: row.revision_id })}` };
}

export async function discussionSources(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, documentId: string, candidateId: string, books?: BookSnapshot) {
  const snapshot = books ?? await readBooks(publishing, db, { ...actor, operationCapability: 'knowledge:read' }, new Date());
  const book = snapshot.books.get(documentId);
  if (!book || !canWriteProposal(actor, book, 'knowledge:read')) return [];
  const candidate = snapshot.exact(documentId, candidateId);
  const parent = candidate?.parent_version_id ? snapshot.exact(documentId, candidate.parent_version_id) : undefined;
  return candidate ? [candidate, ...(parent ? [parent] : [])] : [];
}

export async function visibleArgument(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, row: ArgumentRow, documentId: string, books?: BookSnapshot) {
  const evidence = await filterEvidence(publishing, db, actor, row.evidence, books);
  const sources = row.anchor ? await discussionSources(publishing, db, actor, documentId, row.candidate_version_id, books) : [];
  const anchor = sources.some(({ id }) => id === row.anchor?.versionId) ? row.anchor : null;
  return projectArgument(row, evidence, anchor);
}

export async function readVisibleArgument(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, proposalId: string, argumentId: string, revisionId?: string) {
  const context = await proposalDiscussion(publishing, db, actor, proposalId, 'arguments:read');
  const row = await argumentById(db, proposalId, argumentId, false, revisionId);
  if (row.visibility === 'restricted' && !context.moderator) throw unavailableRecord();
  return { ...context, row };
}

export async function getArgument(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, proposalId: string, argumentId: string, revisionId?: string) {
  const { row, proposal, book, moderator } = await readVisibleArgument(publishing, db, actor, proposalId, argumentId, revisionId);
  const { rowCount } = actor.kind === 'human' ? await db.query('SELECT 1 FROM proposal_argument_upvotes WHERE argument_revision_id = $1 AND participant_id = $2',
    [row.revision_id, actor.id]) : { rowCount: 0 };
  const actions: string[] = [];
  if (moderator) actions.push('moderateArgument');
  if (row.visibility === 'visible' && row.revision_id === row.current_revision_id && proposal.state === 'deliberation'
    && proposal.candidate_version_id === row.candidate_version_id && canWriteProposal(actor, book, 'arguments:post') && await activeArgumentMember(db, actor)) {
    actions.push('setArgumentUpvote', 'postArgumentComment');
    if (actor.id === row.author_id) actions.push('reviseArgument');
  }
  const [labeled] = await labelArguments(publishing, db, actor.workspaceId, [row]);
  return { argument: await visibleArgument(publishing, db, actor, labeled, book.id), currentRevisionId: row.current_revision_id,
    upvoted: Boolean(rowCount), actions, ...(moderator ? { visibility: row.visibility } : {}) };
}

export async function listArgumentRevisions(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, proposalId: string, argumentId: string, input: PageInput) {
  const { moderator, book } = await readVisibleArgument(publishing, db, actor, proposalId, argumentId);
  const page = await membershipPage(db, actor, input, ['argument-revisions', proposalId, argumentId, moderator, actor.grants ?? []], async (after, limit) => {
    const { rows } = await db.query<ArgumentRow>(`${argumentSelect(true)}
      LEFT JOIN proposal_argument_revisions previous ON previous.argument_id = a.id AND previous.id = $3
      WHERE a.proposal_id = $1 AND a.id = $2 AND ($4::boolean OR a.visibility = 'visible')
      AND (previous.id IS NULL OR r.revision < previous.revision) ORDER BY r.revision DESC LIMIT $5`, [proposalId, argumentId, after, moderator, limit]);
    const books = rows.some(({ evidence, anchor }) => evidence.length || anchor)
      ? await readBooks(publishing, db, { ...actor, operationCapability: 'knowledge:read' }, new Date()) : undefined;
    return Promise.all((await labelArguments(publishing, db, actor.workspaceId, rows)).map(async (row) => ({ id: row.revision_id, argument: await visibleArgument(publishing, db, actor, row, book.id, books) })));
  });
  return { items: page.items.map(({ argument }) => argument), nextCursor: page.nextCursor };
}

type ArgumentQuery = PageInput & { candidateVersionId?: string; position?: ArgumentRow['position']; q?: string; sectionId?: string };
type ArgumentCursor = { id: string; upvotes: number; date: string };

export async function listArguments(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, proposalId: string, input: ArgumentQuery) {
  const { proposal, book, moderator } = await proposalDiscussion(publishing, db, actor, proposalId, 'arguments:read');
  const candidate = input.candidateVersionId ?? proposal.candidate_version_id;
  const { rowCount } = await db.query(`SELECT 1 FROM proposal_candidates WHERE proposal_id = $1 AND version_id = $2
    AND discussion_opened_at IS NOT NULL`, [proposalId, candidate]);
  if (!rowCount) throw unavailableRecord();
  const query = input.q?.trim().toLocaleLowerCase('en-US') || null;
  const authors = query ? participantsNamed(query) : [];
  const sourceIds = input.sectionId ? (await discussionSources(publishing, db, actor, book.id, candidate)).map(({ id }) => id) : [];
  const { limit, cursor } = await scopedPageCursor<ArgumentCursor>(db, actor, input,
    ['ranked-arguments', proposalId, candidate, moderator, actor.grants ?? [], input.position ?? null, query, input.sectionId ?? null, sourceIds]);
  const after = input.cursor ? cursor.decode(input.cursor) : undefined;
  const { rows: results } = await db.query<ArgumentRow & { support_count: number; oppose_count: number }>(
    `WITH filtered AS (${argumentSelect()} WHERE a.proposal_id = $1 AND a.candidate_version_id = $2
      AND ($3::boolean OR a.visibility = 'visible')
      AND ($5::text IS NULL OR strpos(lower(r.title || E'\\n' || r.body_markdown), $5) > 0
        OR (a.visibility = 'visible' AND a.author_id = ANY($6::text[])))
      AND ($7::text IS NULL OR (a.anchor ->> 'versionId' = ANY($8::text[]) AND a.anchor ->> 'sectionId' = $7))),
    counts AS (SELECT
      (count(*) FILTER (WHERE position = 'support'))::int AS support_count,
      (count(*) FILTER (WHERE position = 'oppose'))::int AS oppose_count FROM filtered),
    ranked AS (SELECT * FROM filtered WHERE ($4::text IS NULL OR position = $4)
      AND ($9::int IS NULL OR (-upvote_count, created_at, id COLLATE "C") > (-$9, $10::timestamptz, $11::text COLLATE "C"))
      ORDER BY upvote_count DESC, created_at ASC, id COLLATE "C" ASC LIMIT $12)
    SELECT ranked.*, counts.* FROM counts LEFT JOIN ranked ON true
    ORDER BY ranked.upvote_count DESC, ranked.created_at ASC, ranked.id COLLATE "C" ASC`,
  [proposalId, candidate, moderator, input.position ?? null, query, authors, input.sectionId ?? null, sourceIds,
    after?.upvotes ?? null, after?.date ?? null, after?.id ?? null, limit + 1]);
  const rows = results.filter(({ id }) => id !== null);
  const [counts] = results;
  const entries = await labelArguments(publishing, db, actor.workspaceId, rows.slice(0, limit));
  const books = entries.some(({ evidence, anchor }) => evidence.length || anchor)
    ? await readBooks(publishing, db, { ...actor, operationCapability: 'knowledge:read' }, new Date()) : undefined;
  const last = entries.at(-1);
  return { items: await Promise.all(entries.map((row) => visibleArgument(publishing, db, actor, row, book.id, books))),
    positionCounts: { support: counts.support_count, oppose: counts.oppose_count },
    nextCursor: rows.length > limit && last ? cursor.encode({ id: last.id, upvotes: last.upvote_count, date: last.cursor_date }) : null };
}
