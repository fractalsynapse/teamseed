import { chromium, expect } from '@playwright/test';
import { membershipDate } from '../../../packages/ui/src/work/membership-labels.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { expectViewportContent, verify } from './screen.mts';
import { sql, withInvitationTime } from './invitation-fixture.mts';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { clearNorthlineCustomer, customerHolding, stageNorthlineCustomer } from './account-membership-fixtures.mts';

const mode=process.argv[2]??'fixtures';
const path='/work/account/membership';
const folder='docs/mockups/work/account/membership';
function state(name,role,check,mobile=true,query=''){
  const desktop=name==='default'?'index':name;
  const small=name==='default'?'mobile':name+'-mobile';
  return {state:name,role,path:path+query,viewportCapture:true,mockup:{1440:`${folder}/${desktop}.png`,...(mobile?{390:`${folder}/${small}.png`}:{})},async check(page){
    await expect(page.getByRole('navigation',{name:'Account'}).getByRole('link',{name:'Membership',exact:true})).toHaveAttribute('aria-current','page');
    const invitations = page.getByRole('link',{name:'View investor invitations'});
    await expect(invitations).toHaveAttribute('href','/work/account/invitations');
    if (this.mockup?.[page.viewportSize().width]) await expectViewportContent(page, invitations);
    await check(page);
  }};
}
const has=(page,name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
const text=(page,name)=>expect(page.getByText(name,{exact:true})).toBeVisible();
const stageNoticeCount = (participant) => showThreeUnread(participant, 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
const profiles = { 'platfolio-observer': 'Rowan Vale', 'investor-applicant': 'Maya Ortiz',
  'supplier-delegate': 'Avery Chen', 'employee-author': 'Avery Chen' };
const variants = (variant, ...cases) => withProfileNames(profiles, () => verify({ slug: 'membership-request', variant,
  desktopChromium: true, desktop: [1440, 1200], mobileHeight: 1700, cases }));
if(mode==='fixtures'){
  const priorSupplierActivity = Buffer.from(sql(`SELECT row_to_json(activity) FROM
    (SELECT sync_state, checked_at, snapshot FROM platfolio_membership_activity WHERE membership_id='mem_fixture_supplier') activity`)).toString('base64');
  stageNoticeCount('employee-author');
  stageNoticeCount('supplier-delegate');
  try {
    sql(`UPDATE platfolio_membership_activity SET snapshot=jsonb_set(snapshot,'{level,label}','"Level 2"')
      WHERE membership_id='mem_fixture_supplier';`);
    await variants('source-fixtures',
      state('platfolio-not-linked','employee',async(page)=>{await has(page,'See your Platfolio membership');await expect(page.getByRole('link',{name:'Link Platfolio'})).toHaveAttribute('href','/work/account#sign-in-methods');},false),
      state('activity-checked','observer',async(page)=>{
        await has(page,'Platfolio membership check');await text(page,'Activity checked');await text(page,'No qualifying activity yet');
        await expect(page.getByRole('link', { name: 'Explore Platfolio' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'View investor invitations' })).toHaveAttribute('href', '/work/account/invitations');
        await expect(page.locator('time')).toHaveAttribute('datetime', '2026-12-04T14:10:00.000Z');
      }),
      state('activity-sync-delayed','supplier',async(page)=>{
        await has(page,'Platfolio activity is delayed');await text(page,'Awaiting sync');await text(page,'$6,120');
        const snapshot = page.getByRole('region', { name: 'Last verified activity' });
        await expect(snapshot).toContainText('Your Platfolio sign-in is connected.');
        await expect(page.locator('main a[href*="/ballots/"]')).toHaveCount(0);
        await expect(snapshot.getByText('Public contributions', { exact: true })).toBeVisible();
        await expect(snapshot.locator('time').first()).toHaveAttribute('datetime', '2026-12-04T14:10:00.000Z');
      }),
    );
    const snapshot=sql("SELECT align.sync_state||'|'||align.verified_at::text FROM platfolio_account_checks align WHERE participant_id='platfolio-observer';");
    expect(snapshot).toMatch(/^current\|/);
    const original=Buffer.from(snapshot.split('|')[1]).toString('base64');
    sql("UPDATE platfolio_account_checks SET verified_at=NULL,sync_state='syncing' WHERE participant_id='platfolio-observer';");
    try{
      await variants('first-sync',state('first-activity-sync','observer',async(page)=>{
        await has(page,'Your Platfolio account is connected');await text(page,'Waiting for first sync');
        await expect(page.getByRole('banner').locator('summary[aria-label="Export"]')).toHaveCount(0);
      }));
    }finally{
      sql(`UPDATE platfolio_account_checks SET verified_at=convert_from(decode('${original}','base64'),'UTF8')::timestamptz,sync_state='current' WHERE participant_id='platfolio-observer';`);
    }

    const revoked=sql("SELECT revoked_at::text FROM participant_identities WHERE participant_id='employee-author' AND provider='platfolio';");
    if(revoked) sql("UPDATE participant_identities SET revoked_at=NULL WHERE participant_id='employee-author' AND provider='platfolio';");
    else sql(`INSERT INTO participant_identities(id,participant_id,provider,issuer,subject)
      VALUES('parity_membership_employee','employee-author','platfolio','https://parity.invalid','parity_membership_employee');`);
    try{
      await variants('active-employee-sync',state('platfolio-syncing','employee',async(page)=>{
        await has(page,'Platfolio activity');await text(page,'Syncing');
        await expect(page.getByRole('banner').locator('summary[aria-label="Export"]')).toBeVisible();
        await expect(page.getByRole('link',{name:'Open employee chamber'})).toBeVisible();
      },false));
      stageNorthlineCustomer();
      sql(`BEGIN;
        INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason)
          SELECT 'parity_capacity_supplier',id,organization_id,'employee-author','governance-operator','Local visual state' FROM memberships WHERE id='mem_fixture_supplier';
        UPDATE platfolio_membership_activity SET sync_state='current',checked_at=as_of WHERE membership_id='mem_fixture_supplier';
        COMMIT;`);
      const memberships=async(page)=>{
        for(const title of ['Customer','Supplier','Employee']) await has(page,title);
        await expect(page.getByText('Authorized representative',{exact:true})).toHaveCount(2);
        await expect(page.getByRole('listitem').filter({has:page.getByRole('heading',{name:'Employee',exact:true})}))
          .toContainText('Individual membership');
        for(const chamber of ['customer','supplier','employee']) await expect(page.getByRole('link',{name:`Open ${chamber} chamber`})).toBeVisible();
        for(const amount of ['$2,450','$6,120']) await text(page,amount);
        const response = await page.request.get('/api/v1/me');
        expect(response.status()).toBe(200);
        const account = await response.json();
        for (const [id, label] of [[customerHolding, 'Level 1'], ['mem_fixture_supplier', 'Level 2']]) {
          expect(account.memberships).toContainEqual(expect.objectContaining({ id, organizationName: 'Northline Systems',
            activity: expect.objectContaining({ level: expect.objectContaining({ label }) }) }));
        }
      };
      await variants('multi-capacity',state('default','employee',memberships),state('organization-capacities','employee',memberships));
      sql(`INSERT INTO memberships(id,workspace_id,participant_id,class,state,source,effective_at)
        SELECT 'parity_investor_employee',workspace_id,participant_id,'investor','active','investor_admission',now() FROM memberships WHERE id='mem_fixture_employee';`);
      await variants('multi-investor',state('investor-active','employee',async(page)=>{await memberships(page);await has(page,'Investor');}));
      sql("UPDATE membership_representations SET revoked_at=clock_timestamp() WHERE id='parity_capacity_supplier';");
      const representation = state('representation-changed','employee',async(page)=>{
        await has(page,'Customer');await has(page,'Employee');
        await expect(page.getByRole('link',{name:'Open supplier chamber'})).toHaveCount(0);
        const response=await page.request.get('/api/v1/me'); expect(response.ok()).toBe(true);
        const {memberships,membershipAffiliations,membershipParticipation}=await response.json();
        expect(memberships.some(({class:chamber})=>chamber==='supplier')).toBe(false);
        expect(membershipParticipation).toContainEqual({membershipId:customerHolding,capacity:'authorized_representative'});
        expect(membershipAffiliations).toContainEqual({membershipId:'mem_fixture_supplier',organizationName:'Northline Systems',class:'supplier',representationEndedAt:expect.any(String)});
        await has(page,'Supplier representation changed');
        const affiliations = page.getByRole('region',{name:'Organization affiliations'});
        await expect(affiliations.getByText('Northline Systems',{exact:true})).toBeVisible();
        await expect(affiliations.getByText('Affiliation only',{exact:true})).toBeVisible();
      });
      await variants('representation-access', { ...representation, mockup: undefined });
    }finally{
      sql(`BEGIN;
        DELETE FROM membership_representations WHERE id LIKE 'parity_capacity_%';
        DELETE FROM participant_identities WHERE id='parity_membership_employee';
        DELETE FROM memberships WHERE id='parity_investor_employee';
        COMMIT;`);
      clearNorthlineCustomer();
      if(revoked) {
        const recorded=Buffer.from(revoked).toString('base64');
        sql(`UPDATE participant_identities SET revoked_at=convert_from(decode('${recorded}','base64'),'UTF8')::timestamptz WHERE participant_id='employee-author' AND provider='platfolio';`);
      }
    }
  } finally {
    sql(`UPDATE platfolio_membership_activity AS activity
      SET sync_state=saved.sync_state,checked_at=saved.checked_at,snapshot=saved.snapshot
      FROM jsonb_to_record(convert_from(decode('${priorSupplierActivity}','base64'),'UTF8')::jsonb)
        AS saved(sync_state text,checked_at timestamptz,snapshot jsonb)
      WHERE activity.membership_id='mem_fixture_supplier';`);
    clearUnreadFixture();
  }
}else if(mode==='admission'){
  sql(`BEGIN; DELETE FROM membership_invitations WHERE id='inv_parity_2';
    DELETE FROM memberships WHERE id='parity_invitation_membership';
    DELETE FROM membership_organizations WHERE id='parity_invitation_org'; COMMIT;`);
  const browser=await chromium.launch();
  try{
    const baseURL=process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
    const applicant=await browser.newPage({baseURL});
    await withInvitationTime(async () => {
      await signIn(applicant,'/work/account/invitations/inv_parity_1','applicant');
      const acceptance = applicant.getByRole('button',{name:'Accept invitation'});
      await expect(acceptance).toBeVisible();
      const accepted=applicant.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/v1/account/invitations/inv_parity_1/accept'));
      await acceptance.click();
      expect((await accepted).status()).toBe(200);
      await expect(applicant.getByRole('heading',{name:'Invitation accepted'})).toBeVisible();
    });
    const session=await applicant.request.get('/api/v1/me');
    expect(session.status()).toBe(200);
    const {memberships}=await session.json();
    const membership=memberships.find(({class:kind})=>kind==='investor');
    expect(membership?.state).toBe('pending');
    expect(membership.id).toMatch(/^[a-z0-9_-]+$/);
    sql(`UPDATE memberships SET pending_since='2026-11-30T17:00:00Z' WHERE id='${membership.id}';`);
    await variants('admission-pending',state('investor-admission-pending','applicant',async(page)=>{
      await has(page,'Invitation accepted');await has(page,'Investor');await text(page,'Pending admission');
      await text(page,'Nov 30, 2026');
      await expect(page.getByRole('link',{name:'Export',exact:true})).toHaveCount(0);
    },true,'?accepted=1'));
    const operator=await browser.newPage({baseURL});
    await signIn(operator,'/work/account','operator');
    const csrf=await operator.locator('input[name="csrf"]').inputValue();
    async function decide(decision,expectedRevision){
      const response=await operator.request.post(`/api/v1/admin/memberships/${membership.id}/decision`,{headers:{'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID()},
        data:{decision,expectedRevision,reason:'Private operator evidence for the disposable audit.',memberSummary:`Recorded investor outcome: ${decision}.`}});
      expect(response.status()).toBe(200);
      return response.json();
    }
    const active=await decide('admit',membership.revision);
    sql(`UPDATE memberships SET effective_at='2026-12-04T17:00:00Z' WHERE id='${membership.id}';`);
    const admitted=await (await applicant.request.get('/api/v1/me')).json();
    const prior=admitted.membershipOutcomeLinks.find(({membershipId})=>membershipId===membership.id);
    expect(prior?.outcomeId).toBeTruthy();
    stageNoticeCount('investor-applicant');
    try {
      await variants('admission-active',state('investor-admission-active','applicant',async(page)=>{
        await has(page,'Investor membership is active');await expect(page.getByRole('link',{name:'Open Investor chamber'}).first()).toHaveAttribute('href','/work/governance/chambers/chamber_investor');
        await text(page,'Active');
        await text(page,'Dec 4, 2026');
        await expect(page.getByRole('link', { name: 'Read admission decision' })).toHaveAttribute('href', prior.path);
      }));
    } finally {
      clearUnreadFixture();
    }
    const revoked = await decide('revoke',active.revision);
    expect(revoked).toMatchObject({id:membership.id,state:'revoked'});
    const recordedAt = '2026-12-10T17:00:00.000Z';
    sql(`BEGIN;
      UPDATE memberships SET updated_at='${recordedAt}' WHERE id='${membership.id}' AND state='revoked';
      UPDATE membership_decisions SET recorded_at='${recordedAt}' WHERE membership_id='${membership.id}' AND revision=${revoked.revision};
      COMMIT;`);
    const revokedState = state('investor-admission-revoked','applicant',async(page)=>{
      await has(page,'Investor membership revoked');await text(page,'Revoked');
      await expect(page.locator('time')).toHaveAttribute('datetime', recordedAt);
      await expect(page.locator('time')).toHaveText(membershipDate(recordedAt));
      await expect(page.getByRole('link',{name:'Open investor chamber'})).toHaveCount(0);
      await expect(page.getByRole('link',{name:'Export',exact:true})).toHaveCount(0);
      const latest=(await (await page.request.get('/api/v1/me')).json()).membershipOutcomeLinks.find(({membershipId})=>membershipId===membership.id);
      expect(latest.outcomeId).not.toBe(prior.outcomeId);
      await expect(page.getByRole('link',{name:'Read the decision'})).toHaveAttribute('href',latest.path);
      const endpoint=(item)=>`/api/v1/account/memberships/${membership.id}/outcomes/${item.outcomeId}`;
      const earlier=await page.request.get(endpoint(prior));
      expect(earlier.status()).toBe(200);
      expect(await earlier.json()).toMatchObject({decision:'admit',memberSummary:'Recorded investor outcome: admit.'});
      const current=await page.request.get(endpoint(latest));
      expect(current.status()).toBe(200);
      const content=await current.json();
      expect(content).toMatchObject({decision:'revoke',recordedAt,memberSummary:'Recorded investor outcome: revoke.'});
      expect(JSON.stringify(content)).not.toContain('Private operator evidence');
      expect((await operator.request.get(endpoint(latest))).status()).toBe(404);
    });
    await variants('admission-revoked', revokedState);
    await verify({slug:'membership-request',variant:'approved-014-outcome-reader',cases:[{
      state:'exact-outcome',role:'applicant',path:prior.path,async check(page) {
        await has(page,'Investor membership decision');
        await text(page,'Recorded investor outcome: admit.');
        await expect(page.getByRole('link',{name:'Back to membership'})).toHaveAttribute('href',path);
      }
    }]});
  }finally{
    await browser.close();
  }
}
