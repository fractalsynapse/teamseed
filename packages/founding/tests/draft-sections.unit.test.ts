import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { applyClauseChanges, indexDraftSections } from '../src/draft-sections.ts';
import { sectionText } from '../src/section-layout.ts';
import { compareDrafts } from '../src/draft-comparison.ts';
import type { DraftContent, Snapshot } from '../src/draft-model.ts';

const text = '> Preamble 🐝\r\n\r\n## Article I\r\n\r\n**1.1 First.** Original é.\r\n\r\n**1.2 Second.** Original.\r\n';
const draft = (bodyMarkdown: string): DraftContent => ({ title: 'Bylaws', summary: 'Versioned', bodyMarkdown, sections: indexDraftSections(bodyMarkdown) });
test('indexes exact UTF-8 including CRLF, preamble and bold clauses independently', () => {
  const doc = draft(text);
  assert.equal(doc.sections.length, 4);
  assert.equal(doc.sections.map(row => sectionText(text, row)).join(''), text);
  assert.equal(doc.sections[2].label, '1.1 First');
  assert.equal(doc.sections[2].parentId, doc.sections[1].id);
  assert.equal(sectionText(text, doc.sections[2]), '**1.1 First.** Original é.\r\n\r\n');
  assert.equal(draft('~~~\n## Ignored\n~~~\n\n- **1.1 List.** Ignore.').sections.length, 1);
});

test('clause edits keep untouched bytes and anchored identity across Unicode changes', () => {
  const base = draft(text);
  const [, , first, last] = base.sections;
  const replacement = '**1.1 First.** Revised 🐝.\r\n\r\n';
  const result = applyClauseChanges(base, [
    { op: 'replace', sectionId: first.id, expectedSha256: first.sha256, markdown: replacement },
    { op: 'insert_after', afterSectionId: last.id, expectedSha256: last.sha256, markdown: '\r\n**1.3 Third.** Added.\r\n' },
  ]);
  assert.ok(result.bodyMarkdown.includes(replacement));
  assert.equal(result.sections[2].id, first.id);
  assert.equal(result.sections[3].id, last.id);
  assert.equal(result.sections[4].label, '1.3 Third');
  assert.throws(() => applyClauseChanges(base, [{ op: 'remove', sectionId: first.id, expectedSha256: last.sha256 }]), /do not match/i);
  assert.throws(() => applyClauseChanges(base, [{ op: 'replace', sectionId: first.id, expectedSha256: first.sha256, markdown: '## Outside\n\n' }]), /do not match/i);
});

test('paired IDs survive rename and relative order catches moves without marking inserts as moves', () => {
  const base = draft(text);
  const first = base.sections[2];
  const last = base.sections[3];
  const edited = text.replace(/\*\*1\.1[^]*$/u, '**1.2 Second.** Original.\r\n\r\n**1.1 Renamed.** Change.\r\n');
  const current = { ...base, bodyMarkdown: edited, sections: indexDraftSections(edited, base.sections, [{ position: 4, sectionId: first.id }]) };
  assert.equal(current.sections[3].id, first.id);
  assert.equal(current.sections[2].id, last.id);
  function snap(document: DraftContent): Snapshot {
    return { draft: { id: 'a', kind: 'bylaws', draftNumber: 2, parentDraftId: null, title: 'Bylaws', savedAt: '2026-12-11T00:00:00Z', savedBy: 'Founder', path: '/setup' }, document };
  }
  const compared = compareDrafts(snap(base), snap(current));
  assert.equal(compared.sections.filter(row => row.moved).length, 1);
  assert.equal(compared.sections.find(row => row.sectionId === first.id)?.change, 'changed');
  const renumberedMarkdown = text.replace('1.1 First', '1.3 First');
  const renumbered = { ...base, bodyMarkdown: renumberedMarkdown,
    sections: indexDraftSections(renumberedMarkdown, base.sections, [{ position:3,sectionId:first.id }]) };
  const sameWording = compareDrafts(snap(base),snap(renumbered)).sections.find(row => row.sectionId === first.id);
  assert.equal(sameWording?.renumbered,true);
  assert.equal(sameWording?.change,'unchanged');
  assert.equal(sameWording?.moved,false);
});
