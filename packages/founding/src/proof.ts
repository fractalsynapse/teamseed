import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { browserCsrf, browserProof } from '../../access/src/browser-intents.ts';
import { validCsrf } from '../../access/src/browser-sessions.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

export const setupCookie = 'teamseed_setup_session';
export const setupSessionSeconds = 8 * 60 * 60;
const idleSeconds = 60 * 60;
const renewWithinSeconds = idleSeconds - 5 * 60;

export function setupDigest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export type FoundingIdentity = { issuer: string; subject: string; display_name: string; email: string; logout_hint: string };
export type FoundingProof = FoundingIdentity & { csrfToken: string };

export async function issueFoundingProof(db: Pick<Pool, 'query'>, workspaceId: string, identity: FoundingIdentity) {
  const secret = browserProof();
  await db.query(`WITH expired AS (DELETE FROM founding_browser_sessions WHERE expires_at <= clock_timestamp())
    INSERT INTO founding_browser_sessions (identifier_digest, workspace_id, issuer, subject, display_name, email, logout_hint,
      expires_at, absolute_expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,statement_timestamp() + make_interval(secs => $8),statement_timestamp() + make_interval(secs => $9))`,
  [setupDigest(secret), workspaceId, identity.issuer, identity.subject, identity.display_name, identity.email, identity.logout_hint,
    idleSeconds, setupSessionSeconds]);
  return secret;
}

function readSetupCookie(request: Request) {
  const cookie = request.headers.get('cookie')?.split(';').map(field => field.trim()).filter(field => field.startsWith(`${setupCookie}=`));
  const secret = cookie?.length === 1 ? cookie[0].slice(setupCookie.length + 1) : '';
  return /^[A-Za-z0-9_-]{43}$/.test(secret) ? secret : undefined;
}

export async function revokeFoundingProof(db: Pick<Pool, 'query'>, workspaceId: string, request: Request) {
  const secret = readSetupCookie(request);
  if (secret) await db.query('DELETE FROM founding_browser_sessions WHERE identifier_digest = $1 AND workspace_id = $2',
    [setupDigest(secret), workspaceId]);
}

export async function readFoundingProof(db: Pick<Pool, 'query'>, workspaceId: string, request: Request): Promise<FoundingProof | null> {
  const secret = readSetupCookie(request);
  if (!secret) return null;
  const key = [setupDigest(secret), workspaceId];
  const { rows: [session] } = await db.query<FoundingIdentity & { renew: boolean }>(`
    SELECT issuer, subject, display_name, email, logout_hint,
      expires_at < LEAST(absolute_expires_at, statement_timestamp() + make_interval(secs => $3)) AS renew
    FROM founding_browser_sessions WHERE identifier_digest = $1 AND workspace_id = $2 AND expires_at > clock_timestamp()`,
  [...key, renewWithinSeconds]);
  if (!session) return null;
  const { renew, ...identity } = session;
  if (renew) {
    const refreshed = await db.query(`UPDATE founding_browser_sessions
      SET expires_at = LEAST(absolute_expires_at, GREATEST(expires_at, statement_timestamp() + make_interval(secs => $3)))
      WHERE identifier_digest = $1 AND workspace_id = $2 AND expires_at > clock_timestamp()`, [...key, idleSeconds]);
    if (!refreshed.rowCount) return null;
  }
  return { ...identity, csrfToken: browserCsrf(secret) };
}

export function requireFoundingWrite(proof: FoundingProof | null, request: Request, origin: string) {
  if (!proof) throw new OperationProblem(401, 'unauthenticated', 'Verify your bundled Teamseed account.');
  if (request.headers.get('origin') !== origin || !validCsrf(proof.csrfToken, request.headers.get('x-csrf-token'))) {
    throw new OperationProblem(403, 'not_authorized', 'The browser proof is invalid.');
  }
  return proof;
}

export async function issueSetupCredential(db: Pick<Pool, 'query'>) {
  const secret = browserProof();
  const { rowCount } = await db.query(`UPDATE installation_founding
    SET credential_digest = $1, credential_expires_at = clock_timestamp() + interval '30 minutes'
    WHERE state = 'unclaimed'`, [setupDigest(secret)]);
  if (rowCount !== 1) throw new Error('Setup is already claimed or the installation is already configured.');
  return secret;
}
