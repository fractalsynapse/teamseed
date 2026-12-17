import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import type { Principal } from '../principal.ts';
import { saveBundledVerifiedAddress } from '../membership/invited-identity.ts';
import { hasRecentAuthentication, ownAccountIdentity, type AccountIdentity } from './identity.ts';
import { digest, type accountSignInProvider, type Confirmation, type CredentialKind, type DirectChange, type SignInChange } from './provider.ts';

const lifetime = 600;
const resendWait = 60;
const maximumAttempts = 5;
const maximumChanges = 5;

type Change = {
  id: string; kind: CredentialKind; request_digest: string; proposed_value: string | null; provider_snapshot: string;
  code_digest: string | null; single_email_proof: boolean; attempts: number;
  state: 'sending' | 'pending' | 'delivery_failed' | 'replaced' | 'writing' | 'unconfirmed' | 'saved';
  confirm_key: string | null; created_at: Date; expires_at: Date; saved_at: Date | null;
};
type Dependencies = {
  pool: Pool; storage: BrowserSessionStorage; issuer: string; provider: ReturnType<typeof accountSignInProvider>;
  send: (address: string, code?: string) => Promise<boolean>; secret?: string; now?: () => Date;
};

const expired = () => new OperationProblem(409, 'transition_conflict', 'That code expired. Send a new one to try again.', { accountSignInChangeReason: 'code_expired' });
const wrongCode = () => new OperationProblem(422, 'invalid_input', 'Check the verification code and try again.', { accountSignInChangeReason: 'code_incorrect' });
const profileChanged = () => new OperationProblem(409, 'transition_conflict', 'Your sign-in details changed. Reopen them and request a new code.', { accountSignInChangeReason: 'provider_profile_changed' });
const unavailable = () => new OperationProblem(503, 'unavailable', 'Your sign-in details are temporarily unavailable. Try again.');
const unconfirmed = () => new OperationProblem(503, 'unavailable', 'Teamseed couldn’t confirm whether the change was saved.', { accountSignInChangeReason: 'outcome_unconfirmed' });
const deliveryFailed = () => new OperationProblem(503, 'unavailable', 'Teamseed couldn’t deliver the verification code. Try again.', { accountSignInChangeReason: 'delivery_unavailable' });
const verifySignIn = () => new OperationProblem(403, 'not_authorized', 'Verify your sign-in to continue.', { accountSignInChangeReason: 'reauthentication_required' });
const keyConflict = () => new OperationProblem(409, 'idempotency_conflict', 'This request key belongs to a different change.');
const limit = (seconds: number) => new OperationProblem(429, 'rate_limited', 'Wait before requesting another verification code.', undefined, { 'Retry-After': String(seconds) });

const addSeconds = (time: Date, seconds: number) => new Date(time.getTime() + seconds * 1000);
const challenge = (row: Pick<Change, 'id' | 'expires_at' | 'created_at'>) => ({
  id: row.id, kind: 'email' as const, expiresAt: row.expires_at.toISOString(), resendAfter: addSeconds(row.created_at, resendWait).toISOString(),
});
const receipt = (row: Pick<Change, 'kind'>, saved: Date) => ({ kind: row.kind, savedAt: saved.toISOString() });
const equal = (left: string, right: string) => left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));

