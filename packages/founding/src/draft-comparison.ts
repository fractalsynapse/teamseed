import { digestJson } from '../../runtime/src/idempotency.ts';
import type { DraftComparison, DraftSection, Snapshot } from './draft-model.ts';
import { characterizeIndex, withoutSectionNumber } from './book.ts';
import { sectionText } from './section-layout.ts';

// Unique sibling IDs turn a longest common subsequence into a longest increasing
// sequence of candidate positions. Choose the lexicographically first on ties.
function retainedOrder(before: DraftSection[], after: DraftSection[]) {
  const positions = new Map(after.map((row, index) => [row.id, index]));
  const common = before.flatMap(row => positions.has(row.id) ? [{ id: row.id, position: positions.get(row.id)! }] : []);
  const tree = new Uint32Array(after.length + 1);
  const lengths = new Map<number, { id: string; index: number; position: number }[]>();
  let longest = 0;
  for (let index = common.length - 1; index >= 0; index--) {
    const { id, position } = common[index];
    const reverse = after.length - position;
    let maximum = 0;
    for (let node = reverse - 1; node > 0; node -= node & -node) maximum = Math.max(maximum, tree[node]);
    const length = maximum + 1;
    for (let node = reverse; node < tree.length; node += node & -node) tree[node] = Math.max(tree[node], length);
    const entries = lengths.get(length) ?? [];
    entries.push({ id, index, position });
    lengths.set(length, entries);
    longest = Math.max(longest, length);
  }
  let previousIndex = -1;
  let previousPosition = -1;
  const ids = new Set<string>();
  for (let length = longest; length > 0; length--) {
    const options = lengths.get(length)!;
    const best = options.reduce<typeof options[number] | undefined>((winner, entry) =>
      entry.index > previousIndex && entry.position > previousPosition && (!winner || entry.id < winner.id) ? entry : winner, undefined)!;
    ids.add(best.id);
    previousIndex = best.index;
    previousPosition = best.position;
  }
  return ids;
}

export function compareDrafts(from: Snapshot, to: Snapshot): DraftComparison {
  const oldIndex = characterizeIndex(from.document.sections);
  const newIndex = characterizeIndex(to.document.sections);
  const before = new Map(oldIndex.map(row => [row.id, row]));
  const after = new Map(to.document.sections.map(row => [row.id, row]));
  const fromGroups = Map.groupBy(from.document.sections, row => row.parentId);
  const retained = new Set(to.document.sections.map(row => row.id));
  for (const [parent, siblings] of Map.groupBy(to.document.sections, row => row.parentId)) {
    const sameParent = siblings.filter(row => before.get(row.id)?.parentId === parent);
    const fixed = retainedOrder(fromGroups.get(parent) ?? [], sameParent);
    for (const row of siblings) if (!fixed.has(row.id)) retained.delete(row.id);
  }
  return { from: from.draft, to: to.draft, titleChanged: to.document.title !== from.document.title,
    summaryChanged: to.document.summary !== from.document.summary, rulesChanged: digestJson(to.votingRules ?? null) !== digestJson(from.votingRules ?? null),
    sections: [
      ...newIndex.map((row, index) => {
        const old = before.get(row.id) ?? null;
        const renumbered = Boolean(old?.displayNumber && row.displayNumber && old.displayNumber !== row.displayNumber);
        const sameWording = old && (old.sha256 === row.sha256 || (renumbered &&
          withoutSectionNumber(sectionText(from.document.bodyMarkdown, old)) === withoutSectionNumber(sectionText(to.document.bodyMarkdown, row))));
        return { sectionId: row.id, change: !old ? 'added' as const : sameWording ? 'unchanged' as const : 'changed' as const,
          moved: Boolean(old && !retained.has(row.id)), renumbered,
          before: old ? from.document.sections[old.position - 1] : null, after: to.document.sections[index] };
      }),
      ...from.document.sections.filter(row => !after.has(row.id)).map(row => ({ sectionId: row.id, change: 'removed' as const, moved: false, before: row, after: null })),
    ] };
}
