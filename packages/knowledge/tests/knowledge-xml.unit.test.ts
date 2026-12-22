import assert from 'node:assert/strict';
import { test } from 'node:test';

test('template wording updates preserve surrounding clauses and exact section identities', async () => {
  const { indexDraftSections } = await import('../../founding/src/draft-sections.ts');
  const { substituteTemplateClauses } = await import('../src/xml/template-graph.ts');
  const markdown = '## Article I. Membership\n\n### 1.1 Admission\n\nMembers join.\n\n### 1.2 Review\n\nReview the record.\n';
  const sections = indexDraftSections(markdown);
  const clause = sections[1];
  const edited = substituteTemplateClauses(markdown, sections, new Map([[clause.id, '### 1.1 Admission\n\nNew members join.']]));
  assert.equal(edited.bodyMarkdown, markdown.replace('Members join.', 'New members join.'));
  assert.deepEqual(edited.sections.map(section => section.id), sections.map(section => section.id));
  assert.throws(() => substituteTemplateClauses(markdown, sections, new Map([[clause.id, '# New members join.']])), /Keep the bylaw clause/);
});