export function accountSignInChanges({ pool, storage, issuer, provider, send, secret, now = () => new Date() }: Dependencies) {
  const key = secret || randomBytes(32);
  const keyId = createHmac('sha256', key).update('key-id').digest('hex').slice(0, 16);
  const codeDigest = (id: string, code: string) => `${keyId}:${createHmac('sha256', key).update(JSON.stringify([id, 'new', code])).digest('hex')}`;

  async function locked<T>(actor: Principal, work: (db: PoolClient, identity: AccountIdentity) => Promise<T>) {
    const result = await inTransaction(pool, async db => {
      if (!actor.sessionIdentityId) throw unavailableRecord();
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`account-sign-in:${actor.sessionIdentityId}`]);
      return work(db, await ownAccountIdentity(storage, db, actor, issuer, true));
    });
    // Failures can still record an attempt or an unconfirmed provider write.
    if (result instanceof OperationProblem) throw result;
    return result as Exclude<T, OperationProblem>;
  }

  async function read(actor: Principal) {
    const identity = await ownAccountIdentity(storage, pool, actor, issuer);
    const { details } = await (await provider()).read(identity.subject);
    return { ...details, reauthenticationRequired: !hasRecentAuthentication(identity.authenticatedAt, now()) };
  }

  async function begin(actor: Principal, requested: SignInChange, requestKey: string) {
    const address = requested.email.toLowerCase();
    const inputDigest = digest(['email', address]);
    const code = String(randomInt(100_000_000)).padStart(8, '0');
    const opened = await locked(actor, async (db, identity) => {
      const time = now();
      const earlier = await byRequest(db, identity, requestKey);
      if (earlier) {
        if (!earlier.single_email_proof) return expired();
        if (earlier.request_digest !== inputDigest) return keyConflict();
        if (earlier.state === 'sending' || earlier.state === 'delivery_failed') return deliveryFailed();
        return { result: challenge(earlier), deliver: false };
      }
      if (!hasRecentAuthentication(identity.authenticatedAt, time)) return verifySignIn();
      const { rows: [limits] } = await db.query<{ count: number; first: Date | null; last: Date | null }>(
        `SELECT count(*)::integer AS count, min(created_at) AS first,
          max(created_at) FILTER (WHERE state NOT IN ('saved', 'replaced')) AS last FROM account_sign_in_changes
         WHERE identity_id = $1 AND kind = 'email' AND created_at > $2`, [identity.id, addSeconds(time, -3600)]);
      const available = Math.max(limits.count >= maximumChanges && limits.first ? addSeconds(limits.first, 3600).getTime() : 0,
        limits.last ? addSeconds(limits.last, resendWait).getTime() : 0);
      if (available > time.getTime()) return limit(Math.ceil((available - time.getTime()) / 1000));
      if (await writing(db, identity, time)) return unconfirmed();
      const { details, snapshot } = await (await provider()).read(identity.subject);
      if (address === details.email?.toLowerCase()) return new OperationProblem(422, 'invalid_input', 'Enter a different email address.');

      const row = newChange(time);
      await db.query(`UPDATE account_sign_in_changes SET state = 'replaced', code_digest = NULL, proposed_value = NULL
        WHERE identity_id = $1 AND kind = 'email' AND ((session_digest = $2 AND state IN ('sending', 'pending')) OR
        (expires_at <= $3 AND state IN ('sending', 'pending', 'writing')))`, [identity.id, identity.session, time]);
      await db.query(`INSERT INTO account_sign_in_changes (id, identity_id, session_digest, start_key, request_digest, kind, proposed_value,
        provider_snapshot, code_digest, state, created_at, expires_at, single_email_proof)
        VALUES ($1,$2,$3,$4,$5,'email',$6,$7,$8,'sending',$9,$10,true)`, [row.id, identity.id, identity.session, requestKey, inputDigest,
        address, snapshot, codeDigest(row.id, code), row.created_at, row.expires_at]);
      return { result: challenge(row), deliver: true };
    });
    if (!opened.deliver) return opened.result;
    const delivered = await send(address, code).catch(() => false);
    const result = await pool.query(`UPDATE account_sign_in_changes SET state = $2,
      code_digest = CASE WHEN $2 = 'pending' THEN code_digest END,
      proposed_value = CASE WHEN $2 = 'pending' THEN proposed_value END
      WHERE id = $1 AND state = 'sending'`, [opened.result.id, delivered ? 'pending' : 'delivery_failed']);
    if (!delivered) throw deliveryFailed();
    if (!result.rowCount) throw expired();
    return opened.result;
  }

  async function save(actor: Principal, requested: DirectChange, requestKey: string) {
    const username = requested.kind === 'username' ? requested.username.trim().toLowerCase() : null;
    const startKey = `direct:${requestKey}`;
    // Only the username is fingerprinted. The password is used just for the provider request.
    const inputDigest = digest([requested.kind, username]);
    const ready = await locked(actor, async (db, identity) => {
      const time = now();
      const earlier = await byRequest(db, identity, startKey);
      if (earlier && earlier.request_digest !== inputDigest) return keyConflict();
      if (earlier?.state === 'saved' && earlier.saved_at) return { saved: receipt(earlier, earlier.saved_at) };
      if (earlier?.state === 'writing' || earlier?.state === 'unconfirmed') return unconfirmed();
      if (requested.kind === 'password' && !hasRecentAuthentication(identity.authenticatedAt, time)) return verifySignIn();
      if (username !== null && username.length < 3) return new OperationProblem(422, 'invalid_input', 'Enter a username of at least three characters.');
      if (await writing(db, identity, time)) return unconfirmed();
      const row = earlier ?? newChange(time);
      await db.query(`INSERT INTO account_sign_in_changes (id, identity_id, session_digest, start_key, request_digest, kind, proposed_value,
        provider_snapshot, state, created_at, expires_at, confirm_key)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'','writing',$8,$9,$10)
        ON CONFLICT (id) DO UPDATE SET state = 'writing', expires_at = EXCLUDED.expires_at, confirm_key = EXCLUDED.confirm_key`,
      [row.id, identity.id, identity.session, startKey, inputDigest, requested.kind, username, time, addSeconds(time, lifetime), requestKey]);
      return { id: row.id };
    });
    if ('saved' in ready) return ready.saved;
    return apply(actor, ready.id, requestKey, requested.kind === 'password' ? requested.newPassword : undefined);
  }

  async function confirm(actor: Principal, changeId: string, proof: Confirmation, requestKey: string) {
    const ready = await locked(actor, async (db, identity) => {
      const row = await findChange(db, identity, changeId);
      if (row.kind !== 'email' || !row.single_email_proof) return expired();
      if (row.state === 'saved' && row.saved_at) return row.confirm_key === requestKey ? receipt(row, row.saved_at) : expired();
      if (row.state === 'writing' || row.state === 'unconfirmed') return unconfirmed();
      const time = now();
      if (row.state !== 'pending' || row.expires_at <= time || row.attempts >= maximumAttempts || !row.code_digest?.startsWith(`${keyId}:`)) return expired();
      if (!equal(row.code_digest, codeDigest(row.id, proof.code))) {
        await db.query('UPDATE account_sign_in_changes SET attempts = attempts + 1 WHERE id = $1', [row.id]);
        return row.attempts + 1 >= maximumAttempts ? expired() : wrongCode();
      }
      if (await writing(db, identity, time)) return unconfirmed();
      await db.query(`UPDATE account_sign_in_changes SET state = 'writing', confirm_key = $2 WHERE id = $1`, [row.id, requestKey]);
      return null;
    });
    return ready ?? apply(actor, changeId, requestKey);
  }

  async function apply(actor: Principal, changeId: string, requestKey: string, password?: string) {
    const result = await locked(actor, async (db, identity) => {
      const row = await findChange(db, identity, changeId);
      if (row.state !== 'writing' || row.confirm_key !== requestKey) return unconfirmed();
      const connection = await provider().catch(() => undefined);
      const latest = await connection?.read(identity.subject).catch(() => undefined);
      if (!connection || !latest) {
        await allowRetry(db, row.id);
        return unavailable();
      }
      if (row.expires_at <= now() || (row.kind === 'email' && latest.snapshot !== row.provider_snapshot)) {
        await db.query(`UPDATE account_sign_in_changes SET state = 'replaced', proposed_value = NULL, code_digest = NULL WHERE id = $1`, [row.id]);
        return row.kind === 'email' && latest.snapshot !== row.provider_snapshot ? profileChanged() : expired();
      }
      if (row.kind === 'password' && !hasRecentAuthentication(identity.authenticatedAt, now())) {
        await allowRetry(db, row.id);
        return verifySignIn();
      }
      const outcome = await connection.write(identity.subject, row.kind, row.proposed_value, password);
      if (outcome === 'saved' || outcome === 'unconfirmed') {
        const updated = row.kind !== 'password' ? (await connection.read(identity.subject).catch(() => undefined))?.details : undefined;
        if ((row.kind === 'password' && outcome === 'saved') || (row.kind === 'username' && updated?.username === row.proposed_value) ||
          (row.kind === 'email' && updated?.email === row.proposed_value && updated.emailVerified)) {
          const saved = now();
          if (row.kind === 'email' && row.proposed_value) await saveBundledVerifiedAddress(db, identity.id, actor.workspaceId, row.proposed_value);
          await db.query(`UPDATE account_sign_in_changes SET state = 'saved', saved_at = $2, proposed_value = NULL,
            code_digest = NULL WHERE id = $1`, [row.id, saved]);
          return { receipt: receipt(row, saved), notify: row.kind === 'email' ? latest.details.email : undefined };
        }
        if (row.kind === 'email') await db.query('DELETE FROM bundled_verified_addresses WHERE identity_id = $1', [identity.id]);
        await db.query(`UPDATE account_sign_in_changes SET state = 'unconfirmed', proposed_value = NULL, code_digest = NULL WHERE id = $1`, [row.id]);
        return unconfirmed();
      }
      await allowRetry(db, row.id);
      const field = row.kind === 'email' ? 'email address' : row.kind;
      if (outcome === 'conflict') return new OperationProblem(409, 'transition_conflict', `That ${field} is unavailable. Choose another value.`);
      return outcome === 'unavailable' ? unavailable() : new OperationProblem(422, 'invalid_input', row.kind === 'password'
        ? 'The new password did not meet the sign-in provider’s requirements. Choose another password.'
        : `That ${field} could not be saved. Choose another value.`);
    });
    if (result.notify) await send(result.notify).catch(() => false);
    return result.receipt;
  }

  return { read, save, begin, confirm };
}

