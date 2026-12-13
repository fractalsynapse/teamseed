import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { requireActiveGrant, selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { validateVotingRules, votingChamberKeys } from '../../contracts/src/voting-rules.ts';
import { preserveInitialCaretaker } from '../../governance/src/bylaw-caretaker.ts';
import { lockChamberRegistry, requireRegisteredVotingChambers } from '../../access/src/membership/chamber-registry.ts';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';
import { commitIntent, type Json } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { readBooks, type Book, type BookSnapshot, type DocumentType, type EditionContent, type MeasureTarget } from './books.ts';
import { projectEdition } from './projection.ts';
import { applyEditionTargets, inheritComparison, invalidDraft } from './targets.ts';
import { designatedPolicyId } from './cooperative-policy.ts';
import type { AuthorizeDraftReview } from './draft-review.ts';

type NewBook = { title: string; type: DocumentType; teamId?: string; visibility?: Book['visibility'] };
type DraftVersion = Omit<EditionContent, 'measureTargets'> & { baseVersionId: string | null; measureTargetChanges?: MeasureTarget[] };

function verifyLinks(book: Book, input: DraftVersion, snapshot: BookSnapshot) {
  const parentRelation = book.document_type === 'goal' ? 'serves_objective' : book.document_type === 'strategy' ? 'serves_goal' : undefined;
  const parents = input.links.filter((link) => link.relation === parentRelation);
  if (parentRelation && parents.length !== 1) throw invalidDraft('Choose exactly one primary parent for this book.');
  if ((book.document_type === 'goal') !== Boolean(input.successCriterion)) throw invalidDraft('Provide a success criterion for a goal.');
  if (input.votingRules && book.document_type !== 'policy') throw invalidDraft('Only a voting policy can include voting rules.');
  if (input.links.some((link) => link.relation === 'serves_goal') && book.document_type !== 'strategy') throw invalidDraft('Only a strategy can serve a goal.');

  return input.links.map((link) => {
    if (link.relation === parentRelation && link.target.type !== 'document') throw invalidDraft('A primary parent needs a governance book.');
    if (link.target.type !== 'document') return link;
    const parent = snapshot.book(link.target.id);
    if (link.target.versionId && !snapshot.exact(parent.id, link.target.versionId)) throw unavailableRecord();
    if (link.relation !== parentRelation) return link;
    const expectedType = book.document_type === 'goal' ? 'objective' : 'goal';
    if (parent.document_type !== expectedType) throw invalidDraft(`The primary parent must be a ${expectedType}.`);
    const versionId = link.target.versionId ?? snapshot.effective(parent.id)?.id;
    if (!versionId) throw invalidDraft('Choose an exact edition of this parent.');
    return { ...link, target: { ...link.target, versionId } };
  });
}

export async function createBook(pool: Pool, principal: Principal, input: NewBook, idempotencyKey: string) {
  const title = input.title.trim();
  const teamId = input.teamId ?? null;
  const visibility = input.visibility ?? 'organization';
  const grant = selectRecordAuthority(principal, 'knowledge:draft', '', teamId, visibility);
  return commitIntent(pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'createDocument', targetId: teamId ?? principal.workspaceId,
    idempotencyKey, normalizedInput: { ...input, teamId, visibility, title },
  }, {
    async authorize(transaction) {
      if (teamId && !principal.teamIds.includes(teamId)) throw unavailableRecord();
      if (!scopedCapability(principal, 'knowledge:draft', teamId)) throw unavailableRecord();
      await requireActiveGrant(transaction, principal, grant);
      if (!title || (visibility === 'team' && !teamId)) throw invalidDraft('Enter a title and choose a team for team-only access.');
    },
    async execute(transaction) {
      const id = `doc_${randomUUID()}`;
      await transaction.query(`
        INSERT INTO governance_books (id, workspace_id, document_type, title, team_id, visibility, grant_id, sponsor_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [id, principal.workspaceId, input.type, title, teamId, visibility, grant?.id ?? null, grant?.sponsorId ?? null]);
      return { id, type: input.type, title, teamId, visibility, effectiveVersionId: null, path: sitePath('document', { documentId: id }) };
    },
  });
}

export async function createEdition(pool: Pool, principal: Principal, documentId: string, input: DraftVersion, idempotencyKey: string,
  authorizeDraftReview?: AuthorizeDraftReview) {
  const title = input.title.trim();
  const { draftReviewContext } = input;
  if (draftReviewContext && (!authorizeDraftReview || principal.kind !== 'human')) throw unavailableRecord();
  return commitIntent(pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'createDocumentVersion', targetId: documentId,
    idempotencyKey, async normalizedInput(transaction) {
      const changes = input.measureTargetChanges ?? [];
      const { rows: [base] } = changes.length && input.baseVersionId
        ? await transaction.query<{ content: EditionContent }>('SELECT content FROM governance_editions WHERE id = $1 AND document_id = $2',
          [input.baseVersionId, documentId]) : { rows: [] };
      const previous = new Map(base?.content.measureTargets.map((target) => [target.measureId, target]));
      return { ...input, title, measureTargetChanges: changes.map((change) => inheritComparison(change, previous.get(change.measureId)))
        .sort((a, b) => a.measureId.localeCompare(b.measureId)) } as Json;
    },
  }, {
    async authorize(transaction, replay) {
      const { rows: [target] } = await transaction.query<{ team_id: string | null; visibility: Book['visibility'] }>(`
        SELECT team_id, visibility FROM governance_books WHERE id = $1 AND workspace_id = $2 AND (visibility = 'organization' OR team_id = ANY($3::text[])) FOR UPDATE
      `, [documentId, principal.workspaceId, principal.teamIds]);
      if (!target || !scopedCapability(principal, 'knowledge:draft', target.team_id)) throw unavailableRecord();
      await requireActiveGrant(transaction, principal, selectRecordAuthority(principal, 'knowledge:draft', documentId, target.team_id, target.visibility));
      if (draftReviewContext && authorizeDraftReview)
        await authorizeDraftReview(transaction, principal, documentId, draftReviewContext, replay ? 'read' : 'save');
      if (replay && typeof replay === 'object' && !Array.isArray(replay) && typeof replay.id === 'string') {
        const current = await readBooks(transaction, principal, new Date());
        const edition = current.exact(documentId, replay.id);
        if (!edition) throw unavailableRecord();
        for (const link of edition.content.links) {
          if (link.target.type !== 'document') continue;
          current.book(link.target.id);
          if (link.target.versionId && !current.exact(link.target.id, link.target.versionId)) throw unavailableRecord();
        }
      }
    },
    async execute(transaction) {
      if (!title) throw invalidDraft('Enter a title for this edition.');
      const now = new Date();
      const snapshot = await readBooks(transaction, principal, now);
      const book = snapshot.book(documentId);
      const base = snapshot.effective(documentId);
      if ((base?.id ?? null) !== input.baseVersionId) {
        throw new OperationProblem(409, 'version_conflict', 'The governing edition has changed.', base ? { currentVersionId: base.id } : undefined);
      }
      const links = verifyLinks(book, input, snapshot);
      let chamberLabels;
      if (input.votingRules) {
        validateVotingRules(input.votingRules);
        const classes = votingChamberKeys(input.votingRules);
        await lockChamberRegistry(transaction, principal.workspaceId);
        await requireRegisteredVotingChambers(transaction, principal.workspaceId, classes);
        if (documentId === await designatedPolicyId(transaction, principal.workspaceId)) {
          await preserveInitialCaretaker(transaction, principal.workspaceId, input.votingRules.bylawAmendment, now);
        } else if (input.votingRules.bylawAmendment?.caretaker) {
          throw invalidDraft('Caretaker voting can only be enabled in the initial founding policy.');
        }
        chamberLabels = await chamberLabelsAt(transaction, principal.workspaceId, classes, new Date());
      }
      else if (book.document_type === 'policy' && documentId === await designatedPolicyId(transaction, principal.workspaceId)) {
        throw invalidDraft('Provide voting rules for the cooperative policy amendment.');
      }
      const changes = input.measureTargetChanges ?? [];
      if (changes.length && book.document_type !== 'strategy') throw invalidDraft('Measure targets belong on a strategy.');
      const { rows: measures } = await transaction.query<{ id: string; unit: string }>('SELECT id, unit FROM strategy_measures WHERE document_id=$1', [documentId]);
      const targets = applyEditionTargets(base?.content, input.bodyMarkdown, changes, measures);
      const content: EditionContent = {
        title, summary: input.summary, links, ...targets,
        ...(input.successCriterion ? { successCriterion: input.successCriterion } : {}),
        ...(input.votingRules ? { votingRules: input.votingRules } : {}),
        ...(draftReviewContext && { draftReviewContext }),
      };
      const { rows: [{ number }] } = await transaction.query<{ number: number }>(`SELECT COALESCE(MAX(number), 0) + 1 AS number
        FROM governance_editions WHERE document_id = $1`, [documentId]);
      const id = `ver_${randomUUID()}`;
      const grant = selectRecordAuthority(principal, 'knowledge:draft', documentId, book.team_id, book.visibility);
      const { rows: [entry] } = await transaction.query(`
        INSERT INTO governance_editions (id, document_id, number, parent_version_id, author_id, created_at, content, grant_id, sponsor_id, chamber_labels)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *
      `, [id, documentId, number, input.baseVersionId, principal.id, now, content, grant?.id ?? null, grant?.sponsorId ?? null,
        chamberLabels ? JSON.stringify(chamberLabels) : null]);
      return { ...projectEdition(snapshot, book, { ...entry, effectiveAt: null, decisionId: null }),
        ...(draftReviewContext && { draftReviewContext }) } as Json;
    },
  });
}
