import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicKnowledgeExportManifest } from '../../packages/publication/src/public-export.ts';
import { origin } from './live-clients.ts';

test('the public API exposes approved corporate paths and permits citation without a session', async () => {
  const response = await fetch(new URL('/api/v1/public/site', origin));
  assert.equal(response.status, 200);
  const site = await response.json();
  assert.equal(site.name, 'Fractal Synapse');
  assert.ok(site.offerings.some((project: { title: string }) => project.title === 'Platfolio'));
  const current = await fetch(new URL('/api/v1/public/records/individual-ownership', origin));
  assert.equal(current.status, 200);
  const record = await current.json();
  assert.equal(record.editionNumber, 1);
  assert.equal(record.editionPath, '/record/individual-ownership/versions/ver_individual_ownership_1');
  assert.deepEqual(record.links, [{ title: 'Why we exist', path: '/record/purpose' }]);
  const exact = await fetch(new URL('/api/v1/public/records/individual-ownership?versionId=ver_individual_ownership_1', origin));
  assert.equal(exact.status, 200);
  const exactPurpose = '/record/purpose/versions/ver_public_purpose_1';
  assert.deepEqual(await exact.json(), { ...record, links: [{ title: 'Why we exist', path: exactPurpose }] });
  assert.equal((await fetch(new URL(exactPurpose, origin))).status, 200);
  const library = await fetch(new URL('/api/v1/public/records?type=objective', origin));
  assert.equal(library.status, 200);
  assert.equal((await library.json()).items.find(({ slug }: { slug: string }) => slug === 'individual-ownership').editionNumber, 1);
  assert.equal((await fetch(new URL('/api/v1/public/records/individual-ownership?versionId=ver_unknown', origin))).status, 404);
});

test('publication remains browser-operator only and public responses disable caching', async () => {
  for (const path of ['/api/v1/publications', '/api/v1/publication-previews/preview_unknown']) {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
  for (const path of ['/api/v1/public/records', '/api/v1/public/records/individual-ownership', '/api/v1/public/records/unavailable']) {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
});

test('anonymous visitors can stream the complete public pack or select shelves independently', async () => {
  const download = new URL('/api/v1/public/knowledge-export', origin);
  const response = await fetch(download);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename="teamseed-public-knowledge.md"');
  assert.equal(response.headers.get('content-type'), 'text/markdown; charset=utf-8');
  const pack = await response.text();
  assert.match(pack, /Current public editions as of \d{4}-\d{2}-\d{2}T/);
  const exact = new URL('/record/individual-ownership/versions/ver_individual_ownership_1', origin);
  assert.ok(pack.includes(exact.href));
  assert.equal((await fetch(exact)).status, 200);
  assert.doesNotMatch(pack, /teamseed:\/\/|\/work\//);

  download.searchParams.append('shelves', 'strategies');
  download.searchParams.append('shelves', 'goals');
  const selected = await fetch(download);
  assert.equal(selected.status, 200);
  assert.doesNotMatch(await selected.text(), /ver_individual_ownership_1/);
  download.searchParams.append('shelves', 'strategies');
  assert.equal((await fetch(download)).status, 400);
  download.search = 'q=supplier';
  assert.equal((await fetch(download)).status, 400);
});

test('anonymous export preview returns a public-only manifest with no retained pack', async () => {
  const url = new URL('/api/v1/public/knowledge-export/preview', origin);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const manifest: PublicKnowledgeExportManifest = await response.json();
  assert.deepEqual(manifest.shelves, ['bylaws', 'purpose_and_objectives', 'goals', 'strategies', 'other_documents']);
  assert.equal(manifest.documentCount, manifest.editions.length);
  assert.ok(Number.isFinite(Date.parse(manifest.asOf)));
  assert.ok(manifest.editions.every((entry) =>
    entry.kind === 'document' && entry.editionPath.includes('/versions/') && !Object.hasOwn(entry, 'bodyMarkdown')));
  assert.deepEqual(Object.keys(manifest).sort(), ['asOf', 'documentCount', 'editions', 'shelves']);

  url.searchParams.append('shelves', 'purpose_and_objectives');
  const selected = await fetch(url);
  assert.equal(selected.status, 200);
  const results: PublicKnowledgeExportManifest = await selected.json();
  assert.deepEqual(results.shelves, ['purpose_and_objectives']);
  assert.ok(results.editions.every(({ documentType }) => documentType === 'purpose' || documentType === 'objective'));
  assert.ok(results.editions.some(({ versionId }) => versionId === 'ver_individual_ownership_1'));

  url.searchParams.append('shelves', 'purpose_and_objectives');
  assert.equal((await fetch(url)).status, 400);
});
