import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { verify } from './screen.mts';
import { addUser, removeUsers, identityAdmin, signIntoProvider } from './provider-fixture.mts';
const upstreamProfile='/admin/realms/platfolio-local/users/profile';
const directory='docs/mockups/realms/teamseed/login-actions/first-broker-login';
const isFirstBroker=(page)=>expect(page).toHaveURL(/\/realms\/teamseed\/login-actions\/first-broker-login/);
const getProfile=async()=>{
  const response=await identityAdmin(upstreamProfile);
  expect(response.status).toBe(200);
  return response.json();
};
const setProfile=async(value)=>expect((await identityAdmin(upstreamProfile,{method:'PUT',body:JSON.stringify(value)})).ok).toBe(true);
try {
  const email=`broker-audit-${randomUUID().slice(0,8)}@example.invalid`;
  await addUser('teamseed',{nickname:'existing-link-account',email});
  const linked=await addUser('platfolio-local',{nickname:'local-broker-link',email});
  const incomplete = new Map();
  for (const [width, email] of [[1280, 'rowan@example.com'], [390, 'rowan-mobile@example.com']]) {
    incomplete.set(width, await addUser('platfolio-local', {
      nickname: 'local-broker-details', firstName: 'Rowan', lastName: '', email,
    }));
  }
  await verify({slug:'provider-first-broker-login',desktopChromium:true,desktop:[1280,750],mobileHeight:714,cases:[
    {state:'link-account',path:'/sign-in?provider=platfolio',isolated:true,mockup:{1280:`${directory}/link-account.png`},async check(page){
      await signIntoProvider(page,linked);
      await expect(page.getByRole('heading',{name:'Link your Teamseed account'})).toBeVisible();
      await isFirstBroker(page);
      await expect(page.getByText('Verify your existing Teamseed account before linking it to Platfolio.')).toBeVisible();
      await expect(page.getByRole('button',{name:'Verify Teamseed account'})).toBeVisible();
      expect((await page.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(false);
    },async after(page){
      await page.getByRole('button',{name:'Verify Teamseed account'}).click();
      await isFirstBroker(page);
      expect((await page.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(false);
    }},
    {state:'review-profile',path:'/sign-in?provider=platfolio',isolated:true,mockup:{1280:`${directory}/review-profile.png`},async check(page,{width}){
      const profileUser = incomplete.get(width);
      const profile=await getProfile();
      const fixture=structuredClone(profile);
      const last=fixture.attributes.find(({name})=>name==='lastName');
      // Permit a partial upstream profile so Teamseed can request the missing name.
      delete last.required;
      await setProfile(fixture);
      try {
        await signIntoProvider(page,profileUser);
        await expect(page.getByRole('heading',{name:'Confirm your details'})).toBeVisible();
        await isFirstBroker(page);
        await expect(page.getByLabel('First name')).toHaveValue('Rowan');
        await expect(page.getByLabel('Last name')).toHaveValue('');
        await expect(page.getByLabel('Email')).toHaveValue(profileUser.email);
        await expect(page.getByLabel('Email')).not.toBeEditable();
        await expect(page.getByLabel('Last name')).toBeEditable();
        await expect(page.getByRole('button',{name:'Save and continue'})).toBeVisible();
      }finally{await setProfile(profile);}
    },async after(page,{width}){
      const { email } = incomplete.get(width);
      await page.getByLabel('Last name').fill('Taylor');
      await page.getByRole('button',{name:'Save and continue'}).click();
      await expect(page).not.toHaveURL(/\/login-actions\/first-broker-login/);
      const users=await identityAdmin(`/admin/realms/teamseed/users?email=${encodeURIComponent(email)}&exact=true`);
      expect(users.status).toBe(200);
      expect(await users.json()).toEqual([expect.objectContaining({
        firstName:'Rowan', lastName:'Taylor', email, emailVerified:true,
      })]);
    }},
  ]});
}finally{await removeUsers();}
