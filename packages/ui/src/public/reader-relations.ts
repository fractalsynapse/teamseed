import { sitePath } from '../site/routes.ts';
import type { ProspectiveEdition, PublicBook } from '../../../publication/src/editions.ts';
import { publicTypeLabel } from './public-record-labels.ts';

export function readerRelations(book: PublicBook | ProspectiveEdition, published: boolean, adoptedHeading?: string) {
  const relatedPaths = new Set([book.ogsm?.parent?.path, ...(book.ogsm?.children ?? []).map(({ path }) => path)]);
  const purposePath = sitePath('public-edition', { slug: 'purpose' });
  const parentPurpose = book.documentType === 'objective' && book.links.find(({ path }) =>
    path === purposePath || path.startsWith(`${purposePath}/versions/`));
  const extra = book.links.filter(({ path }) => !relatedPaths.has(path) && (!parentPurpose || path !== parentPurpose.path));
  const relationsFirst = published && ['purpose', 'objective', 'goal'].includes(book.documentType ?? '');
  const childLabel = book.documentType === 'purpose' ? 'Objectives'
    : book.documentType === 'objective' ? 'Supporting goals' : 'Supporting strategies';
  const relatedLabel = book.kind === 'decision' ? adoptedHeading ?? 'Adopted edition' : 'Related governance documents';

  const related = [
    ...(parentPurpose ? [{ title: 'Parent purpose', links: [parentPurpose] }] : []),
    ...(book.ogsm?.parent ? [{ title: `Parent ${publicTypeLabel(book.ogsm.parent.documentType).toLowerCase()}`, links: [book.ogsm.parent] }] : []),
    ...(book.ogsm?.children.length ? [{ title: childLabel, links: book.ogsm.children }] : []),
    ...(extra.length ? [{ title: relatedLabel, links: extra, compactSpacing: published && book.kind === 'decision' }] : []),
  ];
  return { relationsFirst, relatedLabel, related };
}
