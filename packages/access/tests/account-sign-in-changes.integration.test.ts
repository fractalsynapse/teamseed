import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createTestPool, sessionStorage } from '../../runtime/tests/selected-test-database.ts';
import { createBrowserSessions, sessionCookie } from '../src/browser-sessions.ts';
import type { Principal } from '../src/principal.ts';
import { accountSignInChanges } from '@fractalsynapse/treeseed/identity/sign-in-changes';
import { resolveBrowserAccount, startAccountReauthentication, type ProtectedEditor } from '@fractalsynapse/treeseed/identity/account-workflow';
import type { SignInDetails } from '@fractalsynapse/treeseed/identity/account-provider';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

const skip = process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1';
const issuer = 'https://teamseed.example.invalid/realms/teamseed';

test('direct writes and single-address proof preserve account ownership and retry safety', { skip }, async () => {
  const pool = await createTestPool();
  const identity = `credential_fixture_${randomUUID()}`;
  const participant = `credential_fixture_member_${randomUUID()}`;
  const sessions = createBrowserSessions(pool, sessionStorage);
  let time = new Date();
  const advance = (seconds: number) => { time = new Date(time.getTime() + seconds * 1000); };
  const messages: { address: string; code?: string }[] = [];
  let details: SignInDetails = { username: 'original', email: 'original@example.invalid', emailVerified: true, reauthenticationRequired: false };
  let result: 'saved' | 'unconfirmed' = 'saved';
  let writes = 0;
  let deliver = true;
  const account = (db: Pick<typeof pool, 'query'>, actor: Principal, lock?: boolean) =>
    resolveBrowserAccount(sessionStorage, db, actor, { issuer, provider: 'teamseed' }, unavailableRecord, lock);
  const begin = (actor: Principal, editor: ProtectedEditor, key: string) =>
    startAccountReauthentication(sessionStorage, pool, editor, key, db => account(db, actor, true),
      () => new OperationProblem(409, 'idempotency_conflict', 'Start a new sign-in verification.'));
  const consume = (id: string, session: string) => sessionStorage.intents.consumeReauthentication(pool, id, identity, session);
  const changes = accountSignInChanges<Principal>({ pool, now: () => time, product: 'Teamseed', unavailableRecord,
    problem: (...args) => new OperationProblem(...args), resolveAccount: account,
    onVerifiedEmail: (db, actor, current, email) => sessionStorage.identities.saveVerifiedAddress(db, current.id, actor.workspaceId, email),
    onUnconfirmedEmail: (db, _actor, current) => sessionStorage.identities.clearVerifiedAddress(db, current.id),
    async send(address, code) { messages.push({ address, code }); return Boolean(code) && deliver; },
    provider: async () => ({
      async read(subject) { assert.equal(subject, identity); return { details, snapshot: JSON.stringify(details) }; },
      async write(subject, kind, value) {
        assert.equal(subject, identity);
        writes++;
        if (result === 'saved' && value && kind === 'email') details = { ...details, email: value };
        if (result === 'saved' && value && kind === 'username') details = { ...details, username: value };
        return result;
      },
    }),
  });
  try {
    const { rows: [workspace] } = await pool.query<{ id: string }>('SELECT id FROM workspaces LIMIT 1');
    await pool.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
      VALUES ($1,$2,'teamseed',$3,$1)`, [identity, participant, issuer]);
    const browser = await sessions.issue(participant, new Date(Date.now() + 3_600_000),
      { id: identity, logoutHint: 'fixture', authenticatedAt: time });
    const original = await sessions.resolve(`${sessionCookie}=${browser.identifier}`);
    const actor: Principal = { id: participant, workspaceId: workspace.id, kind: 'human', teamIds: [], capabilities: ['account:read', 'account:write'],
      sessionIdentityId: identity, sessionDigest: original!.sessionDigest };

    const username = { kind: 'username', username: 'updated' } as const;
    const usernameKey = randomUUID();
    const usernameReceipt = await changes.save(actor, username, usernameKey);
    assert.deepEqual(await changes.save(actor, username, usernameKey), usernameReceipt);
    await assert.rejects(changes.save(actor, { ...username, username: 'different' }, usernameKey), { status: 409 });
    assert.equal(messages.length, 0);
    assert.equal((await changes.read(actor)).username, 'updated');

    const intentKey = randomUUID();
    const intent = await begin(actor, 'password', intentKey);
    assert.deepEqual(await begin(actor, 'password', intentKey), intent);
    const intentId = intent.id;
    assert.equal(await consume(intentId, 'another-session'), undefined);
    assert.equal(await consume(intentId, actor.sessionDigest!), 'password');
    assert.equal(await consume(intentId, actor.sessionDigest!), undefined);
    const unused = await begin(actor, 'email', randomUUID());
    const unusedId = unused.id;
    await pool.query(`UPDATE account_reauthentication_intents SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1`, [unusedId]);
    assert.equal(await consume(unusedId, actor.sessionDigest!), undefined);

    advance(870);
    const newAddress = { kind: 'email', email: 'new@example.invalid' } as const;
    const startKey = randomUUID();
    const email = await changes.begin(actor, newAddress, startKey);
    assert.deepEqual(await changes.begin(actor, newAddress, startKey), email);
    await assert.rejects(changes.begin(actor, newAddress, randomUUID()), { status: 429 });
    assert.deepEqual(messages.map(({ address }) => address), [newAddress.email]);
    const code = messages[0].code!;
    const wrong = code === '00000000' ? '11111111' : '00000000';
    const proof = { kind: 'email', code } as const;
    await assert.rejects(changes.confirm(actor, email.id, { ...proof, code: wrong }, randomUUID()), { status: 422 });
    const { rows: [stored] } = await pool.query('SELECT code_digest, new_email_code_digest, attempts FROM account_sign_in_changes WHERE id = $1', [email.id]);
    assert.notEqual(stored.code_digest, code);
    assert.equal(stored.new_email_code_digest, null);
    assert.equal(stored.attempts, 1);

    advance(31);
    const password = { kind: 'password', newPassword: 'integration-secret-not-persisted' } as const;
    const passwordKey = randomUUID();
    const stale = { details: { accountSignInChangeReason: 'reauthentication_required' } };
    await assert.rejects(changes.begin(actor, newAddress, randomUUID()), stale);
    await assert.rejects(changes.save(actor, password, passwordKey), stale);
    const confirmKey = randomUUID();
    const receipt = await changes.confirm(actor, email.id, proof, confirmKey);
    assert.deepEqual(await changes.confirm(actor, email.id, proof, confirmKey), receipt);
    assert.equal((await changes.read(actor)).email, newAddress.email);
    assert.deepEqual(messages[1], { address: 'original@example.invalid', code: undefined });
    const { rows } = await pool.query('SELECT code_digest, new_email_code_digest, proposed_value FROM account_sign_in_changes WHERE id = $1', [email.id]);
    assert.deepEqual(rows, [{ code_digest: null, new_email_code_digest: null, proposed_value: null }]);
    await pool.query('UPDATE account_sign_in_changes SET single_email_proof = false WHERE id = $1', [email.id]);
    await assert.rejects(changes.confirm(actor, email.id, proof, confirmKey), { details: { accountSignInChangeReason: 'code_expired' } });

    await pool.query('UPDATE browser_sessions SET authenticated_at = $2 WHERE identifier_digest = $1', [actor.sessionDigest, time]);
    result = 'unconfirmed';
    await assert.rejects(changes.save(actor, password, passwordKey), { status: 503 });
    await assert.rejects(changes.save(actor, password, passwordKey), { status: 503 });
    assert.equal(writes, 3);
    const writesStored = await pool.query(`SELECT to_json(account_sign_in_changes)::text AS row FROM account_sign_in_changes WHERE identity_id = $1`, [identity]);
    assert.ok(writesStored.rows.every(({ row }) => !row.includes(password.newPassword)));

    advance(61);
    const expiring = await changes.begin(actor, { kind: 'email', email: 'expires@example.invalid' }, randomUUID());
    const lastCode = messages.at(-1)!.code!;
    advance(601);
    await assert.rejects(changes.confirm(actor, expiring.id, { ...proof, code: lastCode }, randomUUID()), { details: { accountSignInChangeReason: 'code_expired' } });
    deliver = false;
    const failure = randomUUID();
    const undelivered = { kind: 'email', email: 'undelivered@example.invalid' } as const;
    await assert.rejects(changes.begin(actor, undelivered, failure), { details: { accountSignInChangeReason: 'delivery_unavailable' } });
    await assert.rejects(changes.begin(actor, undelivered, failure), { status: 503 });
    await assert.rejects(changes.begin(actor, undelivered, randomUUID()), { status: 429 });
  } finally {
    await pool.query('DELETE FROM account_reauthentication_intents WHERE identity_id = $1', [identity]);
    await pool.query('DELETE FROM account_sign_in_changes WHERE identity_id = $1', [identity]);
    await pool.query('DELETE FROM bundled_verified_addresses WHERE identity_id = $1', [identity]);
    await pool.query('DELETE FROM browser_sessions WHERE identity_id = $1', [identity]);
    await pool.query('DELETE FROM participant_identities WHERE id = $1', [identity]);
    await pool.end();
  }
});
