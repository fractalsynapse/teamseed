import type { Pool } from 'pg';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { inquiryTopics, type InquiryTopic } from './fields.ts';

type Delivery = { id: string; attempts: number; topic: InquiryTopic; name: string; email: string; message: string | null };
type Send = (delivery: Delivery) => Promise<void>;
const brokerTimeout = 3_000;

export function mailpitDelivery(origin: string): Send {
  const sink = new URL(origin);
  return async ({ id, attempts, topic, name, email, message }) => {
    const subject = `${inquiryTopics[topic]} · ${id}`;
    // A worker can stop after the sink accepts a message but before the database records delivery.
    if (attempts > 0) {
      const lookup = new URL('/api/v1/search', sink);
      lookup.searchParams.set('query', `subject:${id}`);
      const search = await fetch(lookup, { signal: AbortSignal.timeout(brokerTimeout), redirect: 'error' });
      if (!search.ok) throw new Error('Mailpit inquiry lookup failed.');
      const { messages } = await search.json() as { messages: { Subject: string }[] | null };
      if (messages?.some(({ Subject }) => Subject === subject)) return;
    }
    const mailbox = topic === 'investor' ? 'investors' : topic === 'account_access' ? 'account' : 'contact';
    const response = await fetch(new URL('/api/v1/send', sink), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(brokerTimeout), redirect: 'error',
      body: JSON.stringify({ From: { Email: 'teamseed@example.invalid', Name: 'Fractal Synapse' }, To: [{ Email: `${mailbox}@example.invalid` }],
        ReplyTo: [{ Email: email }], Subject: subject, Text: [`Name: ${name}`, `Reply email: ${email}`, message ?? ''].join('\n') }),
    });
    if (!response.ok) throw new Error('Mailpit inquiry delivery failed.');
  };
}

export async function deliverNextInquiry(pool: Pool, workspaceId: string, send: Send) {
  const delivery = await inTransaction(pool, async (transaction) => {
    const { rows: [row] } = await transaction.query<Delivery>(`WITH candidate AS (
      SELECT d.inquiry_id FROM public_inquiry_deliveries d JOIN public_inquiries i ON i.id = d.inquiry_id
      WHERE i.workspace_id = $1 AND d.delivered_at IS NULL AND d.next_at <= now()
      ORDER BY d.next_at, d.inquiry_id LIMIT 1 FOR UPDATE OF d SKIP LOCKED
    ), claimed AS (
      UPDATE public_inquiry_deliveries d SET attempts = d.attempts + 1, next_at = now() + interval '30 seconds'
      FROM candidate WHERE d.inquiry_id = candidate.inquiry_id RETURNING d.inquiry_id, d.attempts - 1 AS attempts
    ) SELECT i.id, c.attempts, i.topic, i.name, i.email, i.message FROM claimed c JOIN public_inquiries i ON i.id = c.inquiry_id`, [workspaceId]);
    return row;
  });
  if (!delivery) return false;
  try {
    await send(delivery);
    await pool.query('UPDATE public_inquiry_deliveries SET delivered_at = now() WHERE inquiry_id = $1 AND attempts = $2', [delivery.id, delivery.attempts + 1]);
  } catch {
    await pool.query(`UPDATE public_inquiry_deliveries SET next_at = now() + make_interval(secs => $3)
      WHERE inquiry_id = $1 AND attempts = $2 AND delivered_at IS NULL`, [delivery.id, delivery.attempts + 1, Math.min(60, 2 ** Math.min(delivery.attempts, 6))]);
  }
  return true;
}
