import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { sql } from '../visual/db.mts';
import { exerciseFoundingGovernance } from './founding-governance.mts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import { founder, foundingDrafts, setupDocuments, setupRatifications, setupCompletion } from './founding-setup-fixture.mts';

const auditProject = process.env.TEAMSEED_AUDIT_PROJECT;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const endpoint = () => `${origin}/api/v1/installation/setup`;

function stack(...args) {
  assert.match(auditProject, /^teamseed-audit-\d+$/);
  assert.equal(auditProject, process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  return execFileSync('docker', ['compose', '-p', auditProject, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

async function status(request, responseStatus, message) {
  const response = await request;
  assert.equal(response.status(), responseStatus, message ?? (response.ok() ? undefined : await response.text()));
  return response;
}

const body = async (request, expected = 200) => (await status(request, expected)).json();
const state = context => body(context.request.get(endpoint()));
const mutation = (context, path, csrf, data, { key = randomUUID(), method = 'POST', from = origin } = {}) =>
  context.request.fetch(`${endpoint()}/${path}`, { method, data, headers: {
    Origin: from, 'X-CSRF-Token': csrf, 'Idempotency-Key': key,
  } });

test('first-run setup starts without example governance records or members', {
  skip: !auditProject || Boolean(process.env.TEAMSEED_DEMO_WORKSPACE_ID),
}, async () => {
  assert.equal(sql("SELECT state FROM installation_founding;"), 'unclaimed');
  const tables = ['local_fixture_manifests', 'governance_books', 'governance_editions', 'workspace_chambers',
    'cooperative_voting_policies', 'imported_public_editions', 'workspace_participants', 'memberships', 'proposals',
    'ballots', 'governance_decisions', 'progress_projects'];
  const populated = sql(tables.map(table => `SELECT '${table}' WHERE EXISTS (SELECT 1 FROM ${table})`).join(' UNION ALL '));
  assert.equal(populated, '', `Founding setup started with records in ${populated}`);
  const entry = await fetch(origin, { redirect: 'manual' });
  assert.equal(entry.status, 303);
  assert.equal(entry.headers.get('location'), '/setup');
});

test('fresh installation verifies a founder, secures the draft, and records the ratified setup once', {
  skip: !auditProject || Boolean(process.env.TEAMSEED_DEMO_WORKSPACE_ID),
  timeout: 180_000,
}, async () => {
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const { addUser, mailActionLink, removeUsers, signIntoProvider } = provider;
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const visuals = await foundingCaptures('founding-setup');
  let passed = false;
  try {
    const anonymous = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' });
    const anonymousPage = await anonymous.newPage();
    await anonymousPage.goto(`${origin}/setup`);
    await expect(anonymousPage.getByRole('link', { name: 'Verify founding account' })).toBeVisible();
    await visuals.capture(anonymousPage, 'welcome', 'visitor', 'Open the fresh installation entry');
    await anonymousPage.goto(`${origin}/sign-in?provider=platfolio`);
    await expect(anonymousPage.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
    await visuals.capture(anonymousPage, 'verification', 'visitor', 'Reject an optional broker for the founding claim');
    assert.equal((await state(anonymous)).state, 'sign_in');
    await status(anonymous.request.post(`${origin}/mcp`, { data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } }), 503);
    await status(anonymous.request.get(endpoint(), { headers: { Authorization: 'Bearer audit-browser-only' } }), 403);
    assert.equal((await status(anonymous.request.get(endpoint()), 200)).headers()['cache-control'], 'private, no-store');
    if (process.env.TEAMSEED_FOUNDING_VISUAL) {
      sql('ALTER TABLE installation_founding RENAME TO audit_unavailable_founding;');
      try {
        await anonymousPage.goto(`${origin}/setup`);
        await expect(anonymousPage.getByRole('heading', { name: 'Setup is temporarily unavailable' })).toBeVisible();
        await visuals.capture(anonymousPage, 'unavailable', 'visitor', 'Open setup while the durable setup service is unavailable');
      } finally {
        sql('ALTER TABLE audit_unavailable_founding RENAME TO installation_founding;');
      }
      await anonymousPage.getByRole('link', { name: 'Retry', exact: true }).click();
      await expect(anonymousPage.getByRole('heading', { name: 'Set up Teamseed' })).toBeVisible();
    }
    assert.equal((await status(anonymous.request.get(origin, { maxRedirects: 0 }), 303)).headers().location, '/setup');
    await status(anonymous.request.get(`${origin}/api/v1/documents`), 503);
    await status(mutation(anonymous, 'claim', 'a'.repeat(43), { credential: 'a'.repeat(43) }), 401);
    const user = await addUser('teamseed', { nickname: 'founding-owner', ...founder, emailVerified: false });
    const rival = await addUser('teamseed', { nickname: 'rival-founder', firstName: founder.firstName, lastName: founder.lastName });
    async function openClaim(account) {
      const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' });
      const page = await context.newPage();
      await page.goto(`${origin}/setup`);
      await page.getByRole('link', { name: 'Verify founding account' }).click();
      await signIntoProvider(page, account);
      if (account === user) {
        const verify = page.getByRole('button', { name: 'Send verification email', exact: true });
        await expect(verify).toBeVisible();
        assert.equal((await state(context)).state, 'sign_in', 'unverified provider sign-in cannot create a setup proof');
        const requestedAt = Date.now() - 1000;
        await verify.click();
        await page.goto((await mailActionLink(user.email, /verify email/i, requestedAt)).href);
      }
      await expect(page.getByRole('heading', { name: 'Claim this installation' })).toBeVisible();
      const setup = await state(context);
      assert.equal(setup.state, 'claim');
      const cookie = (await context.cookies()).find(item => item.name === 'teamseed_setup_session');
      assert.ok(cookie?.httpOnly);
      return { context, page, setup };
    }

    const candidates = [await openClaim(user), await openClaim(rival)];
    await visuals.capture(candidates[0].page, 'claim', 'verified bundled account', 'Read the verified account and credential form');
    const replaced = stack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts');
    sql("UPDATE installation_founding SET credential_expires_at = clock_timestamp() - interval '1 second';");
    await status(mutation(candidates[0].context, 'claim', candidates[0].setup.csrfToken, { credential: replaced }), 422);
    const credential = stack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts');
    assert.match(credential, /^[A-Za-z0-9_-]{43}$/);
    const run = (candidate, path, data, options) => mutation(candidate.context, path, candidate.setup.csrfToken, data, options);
    await status(run(candidates[0], 'claim', { credential: replaced }), 422);
    await candidates[0].page.getByLabel('Setup credential').fill(replaced);
    await candidates[0].page.getByRole('button', { name: 'Claim and continue' }).click();
    await expect(candidates[0].page.getByRole('alert')).toContainText('Credential unavailable');
    await candidates[0].page.getByLabel('Setup credential').clear();
    await candidates[0].page.getByRole('heading', { level: 1 }).click();
    await visuals.capture(candidates[0].page, 'claim-expired', 'verified bundled account', 'Submit a credential replaced by the local operator');
    await status(run(candidates[0], 'claim', { credential }, { from: 'https://example.invalid' }), 403);
    const keys = [randomUUID(), randomUUID()];
    const attempts = await Promise.all(candidates.map((candidate, index) => run(candidate, 'claim', { credential }, { key: keys[index] })));
    assert.deepEqual(attempts.map(response => response.status()).sort(), [200, 409]);
    const winner = attempts.findIndex(response => response.ok());
    const owner = candidates[winner];
    const other = candidates[1 - winner];
    const claimed = await attempts[winner].json();
    assert.equal(claimed.revision, 1);
    assert.equal(claimed.nextStep, 'organization');
    assert.deepEqual(await body(run(owner, 'claim', { credential }, { key: keys[winner] })), claimed);
    assert.deepEqual(Object.keys(await state(other.context)).sort(), ['signInPath', 'state']);
    assert.equal((await state(other.context)).state, 'unavailable');
    await other.page.reload();
    await expect(other.page.getByRole('heading', { name: 'Setup is unavailable' })).toBeVisible();
    await visuals.capture(other.page, 'claimed-elsewhere', 'competing account', 'Open setup from a different verified issuer-and-subject claim');
    assert.equal((await state(anonymous)).state, 'sign_in');

    const fixture = foundingDrafts[process.env.TEAMSEED_FOUNDING_VOTING_MODEL ?? 'weighted'];
    const draft = setupDocuments(fixture);
    await owner.page.reload();
    await owner.page.getByLabel('Cooperative name').fill(draft.organizationName);
    await owner.page.getByRole('heading', { level: 1 }).click();
    await visuals.capture(owner.page, 'organization', 'setup owner', 'Enter an organization name without saving');
    const save = (expectedRevision, savedDraft) =>
      run(owner, 'draft', { expectedRevision, draft: savedDraft }, { method: 'PUT' });
    const partial = await body(save(1, { organizationName: draft.organizationName, chambers: [] }));
    assert.equal(partial.revision, 2);
    assert.equal(partial.nextStep, 'chambers');
    await owner.page.getByLabel('Cooperative name').fill('Riverbend Food Cooperative');
    await owner.page.getByRole('button', { name: 'Save and continue' }).click();
    await expect(owner.page.getByRole('alert')).toContainText('A newer draft was saved');
    await visuals.capture(owner.page, 'conflict', 'setup owner with stale draft', 'Attempt a save after another request advances the revision');
    const conflict = await body(save(1, { chambers: [] }), 409);
    assert.equal(conflict.details.currentRevision, partial.revision);
    await status(run(other, 'draft', { expectedRevision: 2, draft }, { method: 'PUT' }), 403);
    stack('restart', 'app');
    await expect.poll(async () => {
      const response = await fetch(`${origin}/readyz`).catch(() => null);
      return response?.status;
    }, { timeout: 20000 }).toBe(200);
    await owner.page.reload();
    await expect(owner.page.getByRole('heading', { name: 'Continue your saved setup' })).toBeVisible();
    assert.deepEqual(await state(owner.context), partial);
    if (process.env.TEAMSEED_FOUNDING_VISUAL) {
      for (const chamber of draft.chambers) {
        await owner.page.getByRole('button', { name: 'Add chamber' }).click();
        await owner.page.getByRole('textbox', { name: 'Chamber name' }).last().fill(chamber.name);
      }
      await owner.page.getByRole('heading', { level: 1 }).click();
      await visuals.capture(owner.page, 'resumed', 'setup owner', 'Restart Teamseed, recover the saved name, and resume entering the registry');
      await owner.page.getByRole('button', { name: 'Save and continue' }).click();
      await expect(owner.page.getByRole('heading', { name: 'Record the founding documents' })).toBeVisible();
      await owner.page.goto(`${origin}/setup?step=chambers`);
      await visuals.capture(owner.page, 'chambers', 'setup owner', 'Reopen the saved chamber registry');
    }
    const revision = (await state(owner.context)).revision;
    await status(run(owner, 'complete', { expectedRevision: revision, confirmRatified: true }), 422);

    const written = await body(save(revision, draft));
    assert.equal(written.nextStep, 'review');
    const ready = await body(run(owner, 'draft', { expectedRevision: written.revision, draft, ratifications: setupRatifications(written, fixture) }, { method: 'PUT' }));
    if (process.env.TEAMSEED_FOUNDING_VISUAL) {
      await owner.page.goto(`${origin}/setup?step=documents`);
      await expect(owner.page.getByRole('heading', { name: 'Record the founding documents' })).toBeVisible();
      await visuals.capture(owner.page, 'documents-weighted', 'setup owner', 'Reopen the saved wording and editable weighted shares');
      await owner.page.getByLabel('Decision rule').selectOption('chamber_consent');
      await expect(owner.page.getByText('Require Growers’ consent')).toBeVisible();
      await visuals.capture(owner.page, 'documents-consent', 'setup owner', 'Switch the founding editor to chamber consent');
    }
    await owner.page.goto(`${origin}/setup`);
    await expect(owner.page.getByRole('heading', { name: 'Review founding setup' })).toBeVisible();
    const confirm = owner.page.getByRole('checkbox', { name: 'I confirm that the cooperative ratified these exact documents.' });
    await expect(owner.page.getByRole('button', { name: 'Record founding setup' })).toBeDisabled();
    await visuals.capture(owner.page, 'review', 'setup owner', 'Reopen the exact saved revision and read both ratification sources');
    await confirm.check();
    await expect(owner.page.getByRole('button', { name: 'Record founding setup' })).toBeEnabled();
    await visuals.capture(owner.page, 'review-confirmed', 'setup owner', 'Confirm the exact saved ratification before submission');
    const data = setupCompletion(ready);
    await status(run(owner, 'complete', { ...data, expectedRevision: revision }), 409);
    const priorRows = sql(`SELECT count(*) FROM workspace_participants; SELECT count(*) FROM governance_books; SELECT count(*) FROM work_events;`);
    sql(`CREATE FUNCTION audit_fail_founding() RETURNS trigger LANGUAGE plpgsql AS $body$
      BEGIN RAISE EXCEPTION 'Isolated founding transaction test'; END; $body$;
      CREATE TRIGGER audit_fail_founding BEFORE INSERT ON founding_ratifications FOR EACH ROW EXECUTE FUNCTION audit_fail_founding();`);
    try {
      await status(run(owner, 'complete', data), 503);
      assert.equal((await state(owner.context)).revision, ready.revision);
      assert.equal((await owner.context.cookies()).some(cookie => cookie.name === 'teamseed_session'), false);
      assert.equal(sql(`SELECT count(*) FROM workspace_participants; SELECT count(*) FROM governance_books; SELECT count(*) FROM work_events;`), priorRows);
    } finally {
      sql('DROP TRIGGER audit_fail_founding ON founding_ratifications; DROP FUNCTION audit_fail_founding();');
    }
    const key = randomUUID();
    const receipt = await body(run(owner, 'complete', data, { key }), 200);
    assert.equal(receipt.organizationName, draft.organizationName);
    assert.equal(receipt.bylaws.editionNumber, 1);
    assert.equal(receipt.policy.editionNumber, 1);
    assert.deepEqual(await body(run(owner, 'complete', data, { key }), 200), receipt);
    assert.deepEqual(await state(owner.context), { state: 'completed', receipt });
    assert.equal(sql(`SELECT count(*) FROM work_events WHERE event='installation.founded';`), '1');
    assert.equal(sql('SELECT count(*) FROM founding_ratifications r JOIN governance_adoptions a ON a.founding_source_id = r.id AND a.effective_at = r.recorded_at WHERE a.decision_id IS NULL;'), '2');
    assert.equal(sql('SELECT count(*) FROM cooperative_voting_policies;'), '1');
    const session = await body(owner.context.request.get(`${origin}/api/v1/me`));
    assert.equal(session.participantId, receipt.recordedById);
    assert.equal(session.capabilities.includes('ballots:cast'), false);
    assert.ok(session.capabilities.includes('membership:admin'));
    assert.equal((await state(other.context)).state, 'configured');
    assert.equal((await state(anonymous)).state, 'configured');
    await anonymousPage.reload();
    await anonymousPage.goto(`${origin}/setup`);
    await expect(anonymousPage.getByRole('heading', { name: 'Teamseed is already set up' })).toBeVisible();
    await visuals.capture(anonymousPage, 'configured', 'visitor', 'Reopen setup after the founding actor completes the installation');
    await owner.page.goto(`${origin}/setup`);
    await expect(owner.page.getByRole('heading', { name: 'Your cooperative is ready' })).toBeVisible();
    await expect(owner.page.getByRole('link', { name: 'Invite a member' })).toHaveAttribute('href', receipt.invitationPath);
    if (process.env.TEAMSEED_FOUNDING_VISUAL) {
      const setReceiptTime = value => sql(`UPDATE installation_founding
        SET receipt = jsonb_set(receipt, '{recordedAt}', to_jsonb('${new Date(value).toISOString()}'::text));`);
      setReceiptTime('2026-12-08T15:00:00Z');
      try {
        await owner.page.reload();
        await visuals.capture(owner.page, 'completed', 'founding administrator',
          'Reopen the saved receipt with the reference instant in the verified ordinary session');
      } finally { setReceiptTime(receipt.recordedAt); }
    }
    for (const record of [receipt.bylaws, receipt.policy]) {
      const page = await owner.context.newPage();
      await page.goto(new URL(record.path, origin).href);
      await expect(page.getByRole('heading', { name: record.title, exact: true })).toBeVisible();
      await page.close();
    }
    await status(anonymous.request.get(`${origin}/api/v1/documents`), 401);
    passed = true;
    await exerciseFoundingGovernance(browser, owner.context, receipt, draft, provider);
  } finally {
    await browser.close();
    await removeUsers();
    await visuals.finish(passed);
  }
});
