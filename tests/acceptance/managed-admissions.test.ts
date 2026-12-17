import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { apiEndpoint } from '../../packages/ui/src/site/api-client.ts';
import { signIn } from './browser/sign-in.ts';
import { origin } from './live-clients.ts';

const membership = (id: string) => apiEndpoint('getMembership').replace('{membershipId}', id);
const invitation = (id: string) => apiEndpoint('getInvitation').replace('{invitationId}', id);

async function headers(page: Page) {
  return { 'X-CSRF-Token': await page.locator('input[name="csrf"]').inputValue(), 'Idempotency-Key': randomUUID() };
}

async function setupMail(email: string) {
  const mail = process.env.TEAMSEED_ACCEPTANCE_MAIL ?? 'http://127.0.0.1:18084';
  for (let remaining = 25; remaining > 0; remaining--) {
    const url = new URL('/api/v1/search', mail);
    url.searchParams.set('query', `to:${email}`);
    const response = await fetch(url);
    if (response.ok) {
      const { messages } = await response.json() as { messages: { ID: string; Subject: string }[] };
      const message = messages.find(({ Subject }) => /update your account|account update/i.test(Subject));
      if (message) {
        const { Text } = await (await fetch(new URL('/api/v1/message/' + message.ID, mail))).json() as { Text: string };
        const action = Text.match(/https?:\/\/[^\s<>]+\/login-actions\/action-token\?[^\s<>]+/)?.[0];
        assert.ok(action, 'Bundled Keycloak sends a native action link');
        return action;
      }
    }
    await setTimeout(500);
  }
  throw new Error('The invitation setup email did not reach the disposable mailbox.');
}

