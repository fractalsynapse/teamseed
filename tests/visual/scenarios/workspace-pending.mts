import { sql } from '../db.mts';
import { expect } from '@playwright/test';
import { verify } from './screen.mts';
import { withProfileNames } from '../profile-names.ts';
const context=process.env.TEAMSEED_AUDIT_PROJECT;
expect(context).toMatch(/^teamseed-audit-\d+$/);
expect(context).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
expect(context).toBe(process.env.COMPOSE_PROJECT_NAME);
const productionFixture=sql("SELECT row_to_json(a) FROM platfolio_account_checks a WHERE participant_id='platfolio-observer';");
expect(productionFixture).toContain('platfolio-observer');
const encoded=Buffer.from(productionFixture).toString('base64');
sql("UPDATE platfolio_account_checks SET verified_at=NULL, sync_state='syncing' WHERE participant_id='platfolio-observer';");
try{
  await withProfileNames({'platfolio-observer':'Rowan Vale'},()=>verify({slug:'workspace',variant:'membership-pending',desktopChromium:true,desktop:[1440,868],mobileHeight:780,cases:[{state:'membership-pending',role:'observer',path:'/work',viewportCapture:true,
    mockup:{1440:'docs/mockups/work/membership-pending.png',390:'docs/mockups/work/membership-pending-mobile.png'},async check(page){
      await expect(page.getByRole('heading',{level:1,name:'Home'})).toBeVisible();
      await expect(page.getByRole('link',{name:'Account for Rowan Vale'})).toHaveAttribute('href','/work/account');
      const account=await page.request.get('/api/v1/me');
      expect(account.status()).toBe(200);
      expect(await account.json()).toMatchObject({participantId:'platfolio-observer',displayName:'Rowan Vale'});
      await expect(page.getByRole('region',{name:'Waiting for your Platfolio activity'})).toContainText('Membership will appear after your first activity sync.');
      await expect(page.getByRole('link',{name:'Check membership status'})).toHaveAttribute('href','/work/account/membership');
      await expect(page.getByRole('link',{name:'Export',exact:true})).toHaveCount(0);
      await expect(page.getByRole('region',{name:'Your drafts'})).toHaveCount(0);
    },async after(page,{width}) {
      if(width===390) {
        const menu=page.getByRole('button',{name:'Menu'});
        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded','true');
        await expect(page.getByRole('navigation',{name:'Workspace',exact:true}).getByRole('link',{name:'Home'})).toBeVisible();
        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded','false');
      }
      await page.getByRole('link',{name:'Check membership status'}).click();
      await expect(page).toHaveURL(/\/work\/account\/membership$/);
    }
  }]}));
}finally{
  sql(`UPDATE platfolio_account_checks a SET verified_at=old.verified_at, sync_state=old.sync_state
    FROM jsonb_populate_record(NULL::platfolio_account_checks,convert_from(decode('${encoded}','base64'),'UTF8')::jsonb) old
    WHERE a.participant_id=old.participant_id AND a.workspace_id=old.workspace_id;`);
}
