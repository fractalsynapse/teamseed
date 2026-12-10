import { expect } from '@playwright/test';
import { identityAdmin } from './provider-fixture.mts';
import { sql } from './invitation-fixture.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
const path='/work/admin/identity';
const refs='docs/mockups/work/admin/identity';
const mock=(d,m=d+'-mobile')=>({1440:`${refs}/${d}.png`,390:`${refs}/${m}.png`});
const verifiedAt = '2026-12-04T13:50:00.000Z';
const failedAt = '2026-12-04T16:35:00.000Z';
const capture = { prepareImage: paintWorkspaceAtReferenceWidths };
const issuer = new URL('/realms/platfolio-local', process.env.TEAMSEED_ACCEPTANCE_ISSUER).href;
const [client]=(await (await identityAdmin('/admin/realms/teamseed/clients?clientId=teamseed-web')).json());
const mapperPath=`/admin/realms/teamseed/clients/${client.id}/protocol-mappers/models`;
const mapper=(await (await identityAdmin(mapperPath)).json()).find(item=>item.name==='Verified sign-in provider');
const updateMapper=async (config)=>{
  expect((await identityAdmin(`${mapperPath}/${mapper.id}`,{method:'PUT',body:JSON.stringify({...mapper,config})})).status).toBe(204);
};
const connection=async page=>(await (await page.request.get('/api/v1/admin/identity-connections')).json()).items[0];

async function testBroker(page,outcome){
  return withReferenceTime(outcome === 'passed' ? verifiedAt : failedAt, async () => {
  await page.getByRole('link',{name:/^(Run )?test sign-in$/i}).click();
  await expect(page).toHaveURL(/\/realms\/platfolio-local\//);
  const name=page.getByLabel('Username or email',{exact:true});
  if(await name.isVisible()) await name.fill('supplier-delegate');
  else await expect(page.getByRole('textbox',{name:'',exact:true})).toHaveValue('supplier-delegate');
  await page.getByLabel('Password',{exact:true}).fill('local-platfolio-fixture');
  await page.getByRole('button',{name:'Sign In'}).click();
  await expect(page).toHaveURL(new RegExp(`${path}\\?test=${outcome}$`));
  });
}
async function verifyBroker(page){
  await testBroker(page,'passed');
  await page.getByRole('button',{name:'Verify connection',exact:true}).click();
  await expect(page.getByText('Verified',{exact:true})).toBeVisible();
  expect(await connection(page)).toMatchObject({ state: 'verified', checkedAt: verifiedAt, issuer });
}
const before=()=>{
  sql(`UPDATE identity_connections SET state='configured', checked_at=NULL, check_succeeded=NULL, check_revision=NULL,
    enabled=TRUE, issuer='${issuer}' WHERE id='connection_platfolio'`);
};
sql("UPDATE identity_recovery_cases SET workspace_id='visual_identity_other_workspace';");
showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
await withProfileNames({ 'governance-operator': 'Jordan Rivera' }, async () => {
try {
  await verify({slug:'admin-identity',variant:'catalog',desktopChromium:true,partialRaster:false,desktop:[1440,1150],mobileHeight:1450,cases:[
    {state:'test-sign-in',role:'operator',path,mockup:mock('test-sign-in'),...capture,before,async check(page){
      await expect(page.getByText('Awaiting test',{exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Run test sign-in'})).toHaveAttribute('href','/sign-in?provider=platfolio&test-connection=connection_platfolio');
    },async after(page){await verifyBroker(page);}},
    {state:'default',role:'operator',path,mockup:mock('index','mobile'),...capture,async check(page){
      await expect(page.getByText('Available at sign-in',{exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Disable connection'})).toBeVisible();
      await expect(page.getByRole('link',{name:'Sign-in options', exact:true})).toHaveAttribute('href', path + '?view=sign-in');
    }},
    {state:'edit-connection-unprovisioned',role:'operator',path,async check(page){
      await page.getByRole('link',{name:'Edit settings'}).click();
      await expect(page.getByRole('heading',{name:'Edit Platfolio connection'})).toBeVisible();
      await expect(page.getByText('No editable HTTPS broker configuration is provisioned',{exact:false})).toBeVisible();
      await expect(page.getByRole('button',{name:'Save configuration'})).toHaveCount(0);
    }},
    {state:'disable-connection',role:'operator',path,mockup:mock('disable-connection'),...capture,async check(page){
      await page.getByRole('link',{name:'Disable connection'}).click();
      await expect(page.getByRole('heading',{name:'Disable Platfolio sign-in?'})).toBeVisible();
      await expect(page.getByRole('link',{name:'Cancel'})).toHaveAttribute('href',path);
    },async after(page){
      const prior=await connection(page);
      await page.getByLabel('Reason',{exact:true}).fill('Verify the local account fallback.');
      const written=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/disable'));
      await page.getByRole('button',{name:'Disable Platfolio sign-in'}).click();
      const response=await written;
      expect(response.status()).toBe(200);
      expect(response.request().postDataJSON().expectedRevision).toBe(prior.revision);
      await expect(page.getByRole('heading',{name:'Platfolio sign-in disabled'})).toBeVisible();
    }},
    {state:'broker-disabled',role:'operator',path,mockup:mock('broker-disabled'),...capture,async check(page){
      await expect(page.getByText('Disabled',{exact:true})).toBeVisible();
      await expect(page.getByRole('heading',{name:'Bundled Keycloak'})).toBeVisible();
      expect(await connection(page)).toMatchObject({ state: 'disabled', checkedAt: verifiedAt });
      const context=await page.context().browser().newContext();
      try {
        const visitor=await context.newPage();
        await visitor.goto(new URL('/sign-in',page.url()).href);
        await expect(visitor.getByRole('link',{name:'Continue with Platfolio'})).toHaveCount(0);
        await expect(visitor.getByRole('link',{name:'Use your Teamseed account'})).toBeVisible();
      } finally {await context.close();}
    },async after(page){ await verifyBroker(page); }},
    {state:'broker-test-failed',role:'operator',path,mockup:mock('broker-test-failed'),...capture,async check(page){
      await updateMapper({...mapper.config,'user.session.note':'disposable_missing_provider_proof'});
      try {await testBroker(page,'failed');}
      finally {await updateMapper(mapper.config);}
      await expect(page.getByRole('heading',{name:'Broker test sign-in failed'})).toBeVisible();
      await expect(page.getByText('Test failed',{exact:true})).toBeVisible();
      expect(await connection(page)).toMatchObject({ state: 'failed', checkedAt: failedAt });
    },async after(page){await verifyBroker(page);}},
    {state:'unauthorized',role:'employee',path,status:404,async check(page){
      await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
    }},
  ]});
} finally {await updateMapper(mapper.config);}
});
