import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeOrganizationName, projectOrganization } from '../src/installation.ts';
import { readLocalConfig } from '../src/local-config.ts';

test('organization names are normalized and bounded independently of deployment origins', () => {
  assert.equal(normalizeOrganizationName('  Riverbend Cafe\u0301 Cooperative  '), 'Riverbend Café Cooperative');
  assert.equal(normalizeOrganizationName('   '), null);
  assert.equal(normalizeOrganizationName('Riverbend\nCooperative'), null);
  assert.equal(normalizeOrganizationName('🌱'.repeat(240))?.length, 480);
  assert.equal(normalizeOrganizationName('🌱'.repeat(241)), null);
});

test('the public origin follows saved reader mode and deployment configuration', () => {
  for (const invalid of ['file:///tmp/reader', 'https://example.invalid/library', 'https://user@example.invalid', 'http://127.0.0.1:4321']) {
    assert.throws(() => readLocalConfig({ TEAMSEED_PUBLIC_READER_ORIGIN: invalid }), /external reader/);
  }
  const config = readLocalConfig({ TEAMSEED_PUBLIC_READER_ORIGIN: 'https://example.invalid' });
  const workspace = { id: 'ws_example', name: 'Riverbend Cooperative', revision: 2 };
  assert.deepEqual(projectOrganization({ ...workspace, public_reader_mode: 'built_in' }, config).profile, {
    name: workspace.name, publicReaderMode: 'built_in', appOrigin: config.origin.origin, publicRecordOrigin: config.origin.origin,
  });
  assert.equal(projectOrganization({ ...workspace, public_reader_mode: 'external' }, config).profile.publicRecordOrigin, 'https://example.invalid');
  assert.throws(() => projectOrganization({ ...workspace, public_reader_mode: 'external' }, readLocalConfig({})), /saved public reader/);
});
