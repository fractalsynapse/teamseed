import { expect } from '@playwright/test';
import { verify } from './screen.mjs';
import { addUser, removeUsers, mailActionLink, signIntoProvider } from './provider-fixture.mjs';
const key='provider-required-action';
const folder='docs/mockups/realms/teamseed/login-actions/required-action';
const fields=async(page, name)=>{
  await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
  await expect(page.getByLabel('New password',{exact:true})).toHaveAttribute('type','password');
  await expect(page.getByLabel('Confirm new password',{exact:true})).toHaveAttribute('type','password');
  await expect(page.getByRole('button',{name:'Save password'})).toBeVisible();
};
const after=async(page)=>{
  const reveal=page.getByRole('button',{name:'Show password'}).first();
  await reveal.click();
  await expect(page.getByLabel('New password',{exact:true})).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'Hide password'}).click();
  await expect(page.getByLabel('New password',{exact:true})).toHaveAttribute('type','password');
};
try{
  const first=await addUser('teamseed',{nickname:'first-password',requiredActions:['UPDATE_PASSWORD']});
  const update=await addUser('teamseed',{nickname:'reset-password'});
  await verify({slug:key,desktopChromium:true,desktop:[1280,750],mobileHeight:714,cases:[
    {state:'first-password',path:'/sign-in?provider=teamseed',isolated:true,mockup:{1280:`${folder}/first-password.png`},async check(page){
      await signIntoProvider(page,first);
      await fields(page,'Set your Teamseed password');
    },after},
    {state:'update-password',path:'/sign-in/recovery',isolated:true,mockup:{1280:`${folder}/update-password.png`},async check(page){
      await page.getByRole('link',{name:'Recover a Teamseed account'}).click();
      await page.getByRole('textbox',{name:'Email address',exact:true}).fill(update.email);
      const issued=Date.now()-1000;
      await page.getByRole('button',{name:'Send reset link'}).click();
      await expect(page.getByRole('heading',{name:'Check your email'})).toBeVisible();
      const link=await mailActionLink(update.email,/reset password/i,issued);
      await page.goto(link.href);
      await fields(page,'Choose a new password');
    },after},
  ]});
}finally{await removeUsers();}
