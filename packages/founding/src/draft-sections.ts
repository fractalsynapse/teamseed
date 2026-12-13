import { createHash, randomUUID } from 'node:crypto';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { encodeBody, decodeBody, sectionLayout } from './section-layout.ts';
import type { ClauseChange, DraftContent, DraftSection, SectionBinding } from './draft-model.ts';

export const draftValidation = (message: string) => new OperationProblem(422, 'invalid_input', message);
const newId = () => 'clause_' + randomUUID();
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const matchKey = (parent: string | null, label: string) => JSON.stringify([parent, label]);

export function indexDraftSections(body: string, previous: DraftSection[] = [], bindings: SectionBinding[] = []): DraftSection[] {
  const layout = sectionLayout(body);
  if (layout.length > 10_000) throw draftValidation('The document has too many sections.');
  const explicit = new Map(bindings.map(row => [row.position, row.sectionId]));
  const reserved = new Set(explicit.values());
  const known = new Set(previous.map(row => row.id));
  if (explicit.size !== bindings.length || reserved.size !== bindings.length ||
    bindings.some(row => !known.has(row.sectionId) || !layout[row.position - 1])) throw draftValidation('The section identities are invalid.');

  const prior = Map.groupBy(previous.filter(row => !reserved.has(row.id)), row => matchKey(row.parentId, row.label));
  const next = Map.groupBy(layout.filter(row => !explicit.has(row.position)), row => JSON.stringify([row.parentPosition, row.label]));
  const ids = new Map<number, string>();
  const bytes = encodeBody(body);
  return layout.map(({ parentPosition, level: _, ...range }) => {
    const parentId = parentPosition === null ? null : ids.get(parentPosition)!;
    const candidates = prior.get(matchKey(parentId, range.label));
    const unique = next.get(JSON.stringify([parentPosition, range.label]))?.length === 1;
    const id = explicit.get(range.position) ?? (unique && candidates?.length === 1 ? candidates[0].id : newId());
    ids.set(range.position, id);
    return { ...range, id, parentId, sha256: sha(bytes.subarray(range.startByte, range.endByte)) };
  });
}

type Splice = { start: number; end: number; text: Buffer; prior?: DraftSection; newId?: string; parentId?: string | null };
const invalidChange = () => draftValidation('The proposed clauses do not match the granted draft or section boundaries.');

export function applyClauseChanges(base: DraftContent, changes: ClauseChange[]): DraftContent {
  const previous = base.sections;
  const byId = new Map(previous.map(section => [section.id, section]));
  const parents = Map.groupBy(previous, section => section.parentId);
  const used = new Set<string | null>();
  const source = Buffer.from(base.bodyMarkdown);
  const subtreeEnd = (section: DraftSection): DraftSection => {
    let tail = section;
    while (parents.get(tail.id)?.length) tail = parents.get(tail.id)!.at(-1)!;
    return tail;
  };
  const splices: Splice[] = changes.map(change => {
    const id = change.op === 'insert_after' ? change.afterSectionId : change.sectionId;
    if (used.has(id)) throw invalidChange();
    used.add(id);
    const section = id === null ? undefined : byId.get(id);
    if (id !== null && (!section || section.sha256 !== change.expectedSha256)) throw invalidChange();
    const text = Buffer.from(change.op === 'remove' ? '' : change.markdown);
    if (change.op === 'insert_after') {
      const offset = section ? subtreeEnd(section).endByte : 0;
      return { start: offset, end: offset, text, newId: newId(), parentId: section?.parentId ?? null };
    }
    if (!section || (change.op === 'remove' && parents.has(section.id))) throw invalidChange();
    return { start: section.startByte, end: section.endByte, text, prior: section, newId: change.op === 'remove' ? undefined : section.id,
      parentId: section.parentId };
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  const updated = new Map<number, { id: string; parentId: string | null }>();
  const fragments: Buffer[] = [];
  let end = 0;
  let shift = 0;
  const consumed = new Set<number>();
  const separators = new Map<number, number>();
  for (const change of splices) {
    if (change.start < end || consumed.has(change.start)) throw invalidChange();
    consumed.add(change.start);
    fragments.push(source.subarray(end, change.start), change.text);
    if (change.newId) {
      const leading = change.start === change.end && change.start > 0
        ? Buffer.byteLength(/^(?:[ \t]*(?:\r\n|\r|\n))+/.exec(change.text.toString('utf8'))?.[0] ?? '') : 0;
      if (leading) separators.set(change.start + shift + leading, leading);
      updated.set(change.start + shift + leading, { id: change.newId, parentId: change.parentId! });
    }
    shift += change.text.length - (change.end - change.start);
    end = change.end;
  }
  fragments.push(source.subarray(end));
  const bodyMarkdown = decodeBody(Buffer.concat(fragments));
  if (!bodyMarkdown.trim() || [...bodyMarkdown].length > 262_144) throw invalidChange();

  let changeIndex = 0;
  shift = 0;
  for (const section of previous) {
    while (splices[changeIndex]?.end <= section.startByte) {
      const splice = splices[changeIndex++];
      shift += splice.text.length - (splice.end - splice.start);
    }
    if (!used.has(section.id) || !splices.some(splice => splice.prior?.id === section.id)) {
      updated.set(section.startByte + shift, section);
    }
  }
  const layout = sectionLayout(bodyMarkdown);
  if (layout.length !== updated.size || layout.length > 10_000) throw invalidChange();
  const current = new Map<number, DraftSection>();
  const bytes = encodeBody(bodyMarkdown);
  for (const { parentPosition, level: _, ...section } of layout) {
    const expected = updated.get(section.startByte);
    const parentId = parentPosition === null ? null : current.get(parentPosition)!.id;
    if (!expected || expected.parentId !== parentId) throw invalidChange();
    const sha256 = sha(bytes.subarray(section.startByte, section.endByte));
    if ('sha256' in expected && expected.sha256 !== sha256 &&
      expected.sha256 !== sha(bytes.subarray(section.startByte, section.endByte - (separators.get(section.endByte) ?? 0)))) throw invalidChange();
    current.set(section.position, { ...section, id: expected.id, parentId, sha256 });
  }
  const originalLevels = sectionLayout(base.bodyMarkdown);
  const result = [...current.values()];
  for (const change of splices) {
    if (!change.prior || !change.newId) continue;
    const replacement = result.find(row => row.id === change.newId)!;
    if (layout[replacement.position - 1].level !== originalLevels[change.prior.position - 1].level) throw invalidChange();
  }
  return { ...base, bodyMarkdown, sections: result };
}
