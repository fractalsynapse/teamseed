import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
const path='/work/knowledge/new';
const folder='docs/mockups/work/knowledge/new';
const governanceLink='/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
const mock=(desktop,mobile)=>({1440:`${folder}/${desktop}.png`,390:`${folder}/${mobile}.png`});
async function draftActionPlacement(page, width) {
  const description = await page.getByText('Start a first edition in Knowledge.', { exact: true }).boundingBox();
  const action = await page.getByRole('button', { name: 'Save draft', exact: true }).boundingBox();
  const form = await page.getByRole('heading', { name: 'Document', exact: true }).boundingBox();
  if (width < 600) {
    expect(action.y).toBeGreaterThan(description.y + description.height);
    expect(action.y + action.height).toBeLessThan(form.y);
  } else {
    expect(action.x).toBeGreaterThan(description.x + description.width);
  }
}
const cases=[
  {state:'default',role:'employee',path,viewportCapture:true,mockup:mock('index','mobile'),async check(page,{width}){
    await expect(page.getByRole('heading',{level:1,name:'New document'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Review details',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Save draft',exact:true})).toBeEnabled();
    await expect(page.getByRole('button',{name:'Send for review',exact:true})).toBeDisabled();
    await expect(page.getByLabel('Document type')).toHaveValue('');
    await draftActionPlacement(page,width);
  }},
  {state:'supplier-application-checklist',role:'employee',path,viewportCapture:true,mockup:mock('supplier-application-checklist','supplier-application-checklist-mobile'),async check(page,{width}){
    await draftActionPlacement(page,width);
    await page.getByLabel('Title',{exact:true}).fill('Supplier application checklist');
    await page.getByLabel('Document type').selectOption('guide');
    await page.getByLabel('Summary',{exact:true}).fill('What suppliers should prepare before submitting an application.');
    await page.getByLabel('Section heading').fill('Before you apply');
    await page.getByLabel('Section text').fill('Include your organization name, a primary contact, and a description of the tools or services you provide.');
    await page.getByLabel('Why are you proposing this?').fill('Make it easier for suppliers to submit a complete application the first time.');
    await page.getByRole('button',{name:'Add related record'}).click();
    await page.getByRole('button',{name:'Related document: Choose a document'}).click();
    await page.getByRole('searchbox',{name:'Search related document options'}).fill('Supplier onboarding');
    await page.getByRole('button',{name:'Supplier onboarding',exact:true})
      .or(page.getByRole('button',{name:'Supplier onboarding doc_supplier_onboarding',exact:true})).click();
    await expect(page.getByRole('region',{name:'Related records'}).getByRole('link',{name:'Supplier onboarding · v3',exact:true})).toHaveAttribute('href',governanceLink);
    await expect(page.getByRole('button',{name:'Send for review',exact:true})).toBeEnabled();
  },async prepareImage(page){
    await page.evaluate(()=>{
      if(document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0,0);
    });
    // The approved files resize the filled form before painting wide and then compact.
    await paintWorkspaceAtReferenceWidths(page);
  },async after(page,{width}){
    if(width>=600){
      await page.getByRole('button',{name:'Send for review',exact:true}).click();
      await expect(page.getByRole('heading',{name:'Review proposal',exact:true})).toBeVisible();
      await expect(page.getByText('In review',{exact:true})).toBeVisible();
      const proposalId=new URL(page.url()).pathname.split('/').at(-2);
      const response=await page.request.get(`/api/v1/proposals/${proposalId}`);
      expect(response.status()).toBe(200);
      const {proposal,comparison}=await response.json();
      expect(comparison.candidateVersion).toMatchObject({id:proposal.candidateVersionId,number:1,title:'Supplier application checklist'});
      expect(comparison.candidateVersion.links).toContainEqual(expect.objectContaining({relation:'governed_by',path:governanceLink}));
      return;
    }
    await page.getByRole('button',{name:'Save draft',exact:true}).click();
    await expect(page).toHaveURL(/\/work\/knowledge\/doc_.*\/versions\/ver_/);
    await expect(page.getByRole('heading',{level:1,name:'Supplier application checklist'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Before you apply'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Supplier onboarding',exact:true})).toHaveAttribute('href',governanceLink);
  }},
  {state:'operator',role:'operator',path,async check(page){
    await expect(page.getByRole('heading',{name:'New document',level:1})).toBeVisible();
  }},
  ...['supplier','customer','investor','applicant','observer'].map(role=>({state:'unavailable',role,path,status:404,async check(page){
    await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Save draft',exact:true})).toHaveCount(0);
  }})),
];
showThreeUnread('employee-author','doc_supplier_onboarding','ver_supplier_onboarding_3');
try {
  await withProfileNames({'employee-author':'Avery Chen'},()=>verify({slug:'document-new',variant:'first-edition',cases,
    desktopChromium:true,desktop:[1440,892],mobileHeight:1483}));
} finally {
  clearUnreadFixture();
}
