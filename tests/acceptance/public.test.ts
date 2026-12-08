import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { PublicKnowledgeExportManifest } from '../../packages/publication/src/public-export.ts';
import type { PublicBook } from '../../packages/publication/src/public-records.ts';
import legacyEditions from '../../fixtures/fractal-synapse-public-editions.json' with { type: 'json' };
import { origin } from './live-clients.ts';

test('the public API exposes approved corporate paths and permits citation without a session', async () => {
  const response = await fetch(new URL('/api/v1/public/site', origin));
  assert.equal(response.status, 200);
  const site = await response.json();
  assert.equal(site.name, 'Fractal Synapse');
  assert.ok(site.offerings.some((project: { title: string }) => project.title === 'Platfolio'));
});

test('the four published corporate books preserve edition bodies, relationships, and citation paths', async () => {
  const { purpose, objectives, editionNumber, publishedAt } = legacyEditions;
  const currentPath = ({ slug }: typeof purpose) => `/record/${slug}`;
  const editionPath = (book: typeof purpose) => `${currentPath(book)}/versions/${book.versionId}`;

  async function readRecord(book: typeof purpose, exact = false): Promise<PublicBook> {
    const endpoint = new URL(`/api/v1/public/records/${book.slug}`, origin);
    if (exact) endpoint.searchParams.set('versionId', book.versionId);
    const response = await fetch(endpoint);
    assert.equal(response.status, 200, endpoint.pathname + endpoint.search);
    return await response.json();
  }

  for (const book of [purpose, ...objectives]) {
    const [current, exact] = await Promise.all([readRecord(book), readRecord(book, true)]);
    for (const record of [current, exact]) {
      assert.equal(record.versionId, book.versionId);
      assert.equal(record.title, book.title);
      assert.equal(record.editionNumber, editionNumber);
      assert.equal(record.publishedAt, publishedAt);
      assert.equal(record.publicPath, currentPath(book));
      assert.equal(record.editionPath, editionPath(book));
      assert.equal(createHash('sha256').update(record.bodyMarkdown).digest('hex'), book.markdownSha256);
    }
    if (book.slug === purpose.slug) {
      assert.deepEqual(current.ogsm?.children.map(({ path }) => path).sort(), objectives.map(currentPath).sort());
      assert.deepEqual(exact.ogsm?.children.map(({ path }) => path).sort(), objectives.map(editionPath).sort());
    } else {
      assert.deepEqual(current.links, [{ title: purpose.title, path: currentPath(purpose) }]);
      assert.deepEqual(exact.links, [{ title: purpose.title, path: editionPath(purpose) }]);
    }
    assert.equal((await fetch(new URL(editionPath(book), origin))).status, 200);
  }

  const library = await fetch(new URL('/api/v1/public/records?type=objective', origin));
  assert.equal(library.status, 200);
  const { items } = await library.json() as { items: { slug: string; editionNumber: number }[] };
  for (const book of objectives) {
    assert.equal(items.find(({ slug }) => slug === book.slug)?.editionNumber, editionNumber);
  }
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
  for (const { slug, versionId } of [legacyEditions.purpose, ...legacyEditions.objectives]) {
    const citation = new URL(`/record/${slug}/versions/${versionId}`, origin);
    assert.ok(pack.includes(citation.href), citation.href);
  }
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