function newChange(time: Date) {
  return { id: `credential_${randomUUID()}`, created_at: time, expires_at: addSeconds(time, lifetime) };
}

async function writing(db: PoolClient, identity: AccountIdentity, time: Date) {
  const { rowCount } = await db.query(`SELECT id FROM account_sign_in_changes
    WHERE identity_id = $1 AND state = 'writing' AND expires_at > $2 LIMIT 1`, [identity.id, time]);
  return rowCount;
}

async function byRequest(db: PoolClient, identity: AccountIdentity, key: string) {
  const { rows: [row] } = await db.query<Change>(`SELECT * FROM account_sign_in_changes
    WHERE identity_id = $1 AND session_digest = $2 AND start_key = $3`, [identity.id, identity.session, key]);
  return row;
}

async function findChange(db: PoolClient, identity: AccountIdentity, changeId: string) {
  const { rows: [row] } = await db.query<Change>(`SELECT * FROM account_sign_in_changes
    WHERE id = $1 AND identity_id = $2 AND session_digest = $3 FOR UPDATE`, [changeId, identity.id, identity.session]);
  if (!row) throw unavailableRecord();
  return row;
}

async function allowRetry(db: PoolClient, id: string) {
  await db.query(`UPDATE account_sign_in_changes SET state = 'pending', confirm_key = NULL WHERE id = $1`, [id]);
}
