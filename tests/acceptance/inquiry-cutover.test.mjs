import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const website = process.env.WEBSITE_ORIGIN;
const run = promisify(execFile);
const intake = '/api/v1/public/inquiries';
const workspace = 'ws_fractal_synapse';
const websiteCheckout = resolve(process.env.TEAMSEED_WEBSITE_CHECKOUT ?? '../fractalsynapse-website');

async function compose(args, env = process.env) {
  return (await run('docker', ['compose', '-p', project, ...args], { env, timeout: 160_000 })).stdout;
}

async function withSourceInbox(sourceEnv, inbox, rehearse) {
  const fixture = process.env.TEAMSEED_AUDIT_PROFILE_DIR;
  assert.ok(fixture);
  const live = JSON.parse(await readFile(process.env.COMPOSE_FILE, 'utf8'));
  const override = resolve(fixture, 'legacy-source-inbox.json');
  const configuration = resolve(fixture, 'rehearse-legacy-source.json');
  try {
    await writeFile(override, JSON.stringify({ services: { app: { environment: { TEAMSEED_MAILPIT_ORIGIN: inbox } } } }));
    live.include[0].path.push(override);
    await writeFile(configuration, JSON.stringify(live));
    return await rehearse({ ...sourceEnv, COMPOSE_FILE: configuration });
  } finally {
    await Promise.all([rm(override, { force: true }), rm(configuration, { force: true })]);
  }
}

async function composeStdin(service, args, data) {
  const child = run('docker', ['compose', '-p', project, 'exec', '-T', service, ...args], { timeout: 20_000 });
  child.child.stdin.on('error', () => {});
  child.child.stdin.end(data);
  return (await child).stdout;
}

function query({ service, user, database }, args, input) {
  return composeStdin(service, ['psql', '-XqAt', '-U', user, '-d', database, '-v', 'ON_ERROR_STOP=1',
    '-v', `workspace_id=${workspace}`, ...args], input);
}

async function transferSql(target, operation, input) {
  const source = await readFile(resolve(websiteCheckout, 'docs/website-contract-draft', `${operation}-inquiries.sql`), 'utf8');
  const path = `/tmp/${operation}-inquiries-audit.sql`;
  await composeStdin(target.service, ['sh', '-ec', 'cat > "$1"', 'sh', path], source);
  return query(target, ['-f', path], input);
}

async function inquiryMail(mailbox, id) {
  const url = new URL('/api/v1/search', mailbox);
  url.searchParams.set('query', `subject:${id}`);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const { messages } = await response.json();
  return messages?.filter(({ Subject }) => Subject.endsWith(` · ${id}`)) ?? [];
}

async function mailCount(mailbox, id) {
  return (await inquiryMail(mailbox, id)).length;
}

function deliveryState(target, id) {
  return query(target, ['-v', `inquiry_id=${id}`], `
    SELECT d.attempts, d.delivered_at IS NOT NULL
    FROM public_inquiry_deliveries d JOIN public_inquiries i ON i.id = d.inquiry_id
    WHERE i.workspace_id = :'workspace_id' AND i.id = :'inquiry_id';
  `);
}

