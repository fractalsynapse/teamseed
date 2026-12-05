import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectRecordAuthority } from '../src/agent-grants.ts';
import type { Principal } from '../src/principal.ts';

test('a grant must match scope, target, and the same sponsor’s visibility', () => {
  const actor: Principal = { id: 'fixture-agent', kind: 'agent', workspaceId: 'fixture-workspace', teamIds: ['team_one', 'team_two'],
    capabilities: ['knowledge:read', 'knowledge:draft'], grants: [
      { id: 'grant_writer', sponsorId: 'writer', scopes: ['knowledge:draft'], teamId: 'team_one', targetIds: ['doc_one'], visibleTeams: ['team_one'] },
      { id: 'grant_reader', sponsorId: 'reader', scopes: ['knowledge:read'], teamId: null, targetIds: ['doc_two'], visibleTeams: ['team_two'] },
    ] };
  assert.equal(selectRecordAuthority(actor, 'knowledge:draft', 'doc_one', 'team_one', 'team')?.id, 'grant_writer');
  assert.equal(selectRecordAuthority(actor, 'knowledge:read', 'doc_two', 'team_two', 'team')?.id, 'grant_reader');
  assert.equal(selectRecordAuthority(actor, 'knowledge:read', 'doc_one', 'team_one', 'team'), undefined);
  assert.equal(selectRecordAuthority(actor, 'knowledge:draft', 'doc_two', 'team_two', 'team'), undefined);
  assert.equal(selectRecordAuthority(actor, 'knowledge:draft', 'doc_one', 'team_two', 'organization'), undefined);
  assert.equal(selectRecordAuthority(actor, 'knowledge:read', 'doc_two', 'team_two', 'team', 'writer'), undefined);
  assert.equal(selectRecordAuthority(actor, 'knowledge:read', 'doc_two', 'team_two', 'team', 'reader')?.id, 'grant_reader');
});
