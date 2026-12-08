import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { sql } from './invitation-fixture.mjs';
import { approvedStrategyWording, clearReaderFixture, doc as stale, stageReaderFixture } from './saved-revision-fixture.mjs';
import { bookSections } from '../../../packages/ui/src/work/book-sections.ts';
import { withProfileNames } from '../profile-names.ts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
const root='docs/mockups/work/knowledge';
const strategy='doc_supplier_onboarding';
const policy='doc_cooperative_voting_policy';
const goal='doc_improve_supplier_participation';
const url=(doc)=>'/work/knowledge/'+doc+'/revise';
let savedEffect;
const restore=()=>sql(`UPDATE governance_adoptions SET effective_at=convert_from(decode('${savedEffect}','base64'),'UTF8')::timestamptz WHERE version_id='ver_parity_reader_4';`);
const item=(state,doc,stem,check,options={})=>({state,role:doc===policy?'operator':'employee',path:url(doc),check,viewportCapture:true,
  async prepareImage(page){
    await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
    if(state==='in-review') await paintWorkspaceAtReferenceWidths(page);
  },
  mockup:{1440:`${root}/${doc}/revise/${stem==='default'?'index':stem}.png`,
    390:`${root}/${doc}/revise/${stem==='default'?'mobile':stem+'-mobile'}.png`},...options});
