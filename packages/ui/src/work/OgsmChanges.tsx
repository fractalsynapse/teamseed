import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { BookEdition } from '../../../knowledge/src/projection.ts';

type Parent = NonNullable<NonNullable<BookEdition['ogsm']>['parent']>;
export type ParentOption = { id: string; title: string; effectiveVersionId: string | null; type: string };
type ParentLink = Pick<Parent, 'documentId' | 'versionId' | 'title' | 'path'>;
type OgsmVersion = { successCriterion?: string; ogsm?: { parent?: ParentLink | null } };

export function draftOgsmParent(id: string, type: string | undefined, options: ParentOption[],
  previous: Parent | null | undefined, exactPath: string) {
  const parentChoices = options.filter((option) => option.type === type);
  const pinned = previous && previous.documentType === type ? previous : undefined;
  if (pinned && !parentChoices.some((option) => option.id === pinned.documentId)) {
    parentChoices.push({ id: pinned.documentId, title: pinned.title, effectiveVersionId: pinned.versionId, type: pinned.documentType });
  }
  const option = parentChoices.find((entry) => entry.id === id);
  const versionId = option?.effectiveVersionId;
  const selectedParent = pinned?.documentId === id ? pinned : option && versionId ? {
    documentId: option.id, versionId, title: option.title,
    path: expandPath(exactPath, { documentId: option.id, versionId }),
  } : undefined;
  return { parentChoices, selectedParent };
}

export function compareOgsm(base: OgsmVersion | null | undefined, candidate: OgsmVersion) {
  const previousCriterion = base?.successCriterion || undefined;
  const proposedCriterion = candidate.successCriterion || undefined;
  const previousParent = base?.ogsm?.parent;
  const proposedParent = candidate.ogsm?.parent;
  const criterion = previousCriterion === proposedCriterion ? undefined : { before: previousCriterion, after: proposedCriterion };
  const parent = previousParent?.documentId === proposedParent?.documentId && previousParent?.versionId === proposedParent?.versionId
    ? undefined : { before: previousParent, after: proposedParent };
  return { criterion, parent };
}

function parentLink(parent?: ParentLink | null) {
  return parent ? <a href={parent.path}>{parent.title}</a> : 'None';
}

export function OgsmChangeRows({ changes: { criterion, parent } }: { changes: ReturnType<typeof compareOgsm> }) {
  return <>
    {criterion && <div><dt>Success criterion</dt><dd>{criterion.before ?? 'None'} → {criterion.after ?? 'None'}</dd></div>}
    {parent && <div><dt>Linked parent</dt><dd>{parentLink(parent.before)} → {parentLink(parent.after)}</dd></div>}
  </>;
}

export function DraftOgsmChanges({ base, criterion, parent }: {
  base: BookEdition; criterion?: string; parent?: ParentLink;
}) {
  const changes = compareOgsm(base, { successCriterion: criterion, ogsm: { parent } });
  return (changes.criterion || changes.parent) && <section className="draft-governing-changes" aria-label="Changes to governing data">
    <h3>Changes to governing data</h3>
    <dl><OgsmChangeRows changes={changes} /></dl>
  </section>;
}
