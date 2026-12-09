import { chamberLabel, membershipDate } from './membership-labels.ts';

export const proposalStates = { draft: 'Draft', in_review: 'In review', deliberation: 'In deliberation', voting: 'Voting', decided: 'Decided' };
export const argumentVisibilityChanged = 'teamseed:argument-visibility-changed';

export function reviewNoteAuthor(authorId: string, viewer: { id: string; name: string }) {
  return authorId === viewer.id ? viewer.name : 'Reviewer';
}

export function discussionByline(record: { authorLabel?: string; authorClass?: string | null; authorChamberName?: string }) {
  const capacity = record.authorClass ? `${chamberLabel(record.authorClass, record.authorChamberName)} member` : undefined;
  return { name: record.authorLabel ?? capacity ?? 'Member', capacity: record.authorLabel ? capacity : undefined };
}

export function discussionBylineText(record: Parameters<typeof discussionByline>[0]) {
  const { name, capacity } = discussionByline(record);
  return capacity ? `${name} · ${capacity}` : name;
}

export function argumentReaderBylineText(record: Parameters<typeof discussionByline>[0] & { revisedAt: string }) {
  return `${discussionBylineText(record)} · ${membershipDate(record.revisedAt)}`;
}
