import { chromium, expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { sql } from '../db.mjs';
import { signInMethods, linkSecondaryPlatfolio, withOverviewPreferences } from './account-overview-fixture.mjs';
import { session } from './governance-fixture.mjs';
import { submitProvider } from '../../acceptance/browser/sign-in.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';
// Keep the fixture independent of a previous link/unlink capture.
sql("UPDATE participant_identities SET revoked_at=clock_timestamp() WHERE participant_id='employee-author' AND provider='platfolio' AND revoked_at IS NULL");
const root='/work/account';
const folder='docs/mockups/work/account';
const mock=(name,mobile=true)=>({1440:`${folder}/${name==='default'?'index':name}.png`,...(mobile?{390:`${folder}/${name==='default'?'mobile':name+'-mobile'}.png`}:{})});
const cases=[];
const participants = { employee: 'employee-author', customer: 'customer-delegate', supplier: 'supplier-delegate', investor: 'investor-delegate' };
const add=(state,role,check,{mobile=true,query='',before,after,width}={})=>cases.push({
  state,path:root+query,role,mockup:mock(state,mobile),after,width,viewportCapture:true,
  async check(page, context) {
    await check(page, context);
    const response = await page.request.get('/api/v1/me');
    expect(response.status()).toBe(200);
    const data = await response.json();
    const method = data.identities.find(({ id }) => id === data.sessionIdentityId);
    expect(method?.provider).toBe(role === 'supplier' || role === 'customer' ? 'platfolio' : 'teamseed');
    const row = panel(page).getByRole('listitem').filter({ hasText: method.provider === 'teamseed' ? 'Teamseed' : 'Platfolio' });
    await expect(row.getByText('In use', { exact: true })).toBeVisible();
  },
  async prepareImage(page, { width }) {
    if (state === 'link-platfolio-proof' || (state === 'unlink-platfolio-review' && width === 390)) {
      await paintWorkspaceAtReferenceWidths(page);
    }
    await page.mouse.move(1, 1);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  },
  async before(page, context) {
    clearUnreadFixture();
    await before?.(page, context);
    showThreeUnread(participants[role], 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
  },
});
const panel = signInMethods;
const prove=async(page)=>{
  await panel(page).getByRole('button',{name:'Link Platfolio',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Verify your Platfolio sign-in'})).toBeFocused();
  await expect(page.getByRole('button',{name:'Continue with Platfolio'})).toBeEnabled();
  await expect(page.getByRole('link',{name:'Review ballot'})).not.toBeVisible();
};
const review=async(page)=>{
  await panel(page).getByRole('button',{name:'Unlink Platfolio',exact:true}).click();
  const detail=page.getByRole('button',{name:'Review details'});
  if(await detail.isVisible()) await detail.click();
  await expect(page.getByRole('heading',{name:'Remove Platfolio sign-in?'})).toBeFocused();
  await expect(page.getByText('You can sign in with your verified Teamseed account.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link',{name:'Review ballot'})).not.toBeVisible();
};
let priorSupplierVerification;
function restoreSupplierVerification() {
  if (!priorSupplierVerification) return;
  sql(`UPDATE verified_organization_roles SET verified_at='${priorSupplierVerification}'
    WHERE organization_id='org_fixture_supplier' AND participant_id='supplier-delegate';`);
  priorSupplierVerification = undefined;
}
add('last-sign-in-protected','supplier',async(page)=>{
  await page.getByRole('link',{name:'Review sign-in protection'}).click();
  await expect(page.getByRole('region',{name:'Memberships',exact:true})).toBeHidden();
  await expect(panel(page).getByText('Teamseed',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Platfolio is your only sign-in method'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Get help with account access'})).toHaveAttribute('href','/sign-in/recovery?linked=1');
  await expect(panel(page).getByRole('button',{name:'Unlink Platfolio',exact:true})).toHaveCount(0);
  const original=await (await page.request.get('/api/v1/me')).json();
  expect(original.sessionIdentityId).toBe(original.identities[0].id);
  await expect(panel(page).getByText('In use',{exact:true})).toBeVisible();
  await expect(panel(page).getByText('Avery Chen · Northline Systems', { exact: true })).toBeVisible();
  const csrf=await page.locator('input[name="csrf"]').inputValue();
  const denied=await page.request.post(`/api/v1/account/identity-links/${original.identities[0].id}/unlink`,{headers:{'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID()}});
  expect(denied.status()).toBe(409);
},{before(){
  priorSupplierVerification=sql("SELECT verified_at FROM verified_organization_roles WHERE organization_id='org_fixture_supplier' AND participant_id='supplier-delegate'");
  expect(priorSupplierVerification).toMatch(/^\d{4}-/);
  sql("UPDATE verified_organization_roles SET verified_at=clock_timestamp() WHERE organization_id='org_fixture_supplier' AND participant_id='supplier-delegate'");
},after:restoreSupplierVerification});
add('link-conflict','employee',async(page)=>{
  await expect(page.getByRole('status')).toContainText('This sign-in could not be linked.');
  await expect(page.getByRole('link',{name:'Get help with account access'})).toHaveAttribute('href','/sign-in/recovery?linked=1');
},{mobile:false,query:'?issue=link'});
add('link-platfolio','employee',async(page)=>{
  await expect(panel(page).getByRole('button',{name:'Link Platfolio'})).toBeVisible();
  await expect(page.getByRole('region',{name:'Memberships',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Notice preferences'})).toBeVisible();
},{mobile:false,width:1440});
add('link-platfolio-proof','employee',prove);
add('platfolio-link-complete','employee',async(page)=>{
  await linkSecondaryPlatfolio(page);
  await expect(panel(page).getByRole('button',{name:'Unlink Platfolio'})).toHaveCount(0);
  const data=await (await page.request.get('/api/v1/me')).json();
  expect(data.identities.map(({provider})=>provider).sort()).toEqual(['platfolio','teamseed']);
  expect(data.sessionIdentityId).toBe(data.identities.find(({provider})=>provider==='teamseed').id);
  expect(data.identities.find(({provider})=>provider==='platfolio').organizationLabel).toBeUndefined();
  sql(`INSERT INTO verified_organization_roles (organization_id,participant_id,evidence_ref,verified_at,verified_source)
    VALUES ('org_fixture_supplier','employee-author','account_visual_link_source',clock_timestamp(),'platfolio');`);
  await page.reload();
  await expect(panel(page).getByText('Avery Chen · Northline Systems', { exact: true })).toBeVisible();
});
add('unlink-platfolio-review','employee',review);
add('platfolio-unlinked','employee',async(page)=>{
  await review(page);
  await page.getByRole('button',{name:'Confirm unlink'}).click();
  await expect(page.getByRole('status')).toContainText('Platfolio sign-in removed');
  await expect(panel(page).getByText('Not linked',{exact:true})).toBeVisible();
  await expect(panel(page).locator('.method-available')).toHaveCSS('flex-wrap','nowrap');
  const data=await (await page.request.get('/api/v1/me')).json();
  expect(data.identities.map(({provider})=>provider)).toEqual(['teamseed']);
},{after(){sql("DELETE FROM verified_organization_roles WHERE evidence_ref='account_visual_link_source'");}});
add('platfolio-link-conflict','investor',async(page)=>{
  await prove(page);
  await page.getByRole('button',{name:'Continue with Platfolio'}).click();
  await expect(page).toHaveURL(/\/realms\/platfolio-local\//);
  await submitProvider(page,'customer');
  await expect(page.getByRole('heading',{name:'Platfolio couldn’t be linked'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Try linking again'})).toBeEnabled();
  await expect(page.getByRole('region',{name:'Memberships',exact:true})).toBeHidden();
  await expect(page.getByRole('heading',{name:'Identity recovery'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Verify Fractal Synapse'})).toBeVisible();
  const data=await (await page.request.get('/api/v1/me')).json();
  expect(data.identities.map(({provider})=>provider)).toEqual(['teamseed']);
  expect(data.identityRecoveries.some(({state,proofRequired})=>state==='proof_required'&&proofRequired)).toBe(true);
});
cases.push({state:'verified-source-organization',role:'customer',path:root,async check(page) {
  const project=process.env.TEAMSEED_AUDIT_PROJECT;
  expect(project).toMatch(/^teamseed-audit-\d+$/);
  expect(project).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  const original=sql("SELECT verified_at FROM verified_organization_roles WHERE organization_id='org_fixture_customer' AND participant_id='customer-delegate'");
  expect(original).toMatch(/^\d{4}-/);
  sql("UPDATE verified_organization_roles SET verified_at=clock_timestamp() WHERE organization_id='org_fixture_customer' AND participant_id='customer-delegate'");
  try {
    await page.reload();
    const data=await (await page.request.get('/api/v1/me')).json();
    expect(data.identities).toContainEqual(expect.objectContaining({id:data.sessionIdentityId,organizationLabel:'Pine Signal'}));
    await expect(panel(page).getByText(/Avery Chen · Pine Signal/)).toBeVisible();
  } finally {
    sql("UPDATE verified_organization_roles SET verified_at='"+
      original.replaceAll("'","''")+"' WHERE organization_id='org_fixture_customer' AND participant_id='customer-delegate'");
  }
}});
cases.push({state:'teamseed-link-error',role:'customer',path:root+'?issue=link',async check(page){
  await expect(panel(page).getByRole('heading',{name:'Teamseed couldn’t be linked'})).toBeVisible();
}});
const browser = await chromium.launch();
try {
  await withProfileNames(Object.fromEntries(Object.values(participants).map((id)=>[id,'Avery Chen'])), async () => {
    const author = await session(browser, 'employee');
    await withOverviewPreferences(author, () => verify({
      slug:'account',variant:'account-policy-final',desktopChromium:true,desktop:[1440,1098],mobileHeight:1299,cases,
    }));
  });
} finally {
  restoreSupplierVerification();
  sql("DELETE FROM verified_organization_roles WHERE evidence_ref='account_visual_link_source'");
  clearUnreadFixture();
  await browser.close();
}
