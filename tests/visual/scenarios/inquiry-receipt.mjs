import { expect } from '@playwright/test';
import { sql as execute } from '../db.mjs';
import { websiteVisualOrigin } from '../session.mjs';

function sql(statement) {
  return execute(statement, websiteVisualOrigin() ? { service: 'website-db', database: 'website', user: 'website' } : undefined);
}

const receiptPattern = /^inquiry_[0-9a-f-]+$/;

export function expectSavedInquiry(receiptId, topic) {
  expect(receiptId).toMatch(receiptPattern);
  expect(['supplier', 'investor']).toContain(topic);
  expect(sql(`SELECT count(*) FROM public_inquiries i
    JOIN public_inquiry_deliveries d ON d.inquiry_id = i.id
    WHERE i.id = '${receiptId}' AND i.topic = '${topic}';`)).toBe('1');
}

export async function pinInquirySubmission(page, endpoint, receiptId) {
  expect(receiptId).toMatch(receiptPattern);
  await page.route(`**${endpoint}`, async (route) => {
    const written = await route.fetch();
    expect(written.status()).toBe(201);
    const { id } = await written.json();
    expect(id).toMatch(receiptPattern);
    // Pin the disposable intake and its replay record before the browser receives the live response.
    sql(`BEGIN;
      INSERT INTO public_inquiries (id, workspace_id, browser_digest, topic, name, email, message, received_at)
        SELECT '${receiptId}', workspace_id, browser_digest, topic, name, email, message, received_at
        FROM public_inquiries WHERE id = '${id}';
      UPDATE public_inquiry_deliveries SET inquiry_id = '${receiptId}' WHERE inquiry_id = '${id}';
      UPDATE idempotent_writes SET result = jsonb_set(result, '{id}', to_jsonb('${receiptId}'::text))
        WHERE operation_id = 'submitPublicInquiry' AND result->>'id' = '${id}';
      DELETE FROM public_inquiries WHERE id = '${id}';
      COMMIT;`);
    await route.continue();
  }, { times: 1 });
}

export function clearPinnedInquiry(receiptId) {
  expect(receiptId).toMatch(receiptPattern);
  sql(`BEGIN;
    DELETE FROM idempotent_writes WHERE operation_id = 'submitPublicInquiry' AND result->>'id' = '${receiptId}';
    DELETE FROM public_inquiry_deliveries WHERE inquiry_id = '${receiptId}';
    DELETE FROM public_inquiries WHERE id = '${receiptId}';
    COMMIT;`);
}
