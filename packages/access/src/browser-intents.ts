import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { validCsrf } from './browser-sessions.ts';

export const browserCookie = 'teamseed_browser';
const digest = (cookie: string) => createHash('sha256').update(`teamseed-intent\0${cookie}`).digest('base64url');
export const browserProof = () => randomBytes(32).toString('base64url');
export const browserCsrf = (cookie: string) => digest(cookie);

export function readBrowserCookie(cookieHeader: string | null) {
  const cookies = cookieHeader?.split(';').map((item) => item.trim()).filter((item) => item.startsWith(`${browserCookie}=`));
  if (cookies?.length !== 1) return undefined;
  const value = cookies[0].slice(browserCookie.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
}

export function requireBrowserProof(cookie: string | undefined, csrf: string | null) {
  if (!cookie || !validCsrf(browserCsrf(cookie), csrf)) throw new OperationProblem(403, 'not_authorized', 'The browser proof is invalid.');
  return digest(cookie);
}

export async function issueBrowserIntent(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, input: {
  cookie: string | undefined; csrf: string | null; destination: string; workspaceId: string; idempotencyKey: string;
}) {
  const browser = requireBrowserProof(input.cookie, input.csrf);
  return commitIntent(publishing, pool, {
    workspaceId: input.workspaceId, actorId: browser, operationId: 'createContinuation', targetId: input.destination,
    idempotencyKey: input.idempotencyKey, normalizedInput: { destination: input.destination },
  }, {
    async authorize() {},
    async execute(transaction) {
      const id = `intent_${randomUUID()}`;
      const time = new Date(Date.now() + 10 * 60 * 1000);
      await transaction.query('DELETE FROM browser_return_intents WHERE expires_at <= now()');
      await transaction.query('INSERT INTO browser_return_intents (id, browser_digest, destination, expires_at) VALUES ($1,$2,$3,$4)', [id, browser, input.destination, time]);
      return { id, expiresAt: time.toISOString() };
    },
  });
}

export async function consumeBrowserIntent(pool: Pool, id: string, cookie: string | undefined) {
  if (!cookie) return undefined;
  const { rows: [row] } = await pool.query<{ destination: string }>(`
    DELETE FROM browser_return_intents WHERE id = $1 AND browser_digest = $2 AND expires_at > now() RETURNING destination
  `, [id, digest(cookie)]);
  return row?.destination;
}
