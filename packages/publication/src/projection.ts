import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import MarkdownIt from 'markdown-it';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { Executor } from '../../access/src/membership/records.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readAuthorizedDecision } from '../../governance/src/decision-records.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { authoredParent } from '../../knowledge/src/projection.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { publicEditionPaths, type PreviewSourceDetails, type ProjectionInput, type PublicationCandidate, type PublicTarget } from './editions.ts';

const markdown = new MarkdownIt({ html: false, linkify: false });
const titles = { adopted: 'Adopted', rejected: 'Rejected', no_quorum: 'No quorum' };
const decisionDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'America/New_York' });
const effectiveTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'America/New_York',
});

export function hasWorkspaceMarkdownLinks(text: string) {
  return markdown.parse(text, {}).some((block) => block.children?.some((token) => {
    const destination = token.attrGet(token.type === 'image' ? 'src' : 'href');
    return destination && !/^(?:#|https?:\/\/)/i.test(String(destination));
  }));
}

async function adoptionDecision(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, decisionId: string, versionId: string, now: Date) {
  try {
    const { row } = await readAuthorizedDecision(publishing, db, actor, decisionId, now);
    if (row.mode !== 'binding' || row.adopted_version_id !== versionId) return null;
    return { id: row.id, path: sitePath('decision', { decisionId: row.id }), decidedAt: row.decided_at.toISOString() };
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return null;
    throw error;
  }
}

export async function renderPublicationSource(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces'>, db: Executor, actor: Principal, input: PublicationCandidate, now: Date, includeSourceDetails = false) {
  const { slug, source } = input;
  const blockers: string[] = [];
  if (!scopedCapability(actor, 'publication:manage', null)) throw unavailableRecord();
  if (source.kind === 'decision') {
    const { book, row, candidate } = await readAuthorizedDecision(publishing, db, actor, source.decisionId, now);
    if (book.visibility !== 'organization') throw unavailableRecord();
    if (row.mode !== 'binding') blockers.push('A sandbox decision cannot be published.');
    const bookTitle = candidate.content.title.slice(0, 185);
    const adopted = row.outcome === 'adopted';
    const title = `${bookTitle} v${candidate.number} ${adopted ? 'adoption' : 'decision'}`;
    const summary = adopted ? `The adoption decision for ${bookTitle}.` : `Outcome: ${titles[row.outcome]}.`;
    const edition = `${bookTitle} version ${candidate.number}`;
    let outcome = `${summary} Recorded ${decisionDate.format(row.decided_at)}.`;
    if (adopted) {
      const workspace = await publishing.workspaces.readWorkspace(db, actor.workspaceId);
      if (!workspace) throw unavailableRecord();
      const name = workspace.name.replace(/[\\`*_{}\[\]()#+.!<>|~-]/g, '\\$&');
      outcome = `${name} adopted ${edition} on ${decisionDate.format(row.decided_at)}.`;
    }
    const body = [`## Outcome\n\n${outcome}`];
    if (row.effective_at) {
      const timing = row.effective_at <= now ? 'took effect' : 'takes effect';
      body.push(`## Effective date\n\nThe adopted edition ${timing} on ${effectiveTime.format(row.effective_at)} ET.`);
    }
    // The preview includes public-safe decision facts. Chamber tallies remain in the authorized decision reader.
    const projection: ProjectionInput = {
      source, edition: { kind: 'decision', slug, versionId: null, editionNumber: null, documentType: null, title, summary,
        bodyMarkdown: body.join('\n\n'), ...publicEditionPaths(slug, null) },
      targets: row.adopted_version_id ? [{ kind: 'document', id: row.document_id, versionId: row.adopted_version_id }] : [],
    };
    const sourceDetails: PreviewSourceDetails = { path: sitePath('decision', { decisionId: row.id }),
      effectiveAt: row.effective_at?.toISOString() ?? null, adoptionDecision: null, decisionRecordedAt: row.decided_at.toISOString() };
    return { projection, blockers, sourceDetails };
  }

  const snapshot = await readBooks(publishing, db, actor, now);
  const book = snapshot.book(source.documentId);
  const version = snapshot.exact(book.id, source.versionId);
  if (!version || book.visibility !== 'organization') throw unavailableRecord();
  if (!version.effectiveAt) blockers.push('The edition needs an authorized adoption before it can be published.');
  else if (version.effectiveAt > now) blockers.push(`This edition takes effect at ${version.effectiveAt.toISOString()}.`);
  else if (snapshot.effective(book.id)?.id !== version.id) blockers.push('A different edition is now in force.');
  const { title, summary, bodyMarkdown, links, successCriterion } = version.content;
  if (hasWorkspaceMarkdownLinks(bodyMarkdown)) blockers.push('Use public document relationships or links to public websites in the text.');
  const trackable = (target: { id: string; type: string; versionId?: string }): PublicTarget[] => {
    if (target.type !== 'document' && target.type !== 'decision') return [];
    return [{ kind: target.type, id: target.id, ...(target.versionId ? { versionId: target.versionId } : {}) }];
  };
  const pin = authoredParent(version);
  const parent = pin ? trackable(pin)[0] : undefined;
  const projection: ProjectionInput = {
    source, edition: { kind: 'document', slug, versionId: version.id, editionNumber: version.number, documentType: book.document_type, title, summary, bodyMarkdown,
      ...publicEditionPaths(slug, version.id), ...(successCriterion ? { successCriterion } : {}) },
    targets: [...links.flatMap(({ target }) => trackable(target)),
      ...(version.decisionId ? [{ kind: 'decision' as const, id: version.decisionId }] : [])], ...(parent ? { parent } : {}),
  };
  const sourceDetails: PreviewSourceDetails = { path: sitePath('document-version', { documentId: book.id, versionId: version.id }),
    effectiveAt: version.effectiveAt?.toISOString() ?? null,
    adoptionDecision: includeSourceDetails && version.decisionId ? await adoptionDecision(publishing, db, actor, version.decisionId, version.id, now) : null };
  return { projection, blockers, sourceDetails };
}
