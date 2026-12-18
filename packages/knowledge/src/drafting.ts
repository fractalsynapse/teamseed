import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { recordDocumentAuthority, recordEditionEvidence } from './edition-evidence.ts';
import { type DocumentVersions } from '@fractalsynapse/treeseed/documents';
import { createWorkspaceDocument, reviseWorkspaceDocument } from '@fractalsynapse/treeseed/knowledge/document-workflow';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { requireActiveGrant, selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { validateVotingRules, votingChamberKeys } from '../../governance/src/voting-rules.ts';
import { preserveInitialCaretaker } from '../../governance/src/bylaw-caretaker.ts';
import { lockChamberRegistry, requireRegisteredVotingChambers } from '../../access/src/membership/chamber-registry.ts';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';
import { IdempotencyConflict, type Json } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { readBooks, type Book, type BookSnapshot, type DocumentType, type Edition, type EditionContent, type MeasureTarget } from './books.ts';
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

export async function createBook(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions'>, pool: Pool, principal: Principal, input: NewBook, idempotencyKey: string) {
  const grant = selectRecordAuthority(principal, 'knowledge:draft', '', input.teamId ?? null, input.visibility ?? 'organization');
  return createWorkspaceDocument(publishing, pool, { actorId: principal.id, workspaceId: principal.workspaceId }, input, idempotencyKey, {
    async authorize(transaction, { teamId, visibility, title }) {
      if (teamId && !principal.teamIds.includes(teamId)) throw unavailableRecord();
      if (!scopedCapability(principal, 'knowledge:draft', teamId)) throw unavailableRecord();
      await requireActiveGrant(transaction, principal, grant);
      if (!title || (visibility === 'team' && !teamId)) throw invalidDraft('Enter a title and choose a team for team-only access.');
    },
    async project(transaction, record) {
      await recordDocumentAuthority(transaction, record.id, grant?.id, grant?.sponsorId);
      return { ...record, path: sitePath('document', { documentId: record.id }) };
    },
    conflict: message => new IdempotencyConflict(message),
  });
}

export async function createEdition(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, principal: Principal, documentId: string, input: DraftVersion, idempotencyKey: string,
  authorizeDraftReview?: AuthorizeDraftReview, versions: DocumentVersions = publishing.versions) {
  const { draftReviewContext } = input;
  if (draftReviewContext && (!authorizeDraftReview || principal.kind !== 'human')) throw unavailableRecord();
  return reviseWorkspaceDocument<Omit<Edition, 'effectiveAt' | 'decisionId'>, Json>(publishing, versions, pool,
    { workspaceId: principal.workspaceId, actorId: principal.id, teams: principal.teamIds }, documentId, input, idempotencyKey, {
    async normalize(transaction, title) {
      const changes = input.measureTargetChanges ?? [];
      const base = changes.length && input.baseVersionId
        ? await versions.readStoredEdition<{ content: EditionContent }>(transaction, documentId, input.baseVersionId) : undefined;
      const previous = new Map(base?.content.measureTargets.map((target) => [target.measureId, target]));
      return { ...input, title, measureTargetChanges: changes.map((change) => inheritComparison(change, previous.get(change.measureId)))
        .sort((a, b) => a.measureId.localeCompare(b.measureId)) } as Json;
    },
    async authorize(transaction, target, replay) {
      if (!scopedCapability(principal, 'knowledge:draft', target.team_id)) throw unavailableRecord();
      await requireActiveGrant(transaction, principal, selectRecordAuthority(principal, 'knowledge:draft', documentId, target.team_id, target.visibility));
      if (draftReviewContext && authorizeDraftReview)
        await authorizeDraftReview(transaction, principal, documentId, draftReviewContext, replay ? 'read' : 'save');
      if (replay && typeof replay === 'object' && !Array.isArray(replay) && typeof replay.id === 'string') {
        const current = await readBooks(publishing, transaction, principal, new Date(), undefined, versions);
        const edition = current.exact(documentId, replay.id);
        if (!edition) throw unavailableRecord();
        for (const link of edition.content.links) {
          if (link.target.type !== 'document') continue;
          current.book(link.target.id);
          if (link.target.versionId && !current.exact(link.target.id, link.target.versionId)) throw unavailableRecord();
        }
      }
    },
    unavailable: unavailableRecord,
    invalidTitle: () => invalidDraft('Enter a title for this edition.'),
    invalidBase: currentVersionId => new OperationProblem(409, 'version_conflict',
      'The governing edition has changed.', currentVersionId ? { currentVersionId } : undefined),
    conflict: message => new IdempotencyConflict(message),
    async prepare(transaction, now, title) {
      const snapshot = await readBooks(publishing, transaction, principal, now, undefined, versions);
      const book = snapshot.book(documentId);
      const base = snapshot.effective(documentId);
      let chamberLabels: Edition['chamber_labels'];
      const grant = selectRecordAuthority(principal, 'knowledge:draft', documentId, book.team_id, book.visibility);
      return {
        currentVersionId: base?.id ?? null,
        async content() {
          const links = verifyLinks(book, input, snapshot);
          if (input.votingRules) {
            validateVotingRules(input.votingRules);
            const classes = votingChamberKeys(input.votingRules);
            await lockChamberRegistry(transaction, principal.workspaceId);
            await requireRegisteredVotingChambers(transaction, principal.workspaceId, classes);
            if (documentId === await designatedPolicyId(transaction, principal.workspaceId)) {
              await preserveInitialCaretaker(publishing, transaction, principal.workspaceId, input.votingRules.bylawAmendment, now);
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
          return content;
        },
        async project(entry) {
          await recordEditionEvidence(transaction, entry.id, { grant: grant?.id, sponsor: grant?.sponsorId, chamberLabels });
          entry.chamber_labels = chamberLabels;
          entry.sponsor_id = grant?.sponsorId ?? null;
          return { ...projectEdition(snapshot, book, { ...entry, effectiveAt: null, decisionId: null }),
            ...(draftReviewContext && { draftReviewContext }) } as Json;
        },
      };
    },
  });
}