const heading=(page,name,level)=>expect(page.getByRole('heading',{name,exact:true,level})).toBeVisible();
const rationale='Give suppliers a clearer process from first submission through review, with named owners for follow-up.';
const wordingBySection=new Map(bookSections(approvedStrategyWording).map(({heading,body})=>[heading,body]));
async function editTarget(page,apply){
  await page.getByRole('combobox',{name:'Section to edit'}).selectOption('1');
  await page.getByRole('button',{name:'Edit Application review time target, 15 business days'}).click();
  const measure=page.getByRole('region',{name:'Change draft target'});
  await measure.getByLabel('Proposed target in business days').fill('10');
  if(apply) await measure.getByRole('button',{name:'Apply to draft',exact:true}).click();
  return measure;
}
async function authorFields(page){
  await page.getByText('Summary and related records',{exact:true}).click();
  await page.getByLabel('Revision summary').fill('Make follow-up and escalation clearer for supplier applicants.');
  await page.getByText('Summary and related records',{exact:true}).click();
  await page.getByLabel('Why are you proposing this?').fill(rationale);
}
async function chooseSection(page,name){
  const picker=page.getByRole('combobox',{name:'Section to edit'});
  const option=picker.getByRole('option',{name:new RegExp(`^\\d+\\. ${name}$`)});
  await picker.selectOption(await option.getAttribute('value'));
}
async function sectionAction(page,name){
  const actions=page.locator('.section-tools details');
  if(!await actions.evaluate(element=>element.open)) await actions.locator('summary').click();
  await actions.getByRole('button',{name,exact:true}).click();
}
async function writeSection(page,name){
  await page.getByRole('textbox',{name:'Section text',exact:true}).fill(wordingBySection.get(name));
}
async function stageStrategyRevision(page){
  await authorFields(page);
  await editTarget(page,true);
  await writeSection(page,'Onboarding commitment');
  await chooseSection(page,'Applicant contact');
  await sectionAction(page,'Move earlier');
  await sectionAction(page,'Move earlier');
  await chooseSection(page,'Weekly status email');
  await sectionAction(page,'Remove section');
  for(const name of ['Application follow-up','Review ownership and escalation']){
    await sectionAction(page,'Add section');
    await page.getByLabel('Section heading').fill(name);
    await writeSection(page,name);
    await sectionAction(page,'Move earlier');
    await sectionAction(page,'Move earlier');
  }
  await chooseSection(page,'Measurement and reporting');
  await writeSection(page,'Measurement and reporting');
  await chooseSection(page,'Onboarding commitment');
  const actions=page.locator('.section-tools details[open]');
  if(await actions.count()) await actions.locator('summary').click();
  await expect(page.getByText('6 sections affected · 2 changed · 2 added · 1 removed · 1 moved',{exact:true})).toBeVisible();
}
showThreeUnread('employee-author',strategy,'ver_supplier_onboarding_3');
try{
  await withProfileNames({'employee-author':'Avery Chen'},()=>verify({slug:'document-revision',variant:'strategy-authoring',
    desktopChromium:true,partialRaster:false,desktop:[1440,2300],mobileHeight:3500,cases:[
    item('strategy-default',strategy,'default',async(page)=>{
      await heading(page,'Propose revision',1);
      await heading(page,'Strategy text',2);
      await stageStrategyRevision(page);
      await expect(page.getByRole('button',{name:'Edit Application review time target, 10 business days'})).toBeVisible();
      await expect(page.getByRole('textbox',{name:'Section text',exact:true})).toHaveText(/10 business days/);
      await heading(page,'Changes from v3',2);
    },{async after(page){
      const outline=page.getByRole('list',{name:'Draft changes'});
      const onboarding=outline.getByRole('button',{name:'Onboarding commitment',exact:true});
      await expect(outline.getByText('Includes a linked measure target',{exact:true})).toBeVisible();
      await onboarding.click();
      await expect(page.locator('#change-1')).toBeFocused();
      await page.getByRole('button',{name:'Back to editing'}).click();
      await expect(onboarding).toBeFocused();
    }}),
    item('edit-target',strategy,'edit-target',async(page)=>{
      const measure=await editTarget(page,false);
      await expect(measure.getByRole('button',{name:'Apply to draft'})).toBeEnabled();
      await expect(page.getByRole('textbox',{name:'Section text',exact:true})).toHaveText(/15 business days/);
      await measure.getByRole('button',{name:'Cancel',exact:true}).click();
      await stageStrategyRevision(page);
      await page.getByRole('button',{name:'Edit Application review time target, 10 business days'}).press('Enter');
      await expect(measure.getByLabel('Proposed target in business days')).toHaveValue('10');
      await expect(measure.getByLabel('Proposed target in business days')).toBeFocused();
      await expect(measure.getByRole('link',{name:'Application review time',exact:true})).toHaveAttribute('href','/work/progress/measures/measure_supplier_review_duration');
    },{async after(page){
      const measure=page.getByRole('region',{name:'Change draft target'});
      const oldTarget=page.getByRole('button',{name:'Edit Application review time target, 10 business days'});
      await expect(oldTarget).toHaveAttribute('aria-expanded','true');
      await measure.getByRole('button',{name:'Cancel',exact:true}).press('Enter');
      await expect(oldTarget).toBeFocused();
      await expect(oldTarget).toHaveAttribute('aria-expanded','false');
      await oldTarget.press('Enter');
      const value=measure.getByLabel('Proposed target in business days');
      await value.fill('invalid');
      await value.press('Enter');
      await expect(measure.getByRole('button',{name:'Apply to draft',exact:true})).toBeDisabled();
      await value.fill('12');
      await value.press('Enter');
      await expect(page.getByRole('button',{name:'Edit Application review time target, 12 business days'})).toBeFocused();
      await expect(page).toHaveURL(new RegExp(url(strategy)+'$'));
    }}),
    item('comparison',strategy,'comparison',async(page,{width})=>{
      await stageStrategyRevision(page);
      await page.getByRole('button',{name:'Read full comparison'}).click();
      await expect(page.getByRole('link',{name:'version 3 in force',exact:true})).toHaveAttribute('href',/\/versions\/ver_supplier_onboarding_3$/);
      await heading(page,'Review your draft changes',2);
      const changed=page.getByRole('navigation',{name:'Changed sections'});
      if(width===1440) await expect(changed).toBeVisible();
      else await expect(changed).toHaveCount(0);
      const firstChange=page.locator('#change-1');
      await expect(firstChange.locator('ins').filter({hasText:'10'})).toBeVisible();
      await expect(firstChange.locator('del').filter({hasText:'15'})).toBeVisible();
      const linkedTarget=firstChange.getByRole('definition').filter({hasText:'At most 15 business days → At most 10 business days'});
      await expect(linkedTarget).toBeVisible();
      await expect(firstChange.getByRole('link',{name:'Application review time',exact:true}))
        .toHaveAttribute('href','/work/progress/measures/measure_supplier_review_duration');
      await expect(page.getByRole('button',{name:'Send for review'})).toBeEnabled();
    },{async after(page,{width}){
      const jump=page.getByText('Jump to a section',{exact:true});
      if(width===390) await jump.click();
      await page.getByRole('navigation',{name:'Changed sections'}).getByRole('link',{name:'Review ownership and escalation',exact:true}).click();
      await expect(page.locator('#change-4')).toBeFocused();
      if(width===390) await expect(jump.locator('xpath=..')).not.toHaveAttribute('open','');
      await page.getByRole('button',{name:'Back to editing'}).click();
      await expect(page.getByRole('textbox',{name:'Section text',exact:true})).toHaveText(wordingBySection.get('Onboarding commitment'));
    }}),
    {state:'target-rule-only',role:'employee',path:url(strategy),async check(page){
      await chooseSection(page,'Onboarding commitment');
      const wording=page.getByRole('textbox',{name:'Section text',exact:true});
      const original=await wording.innerText();
      await page.getByRole('button',{name:'Edit Application review time target, 15 business days'}).click();
      const editor=page.getByRole('region',{name:'Change draft target'});
      const comparison=editor.getByLabel('Target comparison',{exact:true});
      await expect(comparison).toHaveValue('at_most');
      await comparison.selectOption('at_least');
      await editor.getByRole('button',{name:'Apply to draft',exact:true}).click();
      await expect(wording).toHaveText(original);
      await page.getByRole('button',{name:'Read full comparison'}).click();
      const preview=page.getByRole('region',{name:'Review your draft changes',exact:true});
      const changes=preview.getByRole('region',{name:'Measure target changes',exact:true});
      await expect(changes.getByRole('link',{name:'Application review time',exact:true}))
        .toHaveAttribute('href','/work/progress/measures/measure_supplier_review_duration');
      await expect(changes).toContainText('At most 15 business days → At least 15 business days');
      await expect(preview.getByText('No changes to the document text.',{exact:true})).toBeVisible();
      await preview.getByRole('button',{name:'Back to editing'}).click();
      await expect(wording).toHaveText(original);
      await page.getByRole('button',{name:'Edit Application review time target, 15 business days'}).click();
      await expect(comparison).toHaveValue('at_least');
    }},
    {state:'goal-criterion-and-objective',role:'employee',path:url(goal),async check(page){
      const objective=page.getByRole('combobox',{name:'Objective',exact:true});
      const criterion=page.getByRole('textbox',{name:'Success criterion',exact:true});
      const wording=page.getByRole('textbox',{name:'Section text',exact:true});
      const before=await criterion.inputValue();
      const original=await wording.inputValue();
      const after='Every eligible supplier receives a decision and a named contact.';
      await expect(objective).toHaveValue('doc_supplier_participation');
      await criterion.fill(after);
      await objective.selectOption('doc_public_benefit');
      await page.getByRole('button',{name:'Read full comparison',exact:true}).click();
      const preview=page.getByRole('region',{name:'Review your draft changes',exact:true});
      const changes=preview.getByRole('region',{name:'Changes to governing data',exact:true});
      await expect(changes).toContainText(`${before} → ${after}`);
      await expect(changes.getByRole('link',{name:'Supplier participation',exact:true}))
        .toHaveAttribute('href','/work/knowledge/doc_supplier_participation/versions/ver_supplier_participation_1');
      await expect(changes.getByRole('link',{name:'Public benefit',exact:true}))
        .toHaveAttribute('href','/work/knowledge/doc_public_benefit/versions/ver_public_benefit_1');
      await expect(preview.getByText('No changes to the document text.',{exact:true})).toBeVisible();
      await preview.getByRole('button',{name:'Back to editing'}).click();
      await expect(wording).toHaveValue(original);
      await expect(criterion).toHaveValue(after);
      await expect(objective).toHaveValue('doc_public_benefit');
      await page.getByRole('button',{name:'Save draft',exact:true}).click();
      await expect(page).toHaveURL(/\/versions\/ver_[a-z0-9-]+$/);
      const versionId=new URL(page.url()).pathname.split('/').at(-1);
      try {
        const read=await page.request.get(`/api/v1/documents/${goal}/versions/${versionId}`);
        expect(read.status()).toBe(200);
        const saved=await read.json();
        expect(saved).toMatchObject({successCriterion:after,ogsm:{parent:{documentId:'doc_public_benefit',versionId:'ver_public_benefit_1'}}});
        expect(bookSections(saved.bodyMarkdown)[0].body).toBe(original);
      } finally {
        sql(`DELETE FROM governance_editions WHERE id='${versionId}' AND document_id='${goal}' AND author_id='employee-author';`);
      }
    }},
    item('in-review',strategy,'in-review',async(page)=>{
      await stageStrategyRevision(page);
      await page.getByRole('button',{name:'Send for review',exact:true}).click();
      const receipt=page.getByRole('region',{name:'In review',exact:true});
      await expect(receipt.getByRole('heading',{name:/Version \d+ sent for review/})).toBeVisible();
      const target=receipt.getByRole('link',{name:'View review'});
      await expect(target).toHaveAttribute('href',/\/work\/governance\/proposals\/[^/]+\/review/);
      await expect(receipt.getByRole('button',{name:'Copy review link'})).toBeVisible();
    },{async after(page){
      const params=new URL(page.url()).searchParams;
      const proposalId=params.get('proposalId');
      const draftId=params.get('draftVersionId');
      expect(proposalId).toMatch(/^proposal_[\w-]+$/);
      expect(draftId).toMatch(/^ver_[\w-]+$/);
      await page.reload();
      await expect(page.getByRole('region',{name:'In review',exact:true})).toBeVisible();
      await page.getByRole('link',{name:'View review'}).click();
      await expect(page.getByText('In review',{exact:true})).toBeVisible();
      sql(`BEGIN;
        DELETE FROM proposal_candidates WHERE proposal_id='${proposalId}' AND version_id='${draftId}';
        DELETE FROM proposals WHERE id='${proposalId}' AND document_id='${strategy}' AND candidate_version_id='${draftId}';
        DELETE FROM governance_editions WHERE id='${draftId}' AND document_id='${strategy}';
      COMMIT;`);
    }}),
    item('stale-base',strategy,'stale-base',async(page)=>{
      await authorFields(page);
      await sectionAction(page,'Add section');
      await page.getByLabel('Section heading').fill('Review ownership and escalation');
      const wording=page.getByRole('textbox',{name:'Section text',exact:true});
      const text=wordingBySection.get('Review ownership and escalation')+' If the assigned reviewer is unavailable, the backup sends the update and records the handover.';
      await wording.fill(text);
      await page.getByRole('button',{name:'Save draft',exact:true}).click();
      await expect(page).toHaveURL(/\/versions\/ver_[a-z0-9-]+$/);
      const savedDraft=new URL(page.url()).pathname;
      const savedId=savedDraft.split('/').at(-1);
      expect(await (await page.request.get(`/api/v1/documents/${stale}/versions/${savedId}`)).json())
        .toMatchObject({number:5,parentVersionId:'ver_parity_reader_3'});
      restore();
      await page.getByRole('link',{name:'Resume draft',exact:true}).click();
      await heading(page,'Version 4 took effect while you were editing',2);
      await heading(page,'Continue your revision',1);
      await expect(page.getByRole('region',{name:'Compare before you continue'})).toContainText(text);
      await expect(page.getByRole('link',{name:'v4 · Current strategy',exact:true})).toHaveAttribute('href',/ver_parity_reader_4$/);
      await expect(page.getByRole('link',{name:'Read the saved draft'})).toHaveAttribute('href',savedDraft);
    },{path:url(stale),async before(){
      clearReaderFixture();
      stageReaderFixture({includeCandidates:false});
      const original=sql("SELECT effective_at::text FROM governance_adoptions WHERE version_id='ver_parity_reader_4';");
      expect(original).toMatch(/^\d{4}-\d{2}-\d{2}/);
      savedEffect=Buffer.from(original).toString('base64');
      sql("UPDATE governance_adoptions SET effective_at=now()+interval '1 day' WHERE version_id='ver_parity_reader_4';");
    },async after(page){
      await page.getByRole('button',{name:'Start a draft from v4'}).click();
      await page.getByRole('button',{name:'Save draft',exact:true}).click();
      await expect(page).toHaveURL(/\/versions\/ver_[a-z0-9-]+$/);
      const versionId=new URL(page.url()).pathname.split('/').at(-1);
      const read=await page.request.get(`/api/v1/documents/${stale}/versions/${versionId}`);
      expect(read.ok()).toBe(true);
      const version=await read.json();
      expect(version.parentVersionId).toBe('ver_parity_reader_4');
      expect(version.measureTargets).toContainEqual({measureId:'measure_parity_reader',comparison:'at_most',target:'10'});
      expect(version.bodyMarkdown).toContain('Review complete supplier applications within 10 business days.');
      expect(version.bodyMarkdown).toContain('the backup sends the update and records the handover.');
      await page.getByRole('link',{name:'Resume draft'}).click();
      await expect(page).toHaveURL(new RegExp('draftVersionId='+versionId));
      await chooseSection(page,'Review ownership and escalation');
      await expect(page.getByRole('textbox',{name:'Section text',exact:true})).toHaveText(/the backup sends the update and records the handover/);
      await page.reload();
      const mismatch = await page.goto(url(strategy)+'?draftVersionId='+versionId);
      expect(mismatch.status()).toBe(404);
    }}),
    {state:'unavailable',role:'supplier',path:url(strategy),status:404,async check(page){await heading(page,'Page not found',1);}},
  ]}));
}finally{
  clearUnreadFixture();
  clearReaderFixture();
}
