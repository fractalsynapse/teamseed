import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { requireBrowserProof } from '../../access/src/browser-intents.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import type { InquiryInput, InquiryReceipt } from './fields.ts';

export async function submitInquiry(pool: Pool, input: InquiryInput, request: {
  workspaceId: string; cookie?: string; csrf: string | null; idempotencyKey: string; expectedOrigin: string; receivedOrigin?: string;
}): Promise<InquiryReceipt> {
  if (request.receivedOrigin !== request.expectedOrigin) throw new OperationProblem(403, 'not_authorized', 'Open the inquiry form on this site to send a message.');
  const browser = requireBrowserProof(request.cookie, request.csrf);
  const name = input.name.trim();
  const email = input.email.trim();
  const message = input.message?.trim() || null;
  return commitIntent(pool, {
    workspaceId: request.workspaceId, actorId: browser, operationId: 'submitPublicInquiry', targetId: 'public-inquiry',
    idempotencyKey: request.idempotencyKey, normalizedInput: { topic: input.topic, name, email, message },
  }, {
    async authorize() {},
    async execute(transaction) {
      await transaction.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(['public-inquiry', request.workspaceId, browser])]);
      const { rows } = await transaction.query<{ retry_after: number }>(`SELECT ceil(extract(epoch from received_at + interval '15 minutes' - now()))::integer AS retry_after
        FROM public_inquiries WHERE workspace_id = $1 AND browser_digest = $2 AND received_at > now() - interval '15 minutes'
        ORDER BY received_at LIMIT 5`, [request.workspaceId, browser]);
      if (rows.length === 5) throw new OperationProblem(429, 'rate_limited', 'Too many messages were sent. Wait a few minutes and try again.',
        undefined, { 'Retry-After': String(rows[0].retry_after) });
      const id = `inquiry_${randomUUID()}`;
      const { rows: [row] } = await transaction.query<{ received_at: Date }>(`INSERT INTO public_inquiries
        (id, workspace_id, browser_digest, topic, name, email, message) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING received_at`,
      [id, request.workspaceId, browser, input.topic, name, email, message]);
      await transaction.query('INSERT INTO public_inquiry_deliveries (inquiry_id) VALUES ($1)', [id]);
      return { id, receivedAt: row.received_at.toISOString() };
    },
  });
}
