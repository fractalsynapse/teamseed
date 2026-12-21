import { artifacts } from '../session.mts';
import { chromium,expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { session } from './governance-fixture.mts';
import { expectViewportContent, paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { showThreeUnread, clearUnreadFixture } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { sql } from '../db.mts';
const {viewOnly}=JSON.parse(await readFile(new URL('ballot-page-fixtures-approved-014.json', artifacts('./')),'utf8'));
const browser=await chromium.launch();
try {
  const operator=await session(browser,'operator');
  const observer=await session(browser,'observer');
  const participant=(await observer.read('getSession')).participantId;
  expect(participant).toMatch(/^[a-zA-Z0-9_-]+$/);
  sql(`INSERT INTO workspace_participants (id, workspace_id, display_name)
    SELECT '${participant}', workspace_id, 'Robin Shah' FROM installation_workspace ON CONFLICT (id) DO NOTHING;
    INSERT INTO verified_organization_roles(organization_id,participant_id,evidence_ref,verified_at,verified_source)
    VALUES ('org_fixture_supplier','${participant}','parity_late_representative','2026-12-04T16:45:00Z','platfolio') ON CONFLICT DO NOTHING`);
  const records=await operator.read('listRepresentations',{},new URLSearchParams({membershipId:'mem_fixture_supplier'}));
  const prior=records.items.find(item=>item.participantId===participant&&item.state==='active');
  const grant=prior??await operator.write('createRepresentation',{membershipId:'mem_fixture_supplier',participantId:participant,reason:'Authorize a representative after the ballot has opened.'},{},201);
  try{
    if(!prior) sql(`UPDATE membership_representations SET created_at='2026-12-04T16:45:00Z' WHERE id='${grant.id}'`);
    await withReferenceTime('2026-12-04T17:00:00Z',async()=>{
      const details=await observer.read('getBallot',{ballotId:viewOnly.id});
      expect(details.postOpeningRepresentations).toEqual([{membershipId:'mem_fixture_supplier',class:'supplier',chamberName:'Supplier chamber',
        organizationName:'Northline Systems',grantedAt:new Date(sql(`SELECT created_at::text FROM membership_representations WHERE id='${grant.id}'`)).toISOString()}]);
      expect(details.slots).toEqual([]);
      expect((await operator.read('getBallot',{ballotId:viewOnly.id})).postOpeningRepresentations).toEqual([]);
      const refs='docs/mockups/work/governance/ballots/ballot_supplier_onboarding_v4/new-representative-ballot';
      showThreeUnread(participant,'doc_supplier_onboarding','ver_supplier_onboarding_3');
      await withProfileNames({[participant]:'Robin Shah'},()=>verify({slug:'ballot',variant:'approved-014-late-representative',
        desktopChromium:true,desktop:[1440,2600],mobileHeight:3500,cases:[{state:'new-representative-ballot',role:'observer',path:viewOnly.path,
        mockup:{1440:refs+'.png',390:refs+'-mobile.png'},viewportCapture:true,prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
          await expect(page.getByRole('heading',{name:'You can read this ballot'})).toBeVisible();
          await expect(page.getByRole('button',{name:'Cast vote'})).toHaveCount(0);
          await expect(page.getByRole('region',{name:'Representation granted after opening'})).toContainText('Northline Systems');
          await expect(page.getByRole('link',{name:'View your current memberships'})).toBeVisible();
          await expectViewportContent(page,page.locator('.ballot-content'));
        }}]}));
    });
  }finally{
    clearUnreadFixture();
    if(!prior) await operator.write('revokeRepresentation',{expectedRevision:grant.revision,reason:'Close the local ballot verification scenario.'},{representationId:grant.id});
  }
}finally{await browser.close();}
