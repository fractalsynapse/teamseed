import { sql } from '../db.mts';
import { expect } from '@playwright/test';
import { verify } from './screen.mts';
import { websiteVisualOrigin } from '../session.mts';
const corporateOrigin=websiteVisualOrigin() ?? '';
const project=process.env.TEAMSEED_AUDIT_PROJECT;
const unavailable=process.argv[4]==='unavailable';
expect(project).toMatch(/^teamseed-audit-\d+$/);
expect(project).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
expect(project).toBe(process.env.COMPOSE_PROJECT_NAME);
const file=(name)=>`docs/mockups/sign-in/${name}.png`;
const original=unavailable?sql("SELECT enabled::text FROM identity_connections WHERE id='connection_platfolio'"):null;
if(unavailable) { expect(original).toBe('true'); sql("UPDATE identity_connections SET enabled=FALSE WHERE id='connection_platfolio'"); }
try{
await verify({slug:'sign-in',desktopChromium:true,desktop:[1280,750],mobileHeight:690,cases:unavailable?[{
  state:'platfolio-unavailable',path:'/sign-in?provider=platfolio&continue=%2Fwork%2Fknowledge',warmDesktop:true,mockup:{1280:file('platfolio-unavailable'),390:file('platfolio-unavailable-mobile')},
  async check(page) {
    await expect(page.getByRole('heading',{level:1,name:'Platfolio sign-in is unavailable'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Continue with Platfolio'})).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Get help with account access'})).toHaveAttribute('href','/sign-in/recovery?continue=%2Fwork%2Fknowledge&linked=1');
    const alternative=page.getByRole('link',{name:'Use your Teamseed account'});
    await expect(alternative).toHaveAttribute('href','/sign-in?provider=teamseed&continue=%2Fwork%2Fknowledge');
    const action=await alternative.boundingBox();
    const panel=await page.getByRole('main').boundingBox();
    expect(action.width).toBeLessThan(panel.width-48);
  },
}]:[{
  state:'default',path:'/sign-in',warmDesktop:true,mockup:{1280:file('index'),390:file('mobile')},async check(page,{width}){
    await expect(page.getByRole('heading',{level:1,name:'Sign in to Teamseed'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Public site'})).toHaveAttribute('href',`${corporateOrigin}/`);
    const main=page.getByRole('main');
    await expect(main.getByRole('link',{name:'Continue with Platfolio'})).toHaveAttribute('href','/sign-in?provider=platfolio');
    await expect(main.getByRole('link',{name:'Use your Teamseed account'})).toHaveAttribute('href','/sign-in?provider=teamseed');
    await expect(main.getByRole('link',{name:'Trouble signing in?'})).toHaveAttribute('href','/sign-in/recovery');
    const geometry=await main.boundingBox();
    expect(geometry.width).toBe(width===1280?498:354);
  },
},{state:'expired',path:'/sign-in?provider=teamseed&intent=expired-preview-fixture',mockup:{1280:file('expired')},async check(page){
  await expect(page).toHaveURL(/\/sign-in\?issue=expired$/);
  await expect(page.getByRole('status')).toContainText('Your sign-in link expired.');
  await expect(page.getByRole('link',{name:'Trouble signing in?'})).toBeVisible();
}}]});
}finally{if(unavailable) sql("UPDATE identity_connections SET enabled=TRUE WHERE id='connection_platfolio'");}
