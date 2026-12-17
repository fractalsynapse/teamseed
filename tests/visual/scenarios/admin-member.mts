import { chromium, expect } from '@playwright/test';
import { sql } from '../db.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { averyRepresentationId, membershipId, profileNames, resetRepresentation, robinId,
  stageMembershipReview, supplierId } from './admin-member-fixture.mts';
import { session } from './governance-fixture.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';

const root = '/work/admin/memberships/';
const mocks = 'docs/mockups/work/admin/memberships/';
const supplier = root + supplierId;
const addReason = 'Northline Systems designated Robin in writing.';
const revokeReason = 'Northline Systems withdrew Avery’s designation in writing.';
const reasons = {
  admit: 'Apply the authorized investor admission decision recorded on November 30.',
  decline: 'Apply the authorized investor admission decision.',
  revoke: 'Apply the authorized revocation decision on file.',
};
const step = (state, group, path, check, mockName = state) => ({
  state, role: 'operator', path, check, viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths,
  mockup: { 1440: mocks + group + '/' + mockName + '.png',
    390: mocks + group + '/' + (mockName === 'index' ? 'mobile' : mockName + '-mobile') + '.png' },
});
const heading = (page, name) => expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
const text = (page, name) => expect(page.getByText(name, { exact: true }).first()).toBeVisible();
const person = (page, name) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });

async function reason(page, value) {
  const input = page.getByLabel('Reason for the record');
  await input.fill(value);
  await input.blur();
  await expect(page.getByLabel('Explanation for the member (optional)')).toBeVisible();
}

async function decide(page, label, choice, state) {
  await reason(page, reasons[choice]);
  await page.getByLabel('Explanation for the member (optional)').fill('This is the explanation for the applicant.');
  const route = new URL(page.url()).pathname;
  const posted = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/decision'));
  const response = await withReferenceTime('2026-12-04T14:00:00.000Z', async () => {
    await page.getByRole('button', { name: label, exact: true }).click();
    return posted;
  });
  expect(response.status(), response.ok() ? undefined : await response.text()).toBe(200);
  expect(response.request().postDataJSON()).toMatchObject({ reason: reasons[choice], memberSummary: 'This is the explanation for the applicant.' });
  const saved = await (await page.request.get('/api/v1/admin/memberships/' + route.split('/').pop())).json();
  expect(saved.state).toBe(state);
  if (state === 'active') expect(saved.effectiveAt).toBe('2026-12-04T14:00:00.000Z');
}

async function chooseRobin(page) {
  await page.getByRole('link', { name: 'Add representative' }).click();
  await heading(page, 'Authorize a representative');
  await page.getByRole('button', { name: 'Verified participant: Choose a person' }).click();
  await page.getByRole('searchbox', { name: 'Search verified participant options' }).fill('Robin');
  await page.getByRole('button', { name: 'Robin Shah', exact: true }).click();
  const input = page.getByLabel('Reason', { exact: true });
  await input.fill(addReason);
  await input.blur();
}

async function reviewAvery(page) {
  await person(page, 'Avery Chen').getByRole('link', { name: 'End representation' }).click();
  await heading(page, 'End representation');
  const input = page.getByLabel('Private reason', { exact: true });
  await input.fill(revokeReason);
  await input.blur();
}

