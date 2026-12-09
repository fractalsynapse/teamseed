import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { verify } from './screen.mjs';
import { clearPinnedInquiry, expectSavedInquiry, pinInquirySubmission } from './inquiry-receipt.mjs';
import { websiteVisualOrigin } from '../session.mjs';
const website = websiteVisualOrigin();
const path='/get-involved';
const endpoint='/api/v1/public/inquiries';
const receiptId = 'inquiry_00000000-0000-4000-8000-000000000041';
const message='We help small teams migrate self-hosted services. Who should we talk with about working together?';
const role='visitor';
const form=(page)=>page.getByRole('form',{name:'Contact Fractal Synapse'});
const send=(page)=>form(page).getByRole('button',{name:'Send message'});
const error=(page)=>form(page).getByRole('alert');
const messageField=(page)=>form(page).getByLabel('Message',{exact:true});
const mock=(state)=>({1440:`docs/mockups/get-involved/${state==='default'?'index':state}.png`,390:`docs/mockups/get-involved/${state==='default'?'mobile':state+'-mobile'}.png`});
const caseOf=(state,topic,check,after)=>({state,path:topic?`${path}?topic=${topic}#contact`:path,role,isolated:true,
  mockup:mock(state),warmDesktop:true,warmPath:'/',pageEnd:(page)=>page.getByRole('contentinfo'),check,after});
async function fill(page,{email='casey@example.com',text=message}={}) {
  await form(page).getByLabel('Name',{exact:true}).fill('Casey Morgan');
  await form(page).getByLabel('Email address').fill(email);
  await messageField(page).fill(text);
  return email;
}
async function leaveField(page) {
  // Confirm the validation focus first, then leave the control to compare the resting error artwork.
  await page.getByRole('heading',{name:'Contact Fractal Synapse',exact:true}).click();
  await page.mouse.move(0,0);
}
let pending;
await verify({slug:'get-involved',desktopChromium:true,desktop:[1440,900],mobileHeight:820,cases:[
  // The project artwork was captured in a fresh browser before the shared wordmark was cached.
  {...caseOf('project-inquiry','project',async (page)=>{
    await expect(form(page).getByLabel('Topic')).toHaveValue('project');
    await expect(form(page).locator('option:checked')).toHaveText('Project question');
    await fill(page,{text:'We maintain a scheduling app for small teams. Where can we read about releasing it through Platfolio?'});
    await leaveField(page);
    await page.evaluate(()=>scrollTo(0,0));
  }),path:`${path}?topic=project`,warmPath:undefined},
  caseOf('default',undefined,async (page)=>{
    await expect(page.getByRole('heading',{level:1,name:'Get involved'})).toBeVisible();
    expect(await page.getByRole('article').getByRole('heading').allTextContents()).toEqual(['Use our software','Participate as a member','Work with us as a supplier']);
    await expect(page.getByRole('link',{name:'Visit Platfolio'})).toHaveAttribute('href','https://platfolio.dev/');
    const memberOrigin = website ? process.env.TEAMSEED_ACCEPTANCE_ORIGIN : '';
    await expect(page.getByRole('link',{name:'Check membership'})).toHaveAttribute('href',`${memberOrigin}/sign-in?continue=%2Fwork%2Faccount%2Fmembership`);
    await expect(page.getByRole('link',{name:'Contact us'})).toHaveAttribute('href',`${path}?topic=supplier#contact`);
    await expect(form(page).getByLabel('Topic')).toHaveValue('');
  }),
  caseOf('account-access-inquiry','account_access',async (page)=>{
    await expect(form(page).getByLabel('Topic')).toHaveValue('account_access');
    await expect(page.getByText('Describe what you were trying to access and which sign-in method you use.')).toBeVisible();
  }),
  caseOf('supplier-inquiry','supplier',async (page)=>{
    await expect(form(page).getByLabel('Topic')).toHaveValue('supplier');
    await expect(messageField(page)).toHaveValue('');
  }),
  caseOf('message-check-email','supplier',async (page)=>{
    const invalid='casey@';
    await fill(page,{email:invalid});
    await send(page).click();
    await expect(form(page).getByText('Enter a complete email address, such as name@example.com.')).toBeVisible();
    await expect(form(page).getByLabel('Email address')).toBeFocused();
    await expect(form(page).getByLabel('Email address')).toHaveValue(invalid);
    await expect(messageField(page)).toHaveValue(message);
    await leaveField(page);
  }),
  caseOf('message-needed','project',async (page)=>{
    await fill(page,{text:''});
    await send(page).click();
    await expect(form(page).getByText('Tell us what you’d like help with.')).toBeVisible();
    await expect(messageField(page)).toBeFocused();
    await leaveField(page);
  }),
  caseOf('message-sending','supplier',async (page)=>{
    await fill(page);
    await page.route(`**${endpoint}`,route=>{pending=route;});
    await send(page).click();
    await expect(form(page).getByRole('status')).toContainText('Sending your message');
    await expect(form(page).getByRole('button',{name:'Sending…'})).toBeDisabled();
    await expect(messageField(page)).toHaveValue(message);
  },async()=>{await pending.abort();pending=undefined;}),
  caseOf('message-retry','supplier',async (page)=>{
    await fill(page);
    await page.route(`**${endpoint}`,async route=>{
      const response=await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort('connectionreset');
    },{times:1});
    await send(page).click();
    await expect(error(page)).toContainText('We couldn’t confirm receipt of your message');
    await expect(form(page).getByRole('button',{name:'Retry submission'})).toBeEnabled();
    await expect(messageField(page)).toHaveValue(message);
  }),
  caseOf('message-rate-limited','supplier',async (page)=>{
    const email=await fill(page);
    const csrf=await form(page).getAttribute('data-csrf');
    for(let i=0;i<5;i++) {
      const write=await page.request.post(endpoint,{data:{name:'Casey Morgan',email,topic:'supplier',message},headers:{
        Origin:website || process.env.TEAMSEED_ACCEPTANCE_ORIGIN, 'Idempotency-Key':randomUUID(),'X-CSRF-Token':csrf,
      }});
      expect(write.status(),await write.text()).toBe(201);
    }
    const response=page.waitForResponse(value=>new URL(value.url()).pathname===endpoint && value.status()===429);
    await send(page).click();
    expect(Number((await response).headers()['retry-after'])).toBeGreaterThan(0);
    await expect(error(page)).toContainText('Please try again shortly');
    await expect(send(page)).toBeDisabled();
    await expect(messageField(page)).toHaveValue(message);
  }),
  caseOf('message-received','supplier',async (page)=>{
    await fill(page);
    await pinInquirySubmission(page, endpoint, receiptId);
    const accepted=page.waitForResponse(value=>new URL(value.url()).pathname===endpoint && value.status()===201);
    await send(page).click();
    const {id}=await (await accepted).json();
    expect(id).toBe(receiptId);
    expectSavedInquiry(id, 'supplier');
    await expect(page.getByRole('heading',{name:'Message received'})).toBeFocused();
    await expect(page.getByText(id,{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Send another message'})).toBeVisible();
  },async (page)=>{
    try {
      await page.getByRole('button', { name: 'Send another message' }).click();
      await expect(form(page).getByLabel('Topic')).toHaveValue('supplier');
      await expect(messageField(page)).toHaveValue('');
    } finally {
      clearPinnedInquiry(receiptId);
    }
  }),
]});
