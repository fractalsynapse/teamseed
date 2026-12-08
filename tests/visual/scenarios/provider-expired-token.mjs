import { expect } from '@playwright/test';
import { verify } from './screen.mjs';
import { addUser, removeUsers, mailActionLink, identityAdmin } from './provider-fixture.mjs';
import { requirePhaseOneCaptures, riverbendProfile, riverbendProviderPair } from './phase-1-references.mjs';
try {
  const account=await addUser('teamseed',{nickname:'expired-reset'});
  expect((await identityAdmin(`${account.path}/execute-actions-email?lifespan=-60`,{method:'PUT',body:JSON.stringify(['UPDATE_PASSWORD'])})).status).toBe(204);
  const link=await mailActionLink(account.email,/update your account|update account/i);
  const captures=await verify({slug:'provider-expired-token',desktopChromium:!riverbendProfile,desktopContext:true,
    ...(riverbendProfile&&{variant:'riverbend-bundled'}),desktop:[1280,750],mobileHeight:riverbendProfile?750:714,cases:[{
    state:'expired',status:400,path:link.href,reportPath:link.pathname,mockup:riverbendProfile?riverbendProviderPair('reset-expired'):{1280:'docs/mockups/realms/teamseed/login-actions/action-token/expired.png'},async check(page){
      await expect(page.getByRole('heading',{name:'Reset link expired'})).toBeVisible();
      await expect(page.getByText('This password reset link is no longer valid. Request a fresh link for your Teamseed account.')).toBeVisible();
      await expect(page.getByRole('link',{name:'Back to Teamseed sign-in'})).toHaveAttribute('href',/\/sign-in$/);
    },async after(page){
      await page.getByRole('link',{name:'Request a new link'}).click();
      await expect(page.getByRole('heading',{name:'Reset your password'})).toBeVisible();
      expect((await page.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(false);
    },
  }]});
  if(riverbendProfile) requirePhaseOneCaptures('provider-expired-token', captures);
}finally{await removeUsers();}
