import { expect } from '@playwright/test';
import { verify } from './screen.mjs';
import { websiteVisualOrigin } from '../session.mjs';
const corporateOrigin=websiteVisualOrigin() ?? '';
const root='/sign-in/recovery';
const folder='docs/mockups/sign-in/recovery';
const linked=process.argv[3]==='linked';
await verify({slug:'account-recovery',desktopChromium:linked,desktop:[1280,750],mobileHeight:690,cases:linked?[
  {state:'linked-accounts',path:`${root}?linked=1&continue=%2Fwork%2Fknowledge`,warmDesktop:true,mockup:{1280:`${folder}/linked-accounts.png`,390:`${folder}/linked-accounts-mobile.png`},async check(page){
    await expect(page.getByRole('heading',{name:'Recover access to a linked account'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Back to sign in'})).toHaveAttribute('href','/sign-in?continue=%2Fwork%2Fknowledge');
    await expect(page.getByRole('link',{name:'Contact Fractal Synapse'})).toHaveAttribute('href',`${corporateOrigin}/get-involved?topic=account_access#contact`);
    await expect(page.getByRole('link',{name:'Reset a password instead'})).toHaveAttribute('href',`${root}?continue=%2Fwork%2Fknowledge`);
  }},
]:[
  {state:'default',path:root,mockup:{1280:`${folder}/index.png`},async check(page){
    await expect(page.getByRole('heading',{name:'Recover sign-in',level:1})).toBeVisible();
    await expect(page.getByRole('link',{name:'Back to sign-in options'})).toHaveAttribute('href','/sign-in');
    await expect(page.getByRole('link',{name:'Recover a Teamseed account'})).toHaveAttribute('href',/\/realms\/teamseed\/login-actions\/reset-credentials\?client_id=teamseed-web$/);
    await expect(page.getByRole('link',{name:'Go to Platfolio recovery'})).toHaveAttribute('href','/sign-in?provider=platfolio');
    await expect(page.getByRole('link',{name:'Recover a linked account'})).toHaveAttribute('href',`${root}?linked=1`);
  }},
]});
