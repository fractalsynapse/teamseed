import assert from 'node:assert/strict';
import type { PublicKnowledgeExportManifest } from '../../../packages/publication/src/public-export.ts';
import { withReferenceTime } from '../reference-time.mts';
import { visualEnvironment } from '../session.mts';

const phase = process.argv[2];
assert.ok(phase === 'before' || phase === 'after', 'Select a supported publication fixture phase.');
const { origin } = visualEnvironment();
const cutoff = '2026-12-15T22:00:00.000Z';
const series = '/record/supplier-onboarding-public-check/versions/';
const earlier = series + 'ver_library_check_supplier_3';
const withdrawn = series + 'ver_library_check_supplier_4';
const download = new URL('/api/v1/public/knowledge-export', origin);
const preview = new URL(download.pathname + '/preview', origin);
for (const url of [preview, download]) url.searchParams.set('shelves', 'strategies');

await withReferenceTime(cutoff, async () => {
  const [manifestResponse, markdownResponse] = await Promise.all([fetch(preview), fetch(download)]);
  assert.equal(manifestResponse.status, 200);
  assert.equal(markdownResponse.status, 200);
  assert.equal(markdownResponse.headers.get('content-disposition'), 'attachment; filename="teamseed-public-knowledge.md"');
  const manifest: PublicKnowledgeExportManifest = await manifestResponse.json();
  assert.deepEqual(manifest.shelves, ['strategies']);
  assert.equal(manifest.asOf, cutoff);
  assert.equal(manifest.documentCount, manifest.editions.length);
  assert.equal(manifest.editions.some(({ editionPath }) => editionPath === earlier), phase === 'before');
  assert.ok(!manifest.editions.some(({ editionPath }) => editionPath === withdrawn));

  const markdown = await markdownResponse.text();
  assert.ok(markdown.includes(`Current public editions as of ${cutoff}.`));
  assert.ok(markdown.includes('Guide teams through self-hosted deployment'));
  assert.ok(!markdown.includes('Fractal Synapse bylaws'));
  assert.equal(markdown.includes(earlier), phase === 'before');
  assert.ok(!markdown.includes(withdrawn));
  if (phase === 'after') {
    assert.equal((await fetch(new URL(earlier, origin))).status, 200);
    assert.equal((await fetch(new URL(withdrawn, origin))).status, 404);
  }
});
