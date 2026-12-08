import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
const path = '/work/knowledge/doc_cooperative_voting_policy/revise';
const root = 'docs/mockups' + path;
const sourcePath = '/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1';
const cases = [];
function add(state, name, check, after) {
  cases.push({ state, path, role: 'operator', check, after, mockup: {
    1440: `${root}/${name === 'default' ? 'index' : name}.png`,
    390: `${root}/${name === 'default' ? 'mobile' : name + '-mobile'}.png`,
  } });
}
async function checkHeading(page) {
  await expect(page.getByRole('heading', { name: 'Draft a voting policy amendment', level: 1 })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Read current policy' })).toHaveAttribute('href', sourcePath);
  await expect(page.getByRole('heading', { name: 'Review handoff' })).toBeVisible();
}
async function raiseThreshold(page, rationale = 'Require broader support for cooperative decisions.') {
  await page.getByLabel('Combined approval (%)').fill('65');
  await page.getByLabel('Why propose this change?').fill(rationale);
  await expect(page.getByRole('heading', { name: 'Raise the threshold to 65%' })).toBeVisible();
}
add('weighted-share', 'default', async (page) => {
  await checkHeading(page);
  await expect(page.getByLabel('Combined approval (%)')).toHaveValue('60');
  await raiseThreshold(page, 'Require broader combined support for cooperative decisions.');
  const chamberSummaries = page.locator('.chamber-rules summary');
  const supplierSummary = chamberSummaries.filter({ hasText: 'Supplier' });
  const investorSummary = chamberSummaries.filter({ hasText: 'Investor' });
  const investorWeight = page.locator('.chamber-rules details[open]').filter({ hasText: 'Investor' }).getByLabel('Relative chamber weight');
  await expect(investorWeight).toHaveValue('0.10');
  await investorWeight.fill('0.25');
  await expect(supplierSummary).toContainText('34.78% of result');
  await expect(investorSummary).toContainText('21.74% of result');
  await investorWeight.fill('0.10');
  await expect(supplierSummary).toContainText('40% of result');
  await expect(investorSummary).toContainText('10% of result');
  await expect(page.getByRole('button', { name: 'Send for review' })).toBeEnabled();
}, async (page) => {
  const documentText = page.getByText('Policy document text', { exact: true });
  await documentText.click();
  await expect(page.getByRole('combobox', { name: 'Section to edit' })).toBeVisible();
});
add('chamber-consent', 'chamber-consent', async (page) => {
  await checkHeading(page);
  await raiseThreshold(page);
  await page.getByRole('button', { name: 'Chamber-consent example' }).click();
  await expect(page.getByLabel('How chambers combine')).toHaveValue('chamber_consent');
  await expect(page.getByRole('heading', { name: 'Switch to consent by required chambers' })).toBeVisible();
  const required = page.getByRole('group', { name: 'Required chambers' });
  for (const name of ['Supplier', 'Customer', 'Employee', 'Investor']) await expect(required.getByLabel(name)).toBeChecked();
  const customer = required.getByLabel('Customer', { exact: true });
  const customerSummary = page.locator('.chamber-rules summary').filter({ hasText: 'Customer' });
  await customer.uncheck();
  await expect(customerSummary).toContainText('50% quorum');
  await expect(customerSummary).not.toContainText('Consent required');
  await customer.check();
  await expect(customerSummary).toContainText('Consent required · 50% quorum');
  const chamberApproval = (name) => page.locator('.chamber-rules details[open]').filter({ has: page.getByText(name, { exact: true }) })
    .getByLabel('Chamber approval (%)');
  for (const name of ['Supplier', 'Investor']) await chamberApproval(name).fill('60');
  await page.getByRole('button', { name: 'Weighted-share example' }).click();
  await expect(page.getByLabel('Combined approval (%)')).toHaveValue('65');
  await page.getByRole('button', { name: 'Chamber-consent example' }).click();
  for (const name of ['Supplier', 'Investor']) await expect(chamberApproval(name)).toHaveValue('60');
  await page.getByLabel('Why propose this change?').fill('Require explicit consent from each stakeholder chamber.');
}, async (page) => {
  await page.getByRole('button', { name: 'Test draft with sample votes' }).click();
  const sandbox = page.getByRole('region', { name: 'Draft policy sandbox' });
  await expect(sandbox.getByRole('status')).toContainText('Adopted in this test');
  await expect(sandbox.getByRole('status')).not.toContainText('weighted approval');
  await sandbox.getByRole('button', { name: 'Edit draft rules' }).click();
  await expect(page.getByLabel('How chambers combine')).toHaveValue('chamber_consent');
});
add('sandbox-result', 'sample-test', async (page) => {
  await checkHeading(page);
  await raiseThreshold(page);
  await page.getByRole('button', { name: 'Test draft with sample votes' }).click();
  const sandbox = page.getByRole('region', { name: 'Draft policy sandbox' });
  await expect(sandbox.getByRole('heading', { name: 'Test draft rules', exact: true })).toBeVisible();
  await expect(sandbox.getByRole('button', { name: 'Edit sample votes', exact: true })).toBeVisible();
  await expect(sandbox.getByRole('status')).toContainText('72.5% weighted approval');
  await expect(sandbox.getByRole('status')).toContainText('Adopted in this test');
  await expect(sandbox.getByRole('status')).toContainText('18 of 25 voted');
  await expect(sandbox.getByRole('button', { name: 'Send for review' })).toBeEnabled();
  const actual = await page.request.get('/api/v1/voting-policies/ver_cooperative_voting_policy_1');
  expect(actual.ok()).toBe(true);
  expect((await actual.json()).rules.aggregation.approval.basisPoints).toBe(6000);
},async(page)=>{
  const sandbox=page.getByRole('region',{name:'Draft policy sandbox'});
  await sandbox.getByRole('button',{name:'Edit sample votes',exact:true}).click();
  await expect(sandbox.getByRole('group',{name:'Supplier',exact:true}).getByLabel('Approve')).toHaveValue('12');
  await sandbox.getByRole('button',{name:'Edit draft rules',exact:true}).click();
  await expect(page.getByLabel('Combined approval (%)')).toHaveValue('65');
  await expect(page.getByLabel('Why propose this change?')).toHaveValue('Require broader support for cooperative decisions.');
});
cases.push({ state: 'member-editor', path, role: 'employee', async check(page) {
  await checkHeading(page);
  await expect(page.getByRole('button', { name: 'Test draft with sample votes' })).toHaveCount(0);
} });
cases.push({ state: 'read-only', path, role: 'supplier', status: 404, async check(page) {
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
} });
showThreeUnread('governance-operator','doc_cooperative_voting_policy','ver_cooperative_voting_policy_1');
try {
  await withProfileNames({'governance-operator':'Jordan Rivera'},()=>verify({slug:'document-revision',variant:'voting-policy-parity',
    desktopChromium:true,partialRaster:false,desktop:[1440,2200],mobileHeight:3200,
    cases:cases.filter(({state})=>process.argv[2]!=='sample'||state==='sandbox-result').map(item=>({...item,viewportCapture:true,
      async prepareImage(page, { width }){
        await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
        await page.mouse.move(0,0);
        if (item.state === 'sandbox-result' && width === 390) await paintWorkspaceAtReferenceWidths(page);
      },
    }))}));
} finally {
  clearUnreadFixture();
}
