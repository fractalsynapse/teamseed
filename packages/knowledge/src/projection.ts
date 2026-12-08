import { sitePath } from '../../contracts/src/site.ts';
import type { Book, BookSnapshot, Edition } from './books.ts';

const pathFor = (book: Book, edition?: Edition) => edition
  ? sitePath('document-version', { documentId: book.id, versionId: edition.id })
  : sitePath('document', { documentId: book.id });
const citationFor = (edition: Edition) => `teamseed://documents/${encodeURIComponent(edition.document_id)}/versions/${encodeURIComponent(edition.id)}`;

function bookLink(book: Book, edition: Edition, exact: boolean) {
  return {
    documentType: book.document_type, title: edition.content.title, path: pathFor(book, exact ? edition : undefined),
    versionId: edition.id, documentId: book.id, citationUri: citationFor(edition),
  };
}

export function authoredParent(edition: Edition) {
  const links = edition.content.links.filter((link) => link.target.type === 'document');
  return (links.find((link) => link.relation === 'serves_goal') ?? links.find((link) => link.relation === 'serves_objective'))?.target;
}

function projectParent(snapshot: BookSnapshot, edition: Edition, exact: boolean) {
  const pin = authoredParent(edition);
  const parentBook = pin ? snapshot.books.get(pin.id) : undefined;
  const parentVersion = pin && (exact && pin.versionId ? snapshot.exact(pin.id, pin.versionId) : !exact ? snapshot.effective(pin.id) : undefined);
  return parentVersion && parentBook ? bookLink(parentBook, parentVersion, exact) : null;
}

export function projectRelationships(snapshot: BookSnapshot, edition: Edition, mode: 'current' | 'exact') {
  const exact = mode === 'exact';
  const children = [];
  for (const child of snapshot.books.values()) {
    const childEdition = exact
      ? snapshot.history(child.id).find((candidate) => {
        if (!candidate.effectiveAt || candidate.effectiveAt > snapshot.at) return false;
        const childPin = authoredParent(candidate);
        return childPin?.id === edition.document_id && childPin.versionId === edition.id;
      })
      : snapshot.effective(child.id);
    if (childEdition && authoredParent(childEdition)?.id === edition.document_id) children.push(bookLink(child, childEdition, exact));
  }
  children.sort((left, right) => left.title.localeCompare(right.title) || left.documentId.localeCompare(right.documentId));
  return { parent: projectParent(snapshot, edition, exact), children };
}

export function projectBook(snapshot: BookSnapshot, book: Book, selected?: Edition, mode: 'current' | 'exact' = 'current') {
  const effective = snapshot.effective(book.id);
  const selectedEdition = selected ?? effective;
  const parent = selectedEdition ? projectParent(snapshot, selectedEdition, mode === 'exact') : null;
  return {
    id: book.id, type: book.document_type, title: selectedEdition?.content.title ?? book.title,
    teamId: book.team_id, visibility: book.visibility, effectiveVersionId: effective?.id ?? null, path: pathFor(book),
    ...(parent ? { ogsmParent: parent } : {}),
  };
}

export function projectEditionSummary(snapshot: BookSnapshot, book: Book, edition: Edition) {
  const at = edition.effectiveAt;
  const status = !at ? (edition.participant_visible ? 'proposed' : 'draft')
    : at > snapshot.at ? 'adopted' : snapshot.effective(book.id)?.id === edition.id ? 'in_force' : 'historical';
  return {
    id: edition.id, documentId: book.id, number: edition.number, parentVersionId: edition.parent_version_id,
    title: edition.content.title, summary: edition.content.summary, authorId: edition.author_id,
    createdAt: new Date(edition.created_at).toISOString(), effectiveAt: at?.toISOString() ?? null, decisionId: edition.decisionId,
    status, path: pathFor(book, edition), citationUri: citationFor(edition),
  };
}

export function projectEdition(snapshot: BookSnapshot, book: Book, edition: Edition) {
  const links = edition.content.links.flatMap((link) => {
    if (link.target.type !== 'document') return [];
    const target = snapshot.books.get(link.target.id);
    if (!target) return [];
    const version = link.target.versionId ? snapshot.exact(target.id, link.target.versionId) : undefined;
    if (link.target.versionId && !version) return [];
    return [{ relation: link.relation, target: link.target, title: version?.content.title ?? target.title, path: pathFor(target, version) }];
  });

  return {
    ...projectEditionSummary(snapshot, book, edition),
    bodyMarkdown: edition.content.bodyMarkdown, links, measureTargets: edition.content.measureTargets,
    ...(edition.content.successCriterion ? { successCriterion: edition.content.successCriterion } : {}),
    ...(edition.content.votingRules ? { votingRules: edition.content.votingRules } : {}),
    ...(edition.chamber_labels && { votingChamberLabels: edition.chamber_labels }),
    ...(['objective', 'goal', 'strategy'].includes(book.document_type) ? { ogsm: projectRelationships(snapshot, edition, 'exact') } : {}),
  };
}

export type BookEdition = ReturnType<typeof projectEdition>;
