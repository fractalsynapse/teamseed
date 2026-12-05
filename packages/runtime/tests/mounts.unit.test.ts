import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Context } from 'cordis';
import { createMounts, requireServices } from '../src/mounts.ts';
import { readLocalConfig } from '../src/local-config.ts';

test('the most specific mount wins and similarly named paths do not match', () => {
  const mounts = createMounts();
  const general = () => new Response('general');
  const specific = () => new Response('specific');
  mounts.register('/api/v1', general);
  mounts.register('/api/v1/sub', specific);
  assert.equal(mounts.match('/api/v1/records'), general);
  assert.equal(mounts.match('/api/v1/sub/record'), specific);
  assert.equal(mounts.match('/api/v12'), undefined);
  assert.throws(() => mounts.register('/api/v1', specific), /already registered/);
});

test('Cordis disposes the mount owned by the plugin', async () => {
  const root = new Context();
  const mounts = createMounts();
  const plugin = root.use((ctx) => {
    ctx.effect(() => mounts.register('/sample', () => new Response('sample')));
  });
  await plugin;
  assert.ok(mounts.match('/sample'));
  await root.fiber.dispose();
  assert.equal(mounts.match('/sample'), undefined);
});

test('the local gateway configuration rejects a non-loopback origin', () => {
  assert.throws(() => readLocalConfig({ TEAMSEED_ORIGIN: 'https://example.invalid' }), /loopback/);
  assert.throws(() => readLocalConfig({ TEAMSEED_OIDC_ISSUER: 'https://example.invalid/realms/teamseed/' }), /canonical/);
});

test('a missing required injection fails before the gateway can be mounted', () => {
  assert.throws(() => requireServices(new Context(), ['teamseedIdentity']), /teamseedIdentity is missing/);
});
