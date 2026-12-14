import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knowledgeXml, recordCounts, xmlKey, type XmlRecord } from '../src/xml/format.ts';

test('knowledge XML keeps original Markdown line endings and escapes content and typed links', () => {
  const edition = xmlKey('edition', 'v1');
  const records: XmlRecord[] = [{ id: 'a', key: xmlKey('document', 'a'), kind: 'document', title: 'B & C',
    links: [{ relation: 'has_edition', target: edition }],
    children: [{ id: 'v1', key: edition, kind: 'edition', markdown: '## Test\r\n\n<b> & ]]> 🌱\n' }] }];
  const xml = [...knowledgeXml({ id: 'xml_1', asOf: '2026-12-13T15:30:00Z', profile: 'current_edition' }, 'Te&am', records)].join('');
  assert.match(xml, /<source>Te&amp;am<\/source>/);
  assert.match(xml, /<title>B &amp; C<\/title>/);
  assert.ok(xml.includes('<markdown>## Test&#xD;\n\n&lt;b&gt; &amp; ]]&gt; 🌱\n</markdown>'));
  assert.ok(xml.includes(`<link relation="has_edition" target="${edition}"/>`));
  assert.deepEqual(recordCounts(records), [{ kind: 'document', count: 1 }, { kind: 'edition', count: 1 }, { kind: 'relationship', count: 1 }]);
});

test('byte-sensitive Markdown is encoded when XML 1.0 cannot preserve a literal value', () => {
  const markdown = 'original\u0000text';
  const xml = [...knowledgeXml({ id: 'xml_2', asOf: '2026-12-13T15:30:00Z', profile: 'current_edition' }, 'Team', [
    { id: 'a', key: xmlKey('edition', 'a'), kind: 'edition', markdown },
  ])].join('');
  assert.ok(xml.includes(`<field name="markdown" encoding="utf8-base64">${Buffer.from(markdown).toString('base64')}</field>`));
});

test('the template reader rejects external declarations and dangling relations', async () => {
  const { readTemplateFile } = await import('../src/xml/read-template.ts');
  const read = (text: string) => readTemplateFile(new Blob([text]).stream());
  const good = [...knowledgeXml({ id: 'foo', profile: 'template', asOf: '2026-12-13T15:30:00Z' }, 'Riverbend', [
    { id: 'article', key: 'x_article', kind: 'section', markdown: '## Title\r\nWords' },
  ])].join('');
  assert.equal((await read(good)).source, 'Riverbend');
  await assert.rejects(read(good.replace('<knowledge ', '<!DOCTYPE knowledge [<!ENTITY external SYSTEM "urn:unread">]><knowledge ')), /valid Teamseed/);
  await assert.rejects(read(good.replace('</record>', '<markdown>Ambiguous</markdown></record>')), /valid Teamseed/);
  await assert.rejects(read(good.replace('</knowledge>', '<record key="new" id="article" kind="section"/></knowledge>')), /valid Teamseed/);
  await assert.rejects(read(good.replace('</record>', '<link relation="to" target="missing"/></record>')), /valid Teamseed/);
});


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