await withProfileNames(profileNames, async () => {
  const browser = await chromium.launch();
  let fixture;
  try {
    const author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    fixture = await stageMembershipReview(browser, author, operator);
  } finally {
    await browser.close();
  }
  const { maya, juniper, ballot } = fixture;
  const ballotLabel = 'Supplier onboarding · v4';
  const ballotPath = '/work/governance/ballots/' + ballot.id;
  const exactDecision = (page, decision) => expect(page.getByRole('link', { name: 'Read admission decision' }))
    .toHaveAttribute('href', '/work/governance/decisions/' + decision.id);
  await verify({
    slug: 'admin-member', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 1450], mobileHeight: 1850,
    cases: [
      step('employee', 'mem_avery_employee', root + 'mem_fixture_employee', async page => {
        await heading(page, 'Employee membership');
        await expect(page.getByText('Fractal Synapse', { exact: true })).toBeVisible();
        await text(page, 'Mar 4, 2024');
        await text(page, 'Employee system');
        await text(page, 'Dec 4, 2026 · 8:15 a.m. ET');
      }, 'index'),
      step('investor-organization', 'mem_juniper_investor', root + 'mem_fixture_investor', async page => {
        await heading(page, 'Juniper Circuit Fund');
        await heading(page, 'People and representation');
        await exactDecision(page, juniper);
        await expect(person(page, 'Devon Park')).toContainText('Authorized representative');
        await expect(person(page, 'Leila Moreno')).toContainText('Verified affiliation only');
        await expect(page.getByRole('link', { name: 'Add representative' })).toBeVisible();
      }, 'index'),
      ...[1440, 390].flatMap(width => {
        const pending = root + membershipId(width, 'admit');
        const declined = root + membershipId(width, 'decline');
        return [
          step('pending-investor', 'mem_maya_investor', pending, async page => {
            await heading(page, 'Admission evidence');
            await heading(page, 'Record investor admission');
            await text(page, 'Pending since');
            await exactDecision(page, maya);
            await reason(page, reasons.admit);
          }, 'index'),
          step('admission-recorded', 'mem_maya_investor', pending, async page => {
            await decide(page, 'Record admission', 'admit', 'active');
            await heading(page, 'Admission recorded');
            await expect(page.getByRole('link', { name: 'Open Investor chamber' })).toHaveAttribute('href', '/work/governance/chambers/chamber_investor');
            await exactDecision(page, maya);
          }),
          step('investor-decline-review', 'mem_maya_investor', declined, async page => {
            await page.getByRole('link', { name: 'Review declined admission' }).click();
            await heading(page, 'Record the authorized decision');
            await expect(page.getByRole('button', { name: 'Record declined admission' })).toBeVisible();
            await expect(page.getByRole('link', { name: /read .*decision/i })).toHaveCount(0);
            await reason(page, reasons.decline);
          }),
          step('investor-decline-recorded', 'mem_maya_investor', declined + '?review=decline', async page => {
            await decide(page, 'Record declined admission', 'decline', 'declined');
            await heading(page, 'Admission outcome recorded');
            await expect(page.getByRole('link', { name: /read .*decision/i })).toHaveCount(0);
          }),
          step('investor-revocation-review', 'mem_maya_investor', pending, async page => {
            await page.getByRole('link', { name: 'Review membership revocation' }).click();
            await heading(page, 'Record investor membership revocation');
            await expect(page.getByRole('link', { name: 'Read source decision' })).toHaveAttribute('href', '/work/governance/decisions/' + maya.id);
            await expect(page.getByRole('button', { name: 'Record revocation' })).toBeVisible();
            await reason(page, reasons.revoke);
          }),
          { state: 'investor-revoked', role: 'operator', path: pending + '?review=revoke', async check(page) {
            await decide(page, 'Record revocation', 'revoke', 'revoked');
            await heading(page, 'Investor membership revoked');
          }},
        ].map(item => ({ ...item, width }));
      }),
      step('customer', 'mem_northline_customer', root + 'mem_fixture_customer', async page => {
        await heading(page, 'Platfolio activity');
        await text(page, 'Total spend');
        await text(page, '$2,450');
        await expect(person(page, 'Avery Chen')).toContainText('Authorized representative');
        await expect(page.getByRole('region', { name: 'Other memberships for this organization' })
          .getByRole('link', { name: 'Supplier membership' })).toHaveAttribute('href', supplier);
      }, 'index'),
      { ...step('supplier', 'mem_northline_supplier', supplier, async page => {
        await heading(page, 'Platfolio activity');
        await text(page, 'Member since');
        await text(page, '$6,120');
        await expect(page.getByRole('region', { name: 'Other memberships for this organization' })
          .getByRole('link', { name: 'Customer membership' })).toHaveAttribute('href', root + 'mem_fixture_customer');
        await expect(person(page, 'Robin Shah')).toContainText('Verified affiliation only');
      }, 'index'), before: resetRepresentation },
      step('review-representation-impact', 'mem_northline_supplier', supplier, async page => {
        await page.getByRole('link', { name: 'Review representation impact' }).click();
        await heading(page, 'Review the open ballot before changing a representative');
        await expect(page.getByRole('region', { name: 'Representation impact' })
          .getByRole('link', { name: ballotLabel })).toHaveAttribute('href', ballotPath);
      }),
      step('add-representative', 'mem_northline_supplier', supplier, chooseRobin),
      step('representation-updated', 'mem_northline_supplier', supplier, async page => {
        await chooseRobin(page);
        const posted = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/representations'));
        await page.getByRole('button', { name: 'Authorize representative' }).click();
        const response = await posted;
        expect(response.status(), response.ok() ? undefined : await response.text()).toBe(201);
        await heading(page, 'Supplier representation updated');
        const savedId = new URL(page.url()).searchParams.get('representationId');
        const { items } = await (await page.request.get('/api/v1/admin/representations?membershipId=' + supplierId)).json();
        expect(items.find(({ id }) => id === savedId)).toMatchObject({ participantId: robinId, state: 'active' });
        await expect(page.getByRole('link', { name: ballotLabel })).toHaveAttribute('href', ballotPath);
        await expect(person(page, 'Avery Chen')).toContainText('Authorized representative');
        await expect(person(page, 'Robin Shah')).toContainText('Authorized representative');
      }),
      { ...step('revoke-representative', 'mem_northline_supplier', supplier, reviewAvery), before: resetRepresentation },
      { state: 'representation-revoked', role: 'operator', path: supplier, async check(page) {
        await reviewAvery(page);
        const posted = page.waitForResponse(response => response.request().method() === 'POST' &&
          new URL(response.url()).pathname.endsWith('/' + averyRepresentationId + '/revoke'));
        await page.getByRole('button', { name: 'End representation', exact: true }).click();
        const response = await posted;
        expect(response.status(), response.ok() ? undefined : await response.text()).toBe(200);
        expect(response.request().postDataJSON().expectedRevision).toBe(1);
        await heading(page, 'Representation ended');
        const receipt = page.getByRole('status').filter({ hasText: 'Avery Chen' });
        await expect(receipt).toBeVisible();
        await expect(receipt.locator('time')).toHaveAttribute('datetime', /T/);
        const record = await (await page.request.get('/api/v1/admin/memberships/' + supplierId)).json();
        expect(record.state).toBe('active');
        expect(record.reviewContext.people.find(person => person.representationId === averyRepresentationId))
          .toMatchObject({ capacity: 'former_representative' });
      }},
      { ...step('source-sync-exception', 'mem_northline_supplier', supplier, async page => {
        await heading(page, 'Platfolio activity is delayed');
        await heading(page, 'Last verified activity');
        await text(page, 'Awaiting sync');
        await expect(page.getByRole('link', { name: 'View connected provider' })).toHaveAttribute('href', '/work/admin/identity');
        await expect(page.getByRole('link', { name: 'Review representation', exact: true })).toHaveAttribute('href', supplier + '?representation=manage');
      }), before() { sql("UPDATE platfolio_membership_activity SET sync_state='delayed' WHERE membership_id='mem_fixture_supplier'"); }},
      { state: 'supplier-forbidden', role: 'supplier', path: supplier, status: 404, async check(page) { await heading(page, 'Page not found'); }},
      { state: 'missing-record', role: 'operator', path: root + 'unavailable-membership', status: 404, async check(page) { await heading(page, 'Page not found'); }},
    ],
  });
});
