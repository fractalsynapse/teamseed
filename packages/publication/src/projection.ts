import MarkdownIt from 'markdown-it';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { Executor } from '../../access/src/membership/records.ts';
import { readAuthorizedDecision } from '../../governance/src/decision-records.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { authoredParent } from '../../knowledge/src/projection.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { publicEditionPaths, type ProjectionInput, type PublicationCandidate, type PublicTarget } from './editions.ts';

const markdown = new MarkdownIt({ html: false, linkify: false });
const titles = { adopted: 'Adopted', rejected: 'Rejected', no_quorum: 'No quorum' };

export function hasWorkspaceMarkdownLinks(text: string) {
  return markdown.parse(text, {}).some((block) => block.children?.some((token) => {
    const destination = token.attrGet(token.type === 'image' ? 'src' : 'href');
    return destination && !/^(?:#|https?:\/\/)/i.test(String(destination));
  }));
}

export async function renderPublicationSource(db: Executor, actor: Principal, input: PublicationCandidate, now: Date) {
  const { slug, source } = input;
  const blockers: string[] = [];
  if (!scopedCapability(actor, 'publication:manage', null)) throw unavailableRecord();
  if (source.kind === 'decision') {
    const { book, row, candidate } = await readAuthorizedDecision(db, actor, source.decisionId, now);
    if (book.visibility !== 'organization') throw unavailableRecord();
    if (row.mode !== 'binding') blockers.push('A sandbox decision cannot be published.');
    const title = `${candidate.content.title.slice(0, 218)} decision`;
    const summary = `Outcome: ${titles[row.outcome]}.`;
    const body = [`## Outcome\n\n${summary}`, `## Dates\n\nRecorded ${row.decided_at.toISOString()}.`];
    if (row.effective_at) body.push(`## Effective date\n\n${row.effective_at.toISOString()}.`);
    // The preview includes public-safe decision facts. Chamber tallies remain in the authorized decision reader.
    const projection: ProjectionInput = {
      source, edition: { kind: 'decision', slug, versionId: null, editionNumber: null, documentType: null, title, summary,
        bodyMarkdown: body.join('\n\n'), ...publicEditionPaths(slug, null) },
      targets: row.adopted_version_id ? [{ kind: 'document', id: row.document_id, versionId: row.adopted_version_id }] : [],
    };
    return { projection, blockers };
  }

  const snapshot = await readBooks(db, actor, now);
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
  return { projection, blockers };
}
