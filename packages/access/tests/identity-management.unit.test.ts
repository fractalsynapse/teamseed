import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifiedSubject } from '../src/local-accounts.ts';

test('identity proof must match the selected sign-in provider and have a verified email', () => {
  const claims = { sub: 'fixture-subject', email_verified: true };
  assert.equal(verifiedSubject('teamseed', claims), claims.sub);
  assert.equal(verifiedSubject('platfolio', claims), null);
  assert.equal(verifiedSubject('platfolio', { ...claims, teamseed_provider: 'platfolio' }), claims.sub);
  assert.equal(verifiedSubject('teamseed', { ...claims, teamseed_provider: 'platfolio' }), null);
  assert.equal(verifiedSubject('teamseed', { ...claims, email_verified: false }), null);
});