async function reconcileSettledDeliveries(source, target, ids) {
  const finalized = await query(target, ['-v', `inquiry_ids=${JSON.stringify(ids)}`], `
    SELECT jsonb_agg(d) FROM public_inquiry_deliveries d JOIN public_inquiries i ON i.id = d.inquiry_id
    WHERE i.workspace_id = :'workspace_id' AND i.id IN (SELECT jsonb_array_elements_text(:'inquiry_ids'))
      AND d.delivered_at IS NOT NULL;
  `);
  assert.deepEqual(JSON.parse(finalized).map(({ inquiry_id }) => inquiry_id).sort(), [...ids].sort());
  const reconciled = await query(source, ['-v', `deliveries=${finalized.trim()}`], `
    WITH evidence AS (
      SELECT * FROM jsonb_populate_recordset(NULL::public_inquiry_deliveries, :'deliveries')
    ), matches AS (
      SELECT e.* FROM evidence e JOIN public_inquiry_deliveries d USING (inquiry_id)
      JOIN public_inquiries i ON i.id = d.inquiry_id
      WHERE i.workspace_id = :'workspace_id' AND d.delivered_at IS NULL AND e.delivered_at IS NOT NULL
        AND e.attempts >= d.attempts
    )
    UPDATE public_inquiry_deliveries d SET attempts = m.attempts, next_at = m.next_at, delivered_at = m.delivered_at
    FROM matches m WHERE d.inquiry_id = m.inquiry_id
      AND (SELECT count(*) FROM matches) = (SELECT count(*) FROM evidence)
    RETURNING d.inquiry_id;
  `);
  assert.deepEqual(reconciled.trim().split('\n').sort(), [...ids].sort());
}

async function submitInquiry(page, headers, body, name) {
  const response = await page.request.post(intake, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() }, data: { ...body, name },
  });
  assert.equal(response.status(), 201);
  const receipt = await response.json();
  assert.match(receipt.id, /^inquiry_[a-f\d-]+$/);
  return receipt;
}

function contactForm(page) { return page.getByRole('form', { name: 'Contact Fractal Synapse' }); }

async function fillInquiry(page, name, message) {
  const form = contactForm(page);
  await form.getByLabel('Name', { exact: true }).fill(name);
  await form.getByLabel('Email address').fill(`${randomUUID()}@example.invalid`);
  await form.getByLabel('Message', { exact: true }).fill(message);
  return form;
}

