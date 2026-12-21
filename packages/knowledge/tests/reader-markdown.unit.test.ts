import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesReaderPassage, renderBookMarkdown } from '../src/reader-markdown.ts';

test('cooperative bylaws preserve numbered clauses and their passage anchors', () => {
  const source = '# Article I. Scope\n\n**1.1 Access.** A😀\n\n## Other';
  const rendered = renderBookMarkdown(source, '', { sectionNumbers: true });
  assert.deepEqual(rendered.headings.map(({ id }) => id), ['article-i-scope', '1-1-access', 'other']);
  assert.match(rendered.html, /<p id="1-1-access"><span [^>]*><strong>1\.1 Access\.<\/strong> A😀/);
  assert.ok(matchesReaderPassage(source, { sectionId: '1-1-access', start: 13, end: 14, quote: '😀' }));
  assert.deepEqual(renderBookMarkdown(source.replace('Article I. Scope', 'Publication guide')).headings.map(({ id }) => id),
    ['publication-guide', 'other']);
});
