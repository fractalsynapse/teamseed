import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { verify } from './screen.mjs';
import { clearPinnedInquiry, expectSavedInquiry, pinInquirySubmission } from './inquiry-receipt.mjs';
import { websiteVisualOrigin } from '../session.mjs';
const path='/cooperative/membership/investors';
const folder='docs/mockups'+path;
const endpoint='/api/v1/public/inquiries';
const receiptId = 'inquiry_00000000-0000-4000-8000-000000000042';
const note='I’d like to hear what you’ll measure in the marketplace pilot.';
const form=(page)=>page.getByRole('form',{name:'Start an investor conversation'});
const send=(page)=>form(page).getByRole('button',{name:'Send inquiry'});
const email='riley@example.com';
const mock=(name)=>({1440:`${folder}/${name==='default'?'index':name}.png`,390:`${folder}/${name==='default'?'mobile':name+'-mobile'}.png`});
const state=(name,check,after)=>({state:name,path,isolated:true,mockup:mock(name),warmDesktop:true,warmPath:'/',pageEnd:(page)=>page.getByRole('contentinfo'),check,after});
async function fill(page,address=email,text='') {
  await form(page).getByLabel('Name',{exact:true}).fill('Riley Brooks');
  await form(page).getByLabel('Email address').fill(address);
  await form(page).getByLabel(/What would you like to discuss/).fill(text);
}
let pending;
async function leaveField(page) {
  await page.getByRole('heading',{name:'Start an investor conversation',exact:true}).click();
  await page.mouse.move(0,0);
}
await verify({slug:'investor-inquiries',desktopChromium:true,desktop:[1440,900],mobileHeight:820,cases:[
  state('default',async(page,{width})=>{
    await expect(page.getByRole('heading',{level:1,name:'Investing in Fractal Synapse'})).toBeVisible();
    await expect(page.getByText('Platfolio is a central marketplace with an integrated hosting platform.',{exact:true})).toBeVisible();
    const headings=await page.getByRole('main').getByRole('heading',{level:2}).allTextContents();
    expect(headings).toEqual(['The opportunity · Why now','What would drive investor returns?','What do we still need to prove?','Start an investor conversation']);
    await expect(page.getByRole('link',{name:'Download mini prospectus (PDF)'})).toHaveAttribute('href',`${path}/mini-prospectus.pdf`);
    await expect(page.getByRole('link',{name:'Membership',exact:false})).toHaveAttribute('href','/cooperative/membership');
    await expect(page.getByRole('link',{name:'Jump to inquiry'})).toHaveCount(width===390?1:0);
    await expect(page.getByRole('navigation',{name:'Primary'}).getByRole('link',{name:'Cooperative'})).toHaveAttribute('aria-current','location');
  },async (page,{width})=>{
    if (width === 390) {
      await page.getByRole('link', { name: 'Jump to inquiry' }).click();
      await expect(page).toHaveURL(/#inquiry$/);
      await expect(form(page).getByRole('heading', { name: 'Start an investor conversation' })).toBeInViewport();
    }
  }),
  state('inquiry-ready',async(page)=>{
    await fill(page);
    await expect(send(page)).toBeEnabled();
    await expect(form(page).getByLabel(/What would you like to discuss/)).not.toHaveAttribute('required');
    await expect(form(page).getByLabel('Topic')).toHaveCount(0);
    await leaveField(page);
  }),
  state('inquiry-check-email',async(page)=>{
    await fill(page,'riley@');
    await send(page).click();
    await expect(form(page).getByText('Enter a complete email address, such as name@example.com.')).toBeVisible();
    await expect(form(page).getByLabel('Email address')).toBeFocused();
    await leaveField(page);
  }),
  state('inquiry-sending',async(page)=>{
    await fill(page);
    await page.route(`**${endpoint}`,route=>{pending=route;});
    await send(page).click();
    await expect(form(page).getByRole('status')).toContainText('Sending your inquiry');
    await expect(form(page).getByRole('button',{name:'Sending…'})).toBeDisabled();
  },async()=>{await pending.abort(); pending=undefined;}),
  state('inquiry-retry',async(page)=>{
    await fill(page,email,note);
    await page.route(`**${endpoint}`,async route=>{
      expect((await route.fetch()).status()).toBe(201);
      await route.abort('connectionreset');
    },{times:1});
    await send(page).click();
    await expect(form(page).getByRole('alert')).toContainText('We couldn’t confirm receipt of your inquiry');
    await expect(form(page).getByLabel(/What would you like to discuss/)).toHaveValue(note);
    await expect(form(page).getByRole('button',{name:'Retry submission'})).toBeEnabled();
  }),
  state('inquiry-rate-limited',async(page)=>{
    await fill(page,email,note);
    const csrf=await form(page).getAttribute('data-csrf');
    for(let i=0;i<5;i++) {
      const response=await page.request.post(endpoint,{data:{name:'Riley Brooks',email,topic:'investor'},headers:{Origin:websiteVisualOrigin() ?? process.env.TEAMSEED_ACCEPTANCE_ORIGIN,'Idempotency-Key':randomUUID(),'X-CSRF-Token':csrf}});
      expect(response.status(),await response.text()).toBe(201);
    }
    const result=page.waitForResponse(res=>new URL(res.url()).pathname===endpoint && res.status()===429);
    await send(page).click();
    expect(Number((await result).headers()['retry-after'])).toBeGreaterThan(0);
    await expect(form(page).getByRole('alert')).toContainText('Please try again shortly');
    await expect(send(page)).toBeDisabled();
    await expect(form(page).getByLabel(/What would you like to discuss/)).toHaveValue(note);
  }),
  state('inquiry-received',async(page)=>{
    await fill(page);
    await pinInquirySubmission(page, endpoint, receiptId);
    const result=page.waitForResponse(res=>new URL(res.url()).pathname===endpoint && res.status()===201);
    await send(page).click();
    const response=await result;
    expect(Object.keys(response.request().postDataJSON()).sort()).toEqual(['email','name','topic']);
    const {id}=await response.json();
    expect(id).toBe(receiptId);
    expectSavedInquiry(id, 'investor');
    await expect(page.getByRole('heading',{name:'Inquiry received'})).toBeFocused();
    await expect(page.getByText(id,{exact:true})).toBeVisible();
    await expect(page.getByText('We’ll follow up at the email address you provided to continue the investor conversation.')).toBeVisible();
  },async (page)=>{
    try {
      await page.getByRole('button', { name: 'Send another inquiry' }).click();
      await expect(form(page).getByLabel('Email address')).toHaveValue('');
      await expect(send(page)).toBeEnabled();
    } finally {
      clearPinnedInquiry(receiptId);
    }
  }),
]});
