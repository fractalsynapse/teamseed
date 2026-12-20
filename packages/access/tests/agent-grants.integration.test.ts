import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { createAgentGrant, resolveSponsoredAgent, revokeAgentGrant } from '../src/agent-grants.ts';
import type { Principal } from '../src/principal.ts';

test('a verified client loses its persisted grant at expiry, revocation, and loss of sponsor authority',
  { skip: process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1' }, async () => {
    const pool = await createTestPool();
    const workspace = `isolated_${randomUUID()}`;
    const sponsor: Principal = { id: 'employee-author', workspaceId: workspace, kind: 'human', teamIds: [], capabilities: ['agents:manage', 'knowledge:read'] };
    const now = new Date();
    try {
      const grant = await createAgentGrant(publishing, pool, sponsor, { agentId: 'sponsored-drafter', scopes: ['knowledge:read'],
        expiresAt: new Date(now.getTime() + 60_000).toISOString() }, randomUUID(), now);
      const resolve = (at: Date, actor: Principal) => resolveSponsoredAgent(publishing, pool, workspace, 'teamseed-sponsored-mcp', at, async () => actor);
      assert.equal((await resolve(now, sponsor))?.grants[0]?.sponsorId, sponsor.id);
      assert.equal(await resolve(now, { ...sponsor, capabilities: ['agents:manage'] }), null);
      assert.equal(await resolve(new Date(now.getTime() + 60_000), sponsor), null);
      await revokeAgentGrant(publishing, pool, sponsor, grant.id, { expectedRevision: grant.revision, reason: 'End this local grant.' }, randomUUID(), now);
      assert.equal(await resolve(now, sponsor), null);
    } finally {
      await pool.query('DELETE FROM agent_grants WHERE workspace_id = $1', [workspace]);
      await pool.end();
    }
  });