test('inquiry cutover and rollback preserve exact receipts and deliver each message once', async () => {
  assert.equal(process.env.TEAMSEED_WEBSITE_AUDIT, '1');
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  assert.equal(project, process.env.COMPOSE_PROJECT_NAME);
  const corporateOrigin = new URL(origin);
  assert.equal(corporateOrigin.hostname, '127.0.0.1');
  assert.equal(new URL(website).hostname, corporateOrigin.hostname);
  const oldMail = process.env.TEAMSEED_ACCEPTANCE_MAIL;
  const newMail = process.env.WEBSITE_ACCEPTANCE_MAIL;
  const source = { service: 'postgres', user: 'postgres', database: 'teamseed' };
  const target = { service: 'website-db', user: 'website', database: 'website' };
  const cutoverEnv = { ...process.env, WEBSITE_ORIGIN: origin, WEBSITE_PORT: corporateOrigin.port };
  const sourceEnv = { ...process.env, TEAMSEED_IMAGE: process.env.TEAMSEED_CUTOVER_SOURCE_IMAGE ?? 'teamseed-local:phase-4-cutover-source' };
  const startSource = () => withSourceInbox(sourceEnv, 'http://mail:8025', env =>
    compose(['up', '--no-build', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '120', 'app'], env));
  await startSource();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: origin });
    await page.goto('/get-involved?topic=supplier#contact');
    const form = await fillInquiry(page, 'Transfer audit', 'Please tell us how to become a supplier.');
    let original;
    await page.route(`**${intake}`, async (route) => {
      const request = route.request();
      const headers = request.headers();
      const response = await route.fetch();
      assert.equal(response.status(), 201);
      original = { key: headers['idempotency-key'], csrf: headers['x-csrf-token'], body: request.postDataJSON(), receipt: await response.json() };
      await route.abort('connectionreset');
    }, { times: 1 });
    await form.getByRole('button', { name: 'Send message' }).click();
    await expect(form.getByRole('alert')).toBeVisible();
    assert.match(original.receipt.id, /^inquiry_[a-f\d-]+$/);
    await expect.poll(() => mailCount(oldMail, original.receipt.id)).toBe(1);

    await compose(['stop', 'app', 'website']);
    const bundle = await transferSql(source, 'export');
    assert.equal(bundle.trim().split('\n').length, 4);
    await transferSql(target, 'import', bundle);
    await transferSql(target, 'import', bundle);
    assert.equal(await transferSql(target, 'export'), bundle);

    // Reopen the original app before the website accepts new writes and verify its retained retry evidence.
    await startSource();
    const headers = { Origin: origin, 'X-CSRF-Token': original.csrf, 'Idempotency-Key': original.key };
    const rollbackRetry = await page.request.post(intake, { headers, data: original.body });
    assert.equal(rollbackRetry.status(), 201);
    assert.deepEqual(await rollbackRetry.json(), original.receipt);
    assert.equal(await mailCount(oldMail, original.receipt.id), 1);
    const acknowledged = await submitInquiry(page, headers, original.body, 'Previous inbox audit');
    await expect.poll(() => mailCount(oldMail, acknowledged.id)).toBe(1);
    await expect.poll(() => deliveryState(source, acknowledged.id)).toBe('1|t\n');
    const [acknowledgment] = await inquiryMail(oldMail, acknowledged.id);
    assert.ok(acknowledgment.ID);

    // Fail the source worker's delivery connection while preserving the original inbox.
    const pending = await withSourceInbox(sourceEnv, 'http://127.0.0.1:9', async env => {
      await compose(['up', '--no-build', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '120', 'app'], env);
      const inquiry = await submitInquiry(page, headers, original.body, 'Pending delivery audit');
      await expect.poll(() => deliveryState(source, inquiry.id)).toMatch(/^[1-9]\d*\|f\n$/);
      await compose(['stop', 'app'], env);
      return inquiry;
    });
    const pendingState = await deliveryState(source, pending.id);
    assert.equal(await mailCount(oldMail, pending.id), 0);

    // Reconstruct the interrupted worker's row after the old sink accepted the message.
    const staged = await query(source, ['-v', `inquiry_id=${acknowledged.id}`], `
      UPDATE public_inquiry_deliveries d SET delivered_at = NULL
      FROM public_inquiries i WHERE i.id = d.inquiry_id AND i.workspace_id = :'workspace_id'
        AND i.id = :'inquiry_id' AND d.attempts = 1 AND d.delivered_at IS NOT NULL RETURNING i.id;
    `);
    assert.equal(staged.trim(), acknowledged.id);
    const pendingBundle = await transferSql(source, 'export');
    assert.equal(pendingBundle.trim().split('\n').length, 10);
    await transferSql(target, 'import', pendingBundle);
    await transferSql(target, 'import', pendingBundle);
    assert.equal(await transferSql(target, 'export'), pendingBundle);
    assert.equal(await deliveryState(target, pending.id), pendingState);
    assert.equal(await deliveryState(target, acknowledged.id), '1|f\n');
    assert.deepEqual((await inquiryMail(oldMail, acknowledged.id)).map(({ ID }) => ID), [acknowledgment.ID]);

    // Reconcile only the exact accepted message before releasing the website worker.
    const reconciled = await query(target, ['-v', `inquiry_id=${acknowledged.id}`], `
      UPDATE public_inquiry_deliveries d SET delivered_at = now()
      FROM public_inquiries i WHERE i.id = d.inquiry_id AND i.workspace_id = :'workspace_id'
        AND i.id = :'inquiry_id' AND d.attempts > 0 AND d.delivered_at IS NULL RETURNING i.id;
    `);
    assert.equal(reconciled.trim(), acknowledged.id);

    // Change the service on the original corporate origin while the old inquiry form remains open.
    await compose(['up', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '120', 'website'], cutoverEnv);
    const denied = await page.request.post(intake, { headers: { ...headers, Origin: website }, data: original.body });
    assert.equal(denied.status(), 403);
    const wrongProof = await page.request.post(intake, { headers: { ...headers, 'X-CSRF-Token': 'A'.repeat(43) }, data: original.body });
    assert.equal(wrongProof.status(), 403);
    const changed = await page.request.post(intake, { headers, data: { ...original.body, name: 'Different request' } });
    assert.equal(changed.status(), 409);
    const [recovered] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === intake),
      form.getByRole('button', { name: 'Retry submission' }).click(),
    ]);
    assert.equal(recovered.status(), 201);
    assert.equal(recovered.request().headers()['idempotency-key'], original.key);
    assert.deepEqual(await recovered.json(), original.receipt);
    await expect(page.getByText(original.receipt.id, { exact: true })).toBeVisible();
    assert.equal(await mailCount(newMail, original.receipt.id), 0);
    assert.equal(await mailCount(oldMail, original.receipt.id), 1);

    await page.getByRole('button', { name: 'Send another message' }).click();
    const nextForm = await fillInquiry(page, 'Website audit', 'This request was created after the cutover.');
    const [created] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === intake),
      nextForm.getByRole('button', { name: 'Send message' }).click(),
    ]);
    assert.equal(created.status(), 201);
    const next = await created.json();
    assert.notEqual(next.id, original.receipt.id);
    await expect.poll(() => mailCount(newMail, next.id)).toBe(1);
    await expect.poll(() => deliveryState(target, next.id)).toBe('1|t\n');
    assert.equal(await mailCount(oldMail, next.id), 0);
    await expect.poll(() => mailCount(newMail, pending.id), { timeout: 40_000 }).toBe(1);
    const resumedAttempts = Number(pendingState.split('|')[0]) + 1;
    await expect.poll(() => deliveryState(target, pending.id)).toBe(`${resumedAttempts}|t\n`);

    await compose(['up', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '120', 'website'], cutoverEnv);
    assert.equal(await mailCount(newMail, pending.id), 1);
    assert.equal(await mailCount(oldMail, pending.id), 0);
    assert.equal(await mailCount(newMail, acknowledged.id), 0);
    assert.equal(await mailCount(oldMail, acknowledged.id), 1);
    assert.equal(await deliveryState(target, acknowledged.id), '1|t\n');

    // Stop both writers before using the website's newer records to roll back intake.
    await compose(['stop', 'website'], cutoverEnv);
    const nextBundle = await transferSql(target, 'export');
    await assert.rejects(transferSql(source, 'import', nextBundle), /The destination has conflicting inquiry records/);
    assert.equal(await transferSql(source, 'export'), pendingBundle);
    for (const [mailbox, id] of [[oldMail, acknowledged.id], [newMail, pending.id], [newMail, next.id]]) {
      const [evidence, duplicate] = await inquiryMail(mailbox, id);
      assert.ok(evidence?.ID);
      assert.equal(duplicate, undefined);
    }
    await reconcileSettledDeliveries(source, target, [acknowledged.id, pending.id]);
    await transferSql(source, 'import', nextBundle);
    await transferSql(source, 'import', nextBundle);
    const restoredRecords = (await transferSql(source, 'export')).trim().split('\n').sort();
    assert.deepEqual(restoredRecords, nextBundle.trim().split('\n').sort());

    await startSource();
    const websiteHeaders = created.request().headers();
    const retryHeaders = { Origin: origin, 'X-CSRF-Token': websiteHeaders['x-csrf-token'], 'Idempotency-Key': websiteHeaders['idempotency-key'] };
    const websiteBody = created.request().postDataJSON();
    const replay = await page.request.post(intake, { headers: retryHeaders, data: websiteBody });
    assert.equal(replay.status(), 201);
    assert.deepEqual(await replay.json(), next);
    const afterRollback = await submitInquiry(page, retryHeaders, websiteBody, 'Source after rollback audit');
    assert.notEqual(afterRollback.id, next.id);
    await expect.poll(() => mailCount(oldMail, afterRollback.id)).toBe(1);
    assert.equal(await mailCount(newMail, afterRollback.id), 0);
    assert.equal(await mailCount(oldMail, pending.id), 0);
    assert.equal(await mailCount(oldMail, next.id), 0);
    assert.equal(await mailCount(oldMail, acknowledged.id), 1);
    assert.equal(await mailCount(newMail, next.id), 1);
  } finally { await browser.close(); }
});
