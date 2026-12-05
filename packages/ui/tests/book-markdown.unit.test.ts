import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderBookMarkdown } from '../src/work/markdown.ts';

test('the book reader creates durable unique section anchors and escapes authored HTML', () => {
  const { headings, html } = renderBookMarkdown('# Scope\n\n## Scope\n\n## Scope 2\n\n<script>alert(1)</script>');
  assert.deepEqual(headings.map((heading) => heading.id), ['scope', 'scope-2', 'scope-2-2']);
  for (const heading of headings) assert.ok(html.includes(`id="${heading.id}"`));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
});
