import { expect } from '@playwright/test';
import { sql } from '../db.mjs';
import { showThreeUnread } from '../notice-count-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';
import { verify } from './screen.mjs';

const dir = 'docs/split-mockups/work/admin';
const path = '/work/admin';
const pending = 'parity_admin_oldest';
const newer = 'parity_admin_newer';
const eligible = page => page.getByRole('region', { name: 'Investor admission to review' });
const destinations = page => page.getByRole('navigation', { name: 'Cooperative administration' });

sql(`INSERT INTO memberships(id,workspace_id,participant_id,class,state,source,pending_since)
  SELECT fixture.id,m.workspace_id,fixture.participant,'investor','pending','investor_admission',fixture.since::timestamptz
  FROM memberships m CROSS JOIN (VALUES
    ('${pending}','visual-admin-maya','2020-01-01 12:00:00Z'),
    ('${newer}','visual-admin-second-applicant','2020-02-01 12:00:00Z')) fixture(id,participant,since)
  WHERE m.id='mem_fixture_investor';`);
showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
let prior = [];
function restorePending() {
  if (prior.length) sql(`UPDATE memberships SET state='pending' WHERE id IN (${prior.map(id => `'${id}'`).join(',')})`);
  prior = [];
}

await withProfileNames({ 'governance-operator': 'Jordan Rivera', 'visual-admin-maya': 'Maya Ortiz' }, () => verify({
  slug: 'administration', variant: 'fractal-synapse-profile', desktopContext: true, mobileHeight: 1300,
  cases: [
    { state: 'pending-admissions', role: 'operator', path, mockup: { 1440: dir + '/fractal-synapse.png', 390: dir + '/fractal-synapse-mobile.png' },
      viewportCapture: true, async check(page) {
        await expect(eligible(page)).toContainText('Maya Ortiz · Pending admission');
        await expect(eligible(page).getByRole('link', { name: 'Review membership' })).toHaveAttribute('href', path + '/memberships/' + pending);
        await expect(destinations(page).getByRole('listitem')).toHaveCount(7);
        await expect(destinations(page).getByRole('link', { name: 'Organization settings' })).toHaveAttribute('href', path + '/organization');
        await expect(destinations(page).getByRole('link', { name: 'Publications', exact: true })).toHaveAttribute('href', path + '/publications');
        await expect(destinations(page).getByRole('link', { name: 'Manage publication records' })).toHaveAttribute('href', path + '/publications?manage=1');
      }, async after(page) {
        await eligible(page).getByRole('link', { name: 'Review membership' }).click();
        await expect(page).toHaveURL(path + '/memberships/' + pending);
        await expect(page.getByRole('heading', { name: 'Page not found' })).toHaveCount(0);
        await page.goBack();
        await destinations(page).getByRole('link', { name: 'Manage publication records' }).click();
        await expect(page).toHaveURL(path + '/publications?manage=1');
      },
    },
    { state: 'without-pending-admissions', role: 'operator', path, before() {
      prior = JSON.parse(sql(`SELECT coalesce(json_agg(id),'[]') FROM memberships WHERE class='investor' AND state='pending'`));
      sql("UPDATE memberships SET state='declined' WHERE class='investor' AND state='pending'");
    }, async check(page) {
      await expect(eligible(page)).toHaveCount(0);
      await expect(destinations(page).getByRole('listitem')).toHaveCount(7);
    }, after: restorePending },
    ...['employee', 'applicant'].map(role => ({ state: 'unauthorized', role, path, status: 404, async check(page) {
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    }})),
  ],
}));