test('a bundled first-time member verifies the exact invitation and is admitted separately', async (context) => {
  const browser = await chromium.launch();
  const operator = await browser.newPage({ baseURL: origin.href });
  const holdings = new Set<string>();
  let chamberId: string | undefined;
  try {
    const recipient = await browser.newPage({ baseURL: origin.href });
    await signIn(operator, '/work/account', 'operator');
    const email = `local-invite-${randomUUID()}@example.invalid`;
    const chamber = await operator.request.post(apiEndpoint('createChamber'), {
      data: { name: 'Regional stewards', admissionMode: 'administrator_review' }, headers: await headers(operator),
    });
    assert.equal(chamber.status(), 201);
    const { class: key, id } = await chamber.json();
    chamberId = id;
    const issued = await operator.request.post(apiEndpoint('createInvitation'), {
      data: { class: key, email, recipientDisplayName: 'Robin Shah' }, headers: await headers(operator),
    });
    assert.equal(issued.status(), 201, await issued.text());
    const saved = await issued.json();
    assert.equal(saved.accountSetup, 'pending');
    assert.equal((await operator.request.get(invitation(saved.id))).status(), 404);
    const action = await setupMail(email);
    const pass = 'Local-audit-password-41!';
    await recipient.goto(action);
    const proceed = recipient.getByText('Click here to proceed', { exact: false });
    if (await proceed.isVisible()) await proceed.click();
    await recipient.getByLabel('New password', { exact: true }).fill(pass);
    await recipient.getByLabel('Confirm new password', { exact: true }).fill(pass);
    await recipient.getByRole('button', { name: 'Save password' }).click();
    const returnLink = recipient.locator('a[href*="/work/account/invitations/"]');
    const signInLink = recipient.getByRole('link', { name: 'Use your Teamseed account' });
    try {
      await returnLink.or(signInLink).first().waitFor({ timeout: 7000 });
    } catch (error) {
      const screen = await recipient.getByRole('heading').allTextContents();
      throw new Error(`Account setup stopped at ${new URL(recipient.url()).pathname} with headings ${screen.join(', ')}`, { cause: error });
    }
    if (await returnLink.isVisible()) {
      assert.equal(new URL((await returnLink.getAttribute('href'))!, origin).pathname, saved.path);
      await returnLink.click();
    }
    assert.equal(new URL(recipient.url()).searchParams.get('continue'), saved.path);
    await signInLink.click();
    await recipient.getByLabel('Username or email').fill(email);
    await recipient.getByLabel('Password', { exact: true }).fill(pass);
    await recipient.getByRole('button', { name: 'Sign In' }).click();
    await recipient.waitForURL(url => url.pathname === saved.path);
    const verified = await recipient.request.get(invitation(saved.id));
    assert.equal(verified.status(), 200);
    const invitationRead = await verified.json();
    assert.equal(invitationRead.accountSetup, undefined);
    assert.equal(invitationRead.admissionMode, 'administrator_review');
    const acceptancePath = apiEndpoint('acceptInvitation').replace('{invitationId}', saved.id);
    const accepting = recipient.waitForResponse(response => new URL(response.url()).pathname === acceptancePath && response.request().method() === 'POST');
    await recipient.getByRole('button', { name: 'Accept invitation' }).click();
    const accepted = await accepting;
    assert.equal(accepted.status(), 200);
    await recipient.waitForURL(url => url.pathname === '/work/account/membership');
    const pendingAccount = await (await recipient.request.get(apiEndpoint('getSession'))).json();
    const pending = pendingAccount.memberships.find((holding: { class: string }) => holding.class === key);
    assert.ok(pending, 'The accepted invitation creates the exact pending holding');
    holdings.add(pending.id);
    assert.equal(pending.state, 'pending');
    const reviewed = await (await operator.request.get(membership(pending.id))).json();
    assert.equal(reviewed.reviewContext.admissionMode, 'administrator_review');
    const outcome = await operator.request.post(apiEndpoint('decideMembership').replace('{membershipId}', pending.id), {
      data: { expectedRevision: pending.revision, decision: 'admit', reason: 'Checked eligibility in this audit.', memberSummary: 'Welcome.' },
      headers: await headers(operator),
    });
    assert.equal(outcome.status(), 200, await outcome.text());
    assert.equal((await outcome.json()).state, 'active');
    const session = await (await recipient.request.get(apiEndpoint('getSession'))).json();
    assert.ok(session.capabilities.includes('chambers:read'));
    assert.ok(session.memberships.some((holding: { id: string; state: string }) => holding.id === pending.id && holding.state === 'active'));

    await context.test('organization admission leaves representation for a separate verified grant', async () => {
      const registered = await operator.request.post(apiEndpoint('createMembershipOrganization'), {
        data: { name: 'Northline Logistics' }, headers: await headers(operator),
      });
      assert.equal(registered.status(), 201, await registered.text());
      const organization = await registered.json();
      const organizationInvitation = { class: key, email, organizationId: organization.id };
      const unchecked = await operator.request.post(apiEndpoint('createInvitation'), {
        data: organizationInvitation, headers: await headers(operator),
      });
      assert.equal(unchecked.status(), 422, await unchecked.text());
      const issuedToOrganization = await operator.request.post(apiEndpoint('createInvitation'), {
        data: { ...organizationInvitation, affiliationEvidence: 'Confirmed by the organization for this audit.' },
        headers: await headers(operator),
      });
      assert.equal(issuedToOrganization.status(), 201, await issuedToOrganization.text());
      const invite = await issuedToOrganization.json();
      assert.equal(invite.accountSetup, 'existing_account');
      assert.equal((await operator.request.get(invitation(invite.id))).status(), 404);
      await recipient.goto(invite.path);
      await recipient.getByRole('button', { name: 'Accept invitation' }).click();
      await recipient.waitForURL(url => url.pathname === '/work/account/membership');
      await recipient.getByRole('region', { name: 'Pending managed membership' }).getByText('Northline Logistics').waitFor();
      const applied = await (await recipient.request.get(apiEndpoint('getSession'))).json();
      const holding = applied.memberships.find((item: { organizationId: string }) => item.organizationId === organization.id);
      assert.equal(holding?.state, 'pending');
      holdings.add(holding.id);

      const decision = await operator.request.post(apiEndpoint('decideMembership').replace('{membershipId}', holding.id), {
        data: { expectedRevision: holding.revision, decision: 'admit', reason: 'Checked the exact organization holding.',
          memberSummary: 'Northline Logistics was admitted.' }, headers: await headers(operator),
      });
      assert.equal(decision.status(), 200, await decision.text());
      const admitted = await (await recipient.request.get(apiEndpoint('getSession'))).json();
      assert.ok(!admitted.memberships.some((item: { id: string }) => item.id === holding.id));
      assert.ok(!admitted.membershipOutcomeLinks.some((item: { membershipId: string }) => item.membershipId === holding.id));
      const options = await operator.request.get(apiEndpoint('listRepresentativeOptions').replace('{membershipId}', holding.id), {
        params: { q: 'Robin Shah' },
      });
      assert.equal(options.status(), 200, await options.text());
      const { items: choices } = await options.json();
      assert.deepEqual(choices.map((person: { displayName: string }) => person.displayName), ['Robin Shah']);
      const granted = await operator.request.post(apiEndpoint('createRepresentation'), {
        data: { membershipId: holding.id, participantId: choices[0].id, reason: 'Grant this person verified authority.' },
        headers: await headers(operator),
      });
      assert.equal(granted.status(), 201, await granted.text());
      const represented = await (await recipient.request.get(apiEndpoint('getSession'))).json();
      const exactOutcome = represented.membershipOutcomeLinks.find((item: { membershipId: string }) => item.membershipId === holding.id);
      assert.ok(exactOutcome);
      assert.ok(represented.membershipParticipation.some((item: { membershipId: string; capacity: string }) =>
        item.membershipId === holding.id && item.capacity === 'authorized_representative'));
      await recipient.goto(exactOutcome.path);
      await recipient.getByRole('heading', { name: 'Admission outcome' }).waitFor();
      await recipient.getByText('Northline Logistics was admitted.', { exact: true }).waitFor();
      assert.ok(!(await recipient.getByText('Checked the exact organization holding.', { exact: true }).count()));
    });
  } finally {
    try {
      for (const holdingId of holdings) {
        const current = await (await operator.request.get(membership(holdingId))).json();
        if (!['active', 'pending'].includes(current.state)) continue;
        const closed = await operator.request.post(apiEndpoint('decideMembership').replace('{membershipId}', holdingId), {
          data: { decision: current.state === 'active' ? 'revoke' : 'decline', expectedRevision: current.revision,
            reason: 'Close the disposable audit holding.' }, headers: await headers(operator),
        });
        assert.equal(closed.status(), 200, await closed.text());
      }
      if (chamberId) {
        const path = apiEndpoint('getManagedChamber').replace('{chamberId}', chamberId);
        const saved = await (await operator.request.get(path)).json();
        const archived = await operator.request.patch(path, { data: { expectedRevision: saved.revision, state: 'archived' },
          headers: await headers(operator) });
        assert.equal(archived.status(), 200, await archived.text());
      }
    } finally {
      await browser.close();
    }
  }
});
