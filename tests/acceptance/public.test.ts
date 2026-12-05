import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  assert.equal(record.editionPath, '/record/individual-ownership/versions/ver_individual_ownership_1');
  const exact = await fetch(new URL('/api/v1/public/records/individual-ownership?versionId=ver_individual_ownership_1', origin));
  assert.deepEqual(await exact.json(), record);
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
