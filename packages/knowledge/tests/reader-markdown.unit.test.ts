import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesReaderPassage, renderBookMarkdown } from '../src/reader-markdown.ts';

test('reader passage offsets follow rendered Unicode text within one stable section', () => {
  const source = 'Intro 😁\n\n## Suivi café\n\nA **supplier** &amp; [applicant](/example).  \nNext line\nsoft break.\n\n`done`';
  const { html, headings, sections, initialId } = renderBookMarkdown(source);
  assert.deepEqual(headings, [{ id: 'suivi-cafe', title: 'Suivi café' }]);
  assert.equal(sections.get(initialId), 'Intro 😁');
  assert.equal(sections.get('suivi-cafe'), 'Suivi café\nA supplier & applicant.\nNext line soft break.\ndone');
  assert.match(html, /<strong>supplier<\/strong> &amp; <a href="\/example">applicant<\/a>\.<br>Next line/);
  assert.ok(matchesReaderPassage(source, { sectionId: initialId, start: 6, end: 7, quote: '😁' }));
  assert.ok(matchesReaderPassage(source, { sectionId: 'suivi-cafe', start: 13, end: 21, quote: 'supplier' }));
  assert.equal(matchesReaderPassage(source, { sectionId: initialId, start: 6, end: 8, quote: '😁' }), false);
  assert.equal(matchesReaderPassage(source, { sectionId: initialId, start: 6, end: 7, quote: '😃' }), false);
});

test('inline section numbers do not change the saved wording or passage offsets', () => {
  const source = '## Scope\n\nEach member can read the policy.\n\n## Reporting';
  const original = renderBookMarkdown(source);
  const numbered = renderBookMarkdown(source, 'edition-', { sectionNumbers: true });
  assert.deepEqual(numbered.headings, original.headings);
  assert.deepEqual(numbered.passages, original.passages);
  assert.match(numbered.html, /id="edition-scope"><span [^>]*data-reader-start="0" data-reader-prefix-length="3">1\. Scope<\/span>/);
  assert.match(numbered.html, /id="edition-reporting"><span [^>]*data-reader-start="0" data-reader-prefix-length="3">2\. Reporting<\/span>/);
});
