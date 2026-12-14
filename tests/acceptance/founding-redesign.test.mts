import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium, expect, type APIResponse } from '@playwright/test';
import type { FoundingReceipt, SetupEditing } from '../../packages/founding/src/model.ts';
import type { Configuration, ImportPreview } from '../../packages/founding/src/redesign-model.ts';
import type { Grant, Snapshot, SuggestionReceipt } from '../../packages/founding/src/draft-model.ts';
import { sectionText } from '../../packages/founding/src/section-layout.ts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import { foundingAuditStack as stack, provisionFoundingService } from './founding-test-identity.mts';
import { founder } from './founding-setup-fixture.mts';
import { sandboxMcpClient } from './live-clients.ts';
import { configureAmendmentRule, verifyAmendmentWorkflow } from './founding-bylaw-amendments.mts';
import { verifyFoundingReceipt } from './founding-receipt.mts';
import { verifyFoundingSession } from './founding-session.mts';
import { recordFoundingThroughReview, resolveFoundingNotes, saveFoundingEvidence } from './founding-review.mts';
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const fixturePath = process.env.TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE;
const setupPath = '/api/v1/installation/setup';
const bylawDrafts = '/documents/bylaws/drafts';
const agent = { scope: 'setup:draft:suggest', environment: 'TEAMSEED_FOUNDING_DRAFT_AGENTS',
  id: 'founding_assistant', label: 'Founding drafting assistant' };
const organizationName = 'Fractal Synapse Labs LCA PBC';
const clause = (number: string) => new RegExp('^§?' + number.replaceAll('.', '\\.').replaceAll('§', '') + ' ');
async function result<T>(request: Promise<APIResponse>, status = 200) {
  const response = await request;
  const body = await response.text();
  assert.equal(response.status(), status, body.slice(0, 650));
  return JSON.parse(body) as T;
}
function charter(body: string) {
  const lines = body.split('\n');
  const mission = lines.find(line => line.startsWith('> Fractal Synapse'));
  assert.ok(mission);
  const titles = ['Individual ownership', 'Environment and communities', 'Accessible AI'];
  const objectiveLines = lines.filter(line => /^[123]\. /.test(line)).slice(0, 3);
  assert.equal(objectiveLines.length, 3);
  return { bodyMarkdown: mission.slice(2), objectives: titles.map((title, index) => ({
    id: 'founding_objective_' + (index + 1), title,
    bodyMarkdown: objectiveLines[index].replace(/^\d+\. /, ''),
  })) };
}
test('founder works through the redesigned setup with the preserved bylaws', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || !origin || !fixturePath, timeout: 215_000,
}, async () => {
  const original = await readFile(fixturePath!, 'utf8');
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const tokens = await provisionFoundingService(provider.identityAdmin, agent);
  const visuals = await foundingCaptures('founding-setup', 'redesign');
  const entryVisuals = await foundingCaptures('founding-setup', 'phase-3', ['welcome','verification','claim','claim-expired']);
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const context = await browser.newContext({ viewport:{width:1440,height:868}, locale:'en-US', timezoneId:'America/New_York' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  let passed = false;
  try {
    const account = await provider.addUser('teamseed', { ...founder, nickname:'founding-redesign' });
    const read = <T>(route = '', status = 200) => result<T>(context.request.get(origin + setupPath + route), status);
    const open = (step: string) => page.goto(origin + '/setup?step=' + step);
    const button = (name: string) => page.getByRole('button', { name, exact:true });
    const heading = (name: string) => page.getByRole('heading', { name, exact:true }).first();
    const capture = (state: string, interaction: string, prepare?: (viewport: {width:number;height:number}, previous: boolean) => Promise<void>) =>
      visuals.capture(page, state, 'verified founding claim owner', interaction, { path:new URL(page.url()).pathname + new URL(page.url()).search, prepare });
    async function checkHelp(title: string, copy: string, close: 'button' | 'escape' = 'escape') {
      const opener = button('Help: ' + title);
      await opener.press('Enter');
      const dialog = page.getByRole('dialog',{name:title,exact:true});
      await expect(dialog).toContainText(copy);
      if (page.viewportSize()!.width < 620) {
        await expect.poll(() => dialog.evaluate(sheet => Math.abs(sheet.getBoundingClientRect().bottom - window.innerHeight))).toBeLessThanOrEqual(1);
      }
      if (close === 'escape') await page.keyboard.press('Escape');
      else await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await expect(dialog).not.toBeVisible();
      await expect(opener).toBeFocused();
    }
    const captureEntry = (state: string, role: string, interaction: string) =>
      entryVisuals.capture(page,state,role,interaction,{path:new URL(page.url()).pathname + new URL(page.url()).search});
    await page.goto(origin + '/setup');
    await captureEntry('welcome','visitor','Find help beside Set up Teamseed');
    await checkHelp('Get started with Teamseed','Start with a sentence');
    await page.goto(origin + '/setup?verification=required');
    await expect(heading('Verify your email')).toBeVisible();
    await captureEntry('verification','visitor','Find help while verifying the founding account');
    await page.setViewportSize({width:390,height:854});
    await checkHelp('Get started with Teamseed','check its inbox','button');
    await page.setViewportSize({width:1440,height:868});
    await page.goto(origin + '/setup');
    await page.getByRole('link', {name:'Verify founding account'}).click();
    await provider.signIntoProvider(page, account);
    await expect(heading('Claim this installation')).toBeVisible();
    await captureEntry('claim','verified bundled account','Find help before entering the local setup credential');
    const credential = stack('exec','-T','app','node','scripts/setup-credential.ts');
    await page.getByLabel('Setup credential').fill('0'.repeat(43));
    await checkHelp('Claim this installation','one-use code','button');
    await expect(page.getByLabel('Setup credential')).toHaveValue('0'.repeat(43));
    await button('Claim and continue').click();
    await expect(page.getByRole('alert')).toContainText('Credential unavailable');
    await page.getByLabel('Setup credential').clear();
    await heading('Claim this installation').click();
    await captureEntry('claim-expired','verified bundled account','Find help after a rejected setup credential');
    await page.getByLabel('Setup credential').fill(credential);
    await button('Claim and continue').click();
    await expect(page.getByRole('radio', { name: /^Start from scratch/ })).toBeChecked();
    await button('Continue').click();
    await expect(heading('Purpose & objectives')).toBeVisible();
    let saved = await read<SetupEditing>();
    const write = <T>(route: string, data: object, status=200, method='POST', key=randomUUID()) =>
      result<T>(context.request.fetch(origin + setupPath + route, { method,data,headers:{Origin:origin!,
        'X-CSRF-Token':saved.csrfToken,'Idempotency-Key':key} }),status);
    async function save(draft: SetupEditing['draft'], extra: object = {}) {
      saved = await write<SetupEditing>('/draft',{expectedRevision:saved.revision,draft,...extra},200,'PUT');
    }
    await page.getByLabel('Cooperative name').fill(organizationName);
    await page.getByRole('textbox',{name:'Purpose wording',exact:true}).fill('The cooperative supplies shared infrastructure.');
    await button('Save and continue').click();
    await expect(heading('Founding bylaws')).toBeVisible();
    saved = await read<SetupEditing>();
    const purposeAndObjectives = charter(original);
    await save({...saved.draft,purposeAndObjectives});
    await open('purpose-objectives');
    await expect(page.getByRole('textbox',{name:'Individual ownership wording',exact:true})).toBeVisible();
    await capture('purpose-objectives','Open the first saved objective’s Markdown editor');
    await page.setViewportSize({width:390,height:854});
    await checkHelp('Write a purpose and objectives','outcomes the cooperative commits to pursue','button');
    await page.setViewportSize({width:1440,height:868});
    const computing = page.getByRole('button',{name:/Environment and communities/});
    await computing.click();
    await expect(page.getByRole('textbox',{name:'Environment and communities wording',exact:true})).toBeVisible();
    await button('+ Add objective').click();
    await expect(page.getByRole('textbox',{name:'New objective wording',exact:true})).toBeVisible();
    await button('Remove objective').click();
    await expect(page.getByRole('status')).toContainText('Removed the new objective');

    await open('bylaws');
    const chooseFile = async () => {
      await button('Import bylaws (.md)').click();
      await page.getByLabel('Markdown file').setInputFiles({ name:'bylaws-draft-2-exact.md', mimeType:'text/markdown', buffer:Buffer.from(original) });
    };
    await chooseFile();
    await page.getByLabel('Existing draft number').fill('2');
    await button('Review import').click();
    await expect(heading('Review Markdown import')).toBeVisible();
    await button('Use this import').click();
    await button('Save and continue').click();
    await expect(heading('Chambers')).toBeVisible();
    saved = await read<SetupEditing>();
    const draft2 = saved.documentDrafts.bylaws!;
    const exact = await read<Snapshot>(bylawDrafts + '/' + draft2);
    assert.equal(exact.draft.draftNumber, 2);
    assert.equal(exact.document.bodyMarkdown, original);
    assert.equal(exact.document.sections.filter(row => row.entryKind === 'article').length, 12);
    assert.equal(exact.document.sections.filter(row => row.entryKind === 'section').length, 41);

    await open('bylaws');
    const editor = page.locator('.editor-panel [contenteditable=true]');
    const openPreamble = () => page.locator('.outline:visible summary').getByText('Preamble',{exact:true}).click();
    await openPreamble();
    await expect(editor.locator('blockquote')).toContainText('Initial review draft.');
    for (const [index, row] of exact.document.sections.entries()) {
      await expect(editor, `Rich-text editor for ${row.label}`).toBeVisible();
      if (clause('1.3').test(row.label)) {
        await expect(heading('§1.3 Filed purpose')).toBeVisible();
        await expect(editor.locator('blockquote')).toContainText('Fractal Synapse is building');
      }
      if (index < exact.document.sections.length - 1) await button('Next section').click();
    }
    await expect(button('Next section')).toBeDisabled();
    await page.setViewportSize({width:390,height:854});
    await open('bylaws');
    await page.getByRole('button',{name:/^Contents ·/}).click();
    await openPreamble();
    await expect(editor.locator('blockquote')).toContainText('Initial review draft.');
    await button('Open full screen').click();
    await expect(page.getByRole('dialog',{name:'Preamble'}).locator('blockquote')).toContainText('Initial review draft.');
    await page.setViewportSize({width:1440,height:868});

    const section = (number: string) => {
      const row = exact.document.sections.find(value => clause(number).test(value.label));
      assert.ok(row, number);
      return row;
    };
    const selectSection = async (article: string, number: string) => {
      if (page.viewportSize()!.width < 720) await page.getByRole('button',{name:/^Contents ·/}).click();
      const outline = page.locator('.outline:visible').first();
      const detail = outline.locator('details').filter({has:page.locator('summary',{hasText:new RegExp('^Article ' + article + '\\.')})});
      if (!await detail.evaluate(node => node.hasAttribute('open'))) await detail.locator('summary').click();
      await detail.getByRole('button',{name:clause(number)}).click();
    };
    await open('bylaws');
    await selectSection('II','2.3');
    await expect(heading('§2.3 Customer patrons')).toBeVisible();
    await capture('bylaws','Choose §2.3 and read it in the section editor');
    await checkHelp('Draft and import bylaws','compare with the same section');
    await expect(heading('§2.3 Customer patrons')).toBeVisible();
    await button('Open full screen').click();
    await expect(page.getByRole('dialog',{name:'§2.3 Customer patrons'})).toBeVisible();
    await capture('bylaws-fullscreen','Expand the focused section and preserve its wording');
    await page.keyboard.press('Escape');
    await expect(button('Open full screen')).toBeFocused();
    await capture('bylaws-contents','Open Contents while preserving the selected clause',async ({width}, previous) => {
      if (previous) await button('Close contents').click();
      if (width < 720) await page.getByRole('button',{name:/^Contents ·/}).click();
      else await button('Contents').click();
      await expect(heading('Jump to a section')).toBeVisible();
    });
    await button('Close contents').click();

    await selectSection('II','2.3');
    await button('Reorder sections').click();
    await button('↑ Move up').click();
    await expect(page.getByRole('radio',{name:/^§2.2 Customer patrons/})).toBeChecked();
    await capture('bylaws-reorder','Move Customer patrons up in the preview and inspect the new numbers');
    await button('Cancel').click();
    await button('+ Add section to Article II').click();
    await expect(heading('§2.4 Untitled section')).toBeVisible();
    await capture('bylaws-add-section','Insert a new §2.4 without saving it');
    await open('bylaws');

    await selectSection('IV','4.5');
    const editable = page.getByRole('textbox',{name:/^§4.5 /});
    const previous = await editable.innerText();
    const target = 'At ballot opening, record the exact text, policy edition, electorate, legal and chamber capacities, weights, quorum, decision rule, and closing time.';
    assert.ok(previous.includes(target));
    await editable.fill(previous.replace(target,target.replace('closing time','opening and closing times')));
    await page.getByRole('tab',{name:'Changes',exact:true}).click();
    await expect(page.getByRole('tabpanel',{name:'Changes'})).toContainText('opening and closing times');
    await capture('bylaws-changes','Compare unsaved §4.5 with its saved wording');
    await page.getByRole('tab',{name:'Edit',exact:true}).click();
    await expect(editable).toContainText('opening and closing times');
    await open('bylaws');

    await chooseFile();
    await capture('bylaws-import-file','Choose the original backup without changing the saved book');
    await button('Review import').click();
    await expect(page.getByText(/The file and its section structure match your saved Draft 2/)).toBeVisible();
    await capture('bylaws-import','Recognize a byte-for-byte identical import');
    await button('Return to Draft 2').click();
    await page.getByRole('link',{name:'Draft history'}).click();
    await expect(heading('Bylaws draft history')).toBeVisible();
    await capture('bylaws-history','Read the immutable Draft 2 history');
    const preview = await write<ImportPreview>('/bylaws/import-preview',{expectedRevision:saved.revision,bodyMarkdown:original});
    assert.equal(preview.existingDraftId,draft2);
    assert.equal(preview.matchesCurrent,true);

    const chambers = [
      {class:'employee',name:'Employees',numbers:['2.2','2.6']}, {class:'customer',name:'Customers',numbers:['2.3','2.6']},
      {class:'supplier',name:'Suppliers',numbers:['2.4','2.6']}, {class:'investor',name:'Investors',numbers:['2.5','2.6']},
    ].map(({numbers,...item}) => ({...item,bylawSections:numbers.map(number => ({bylawsDraftId:draft2,sectionId:section(number).id}))}));
    await save({...saved.draft,chambers});
    await open('chambers');
    await page.getByRole('button',{name:/^Customers/}).click();
    await expect(heading('Customers')).toBeVisible();
    await capture('chambers','Read the two exact customer bylaw links');
    await checkHelp('Create chambers and link bylaws','separate verification and authorization');
    await expect(heading('Customers')).toBeVisible();
    await button('+ Link a section').click();
    await page.getByLabel('Search bylaw sections').fill('organization');
    await expect(page.getByText(/2.7 Organizations and multiple capacities/)).toBeVisible();
    await page.getByLabel('Search bylaw sections').blur();
    await capture('chambers-link-section','Search exact bylaws for the organization provision');
    await button('Link section').click();
    await button('Save and continue').click();
    await expect(heading('Voting policy')).toBeVisible();
    await verifyFoundingSession(page,origin!,account.password);
    saved = await read<SetupEditing>();
    assert.ok(saved.draft.chambers.find(chamber => chamber.class === 'customer')?.bylawSections?.some(link => link.sectionId === section('2.7').id));
    await page.getByRole('radio',{name:/Weighted chamber shares/}).check();
    const help = button('Help: Configure the voting policy');
    await expect(help).toBeVisible();
    await capture('voting-policy','Choose weighted chamber shares and find the help button beside Voting policy');
    await help.press('Enter');
    const guide = page.getByRole('dialog',{name:'Configure the voting policy',exact:true});
    await expect(guide.getByRole('heading',{name:'Weighted chamber shares',exact:true})).toBeVisible();
    await expect(guide.getByRole('heading',{name:'Chamber consent',exact:true})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(help).toBeFocused();
    await open('review');
    await expect(button('Record founding setup')).toBeDisabled();
    await capture('review','Review the exact inputs and incomplete approval evidence');

    const configuredChambers: Configuration['chambers'] = saved.draft.chambers.map(({class:key}) => ({
      class:key,participation:'included',relativeWeight:'0.25',consentRequired:true,weightBy:'eligible_member',
      approval:{basisPoints:6000,comparison:'at_least'},quorum:{basisPoints:5000,comparison:'at_least'},quorumBy:'eligible_slots',
      approvalDenominator:'all_cast_weight',
    }));
    const configuration: Configuration = {method:'weighted_class_share',chambers:configuredChambers,
      approval:{basisPoints:6000,comparison:'at_least'},requireAllClassQuorums:true,multiClass:'one_slot_total',
      allowAbstention:true,tallyVisibility:'members_after_finalization',effectiveTiming:'scheduled_in_ballot'};
    const sample = {expectedRevision:saved.revision,chamberRegistrySha256:saved.chamberRegistrySha256,
      chambers:configuredChambers.map(({class:key}) => ({class:key,eligibleSlots:1,eligibleWeight:'1',castSlots:1,approve:'1',reject:'0',abstain:'0'}))};
    await write('/voting-policy/evaluations',{...sample,configuration});
    await write('/voting-policy/evaluations',{...sample,configuration:{...configuration,method:'chamber_consent'}});
    const base = () => ({configurationId:saved.votingConfiguration?.id ?? null,chamberRegistrySha256:saved.chamberRegistrySha256});
    await save(saved.draft,{votingConfiguration:{base:base(),configuration:{...configuration,method:'chamber_consent',
      chambers:configuredChambers.map(chamber => ({...chamber,consentRequired:false}))}}});
    await open('voting-policy');
    await button('Save draft').click();
    await expect(page.getByRole('status')).toContainText('saved as a draft');
    await open('review');
    await expect(page.locator('.review-list')).toContainText('Check Require consent for at least one participating chamber.');
    await button('Edit voting policy').click();
    await page.getByRole('checkbox',{name:'Require consent from Suppliers',exact:true}).check();
    await button('Save and continue').click();
    await expect(heading('Voting configuration approval')).toBeVisible();
    saved = await read<SetupEditing>();
    await save(saved.draft,{votingConfiguration:{configuration,base:base()}});
    const config = saved.votingConfiguration!;
    assert.ok(config.rules);
    assert.equal((await read<SetupEditing['votingConfiguration']>('/voting-configurations/' + config.id))!.id, config.id);

    for (const viewport of [{width:1440,height:868},{width:390,height:854}]) {
      await page.setViewportSize(viewport);
      await open('review');
      const ratifiedOn = page.getByLabel('Ratified on',{exact:true});
      const reference = page.getByLabel('Approval reference',{exact:true});
      const approvedOn = page.getByLabel('Approved on',{exact:true});
      const policyReference = page.getByLabel('Configuration approval reference',{exact:true});
      await ratifiedOn.fill('2026-12-04');
      await reference.fill('Unsaved test minutes, item 4');
      await approvedOn.fill('2026-12-05');
      await policyReference.fill('Unsaved test resolution, item 2');
      await checkHelp('Record founding approvals','If either approval is pending',viewport.width === 390 ? 'button' : 'escape');
      await expect(ratifiedOn).toHaveValue('2026-12-04');
      await expect(reference).toHaveValue('Unsaved test minutes, item 4');
      await expect(approvedOn).toHaveValue('2026-12-05');
      await expect(policyReference).toHaveValue('Unsaved test resolution, item 2');
      assert.equal((await read<SetupEditing>()).revision,saved.revision);
      await open('review');
      await button('Edit voting policy').click();
      await expect(heading('Voting policy')).toBeVisible();
      await expect(page.getByRole('textbox',{name:'Suppliers relative weight',exact:true})).toBeEditable();
      await open('review');
      await page.getByRole('link',{name:'Read exact configuration',exact:true}).click();
      await expect(heading(`Voting configuration ${config.number}`)).toBeVisible();
      const table = page.getByRole('table');
      for (const {name} of chambers) await expect(table.getByRole('rowheader',{name,exact:true})).toBeVisible();
      const weight = table.getByRole('textbox',{name:'Suppliers relative weight',exact:true});
      await expect(weight).toHaveValue('0.25');
      await expect(weight).toBeDisabled();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      await page.getByRole('link',{name:'Edit voting policy',exact:true}).click();
      await expect(heading('Voting policy')).toBeVisible();
      await expect(weight).toHaveValue('0.25');
      await expect(weight).toBeEditable();
      await expect(button('Test with sample votes')).toBeEnabled();
      const supplierRule = page.getByRole('group',{name:'Suppliers',exact:true});
      const approvalCounts = supplierRule.getByRole('combobox',{name:/^Approval counts/});
      await expect(approvalCounts).toHaveAccessibleDescription(/share of the selected votes or voting power/);
      await page.getByText('Abstentions, ties, and members in multiple chambers',{exact:true}).click();
      for (const [name, description] of [
        ['Eligible in multiple chambers', /vote in one of them or in each/],
        ['Tally visibility', /combined vote totals for each chamber after finalization/],
        ['Effective timing', /becomes the version in force/],
      ] as const) {
        await expect(page.getByRole('combobox',{name,exact:true})).toHaveAccessibleDescription(description);
      }
      const abstention = page.getByRole('checkbox',{name:'Offer abstention',exact:true});
      await expect.poll(async () => (await abstention.boundingBox())?.width).toBe(16);
      await expect.poll(async () => (await abstention.boundingBox())?.height).toBe(16);
      await expect(abstention).toHaveAccessibleDescription(/cast abstention counts toward quorum/);
      await abstention.uncheck();
      await expect(abstention).toHaveAccessibleDescription(/skips the ballot adds no turnout/);
      await page.getByRole('radio',{name:/^Chamber consent/}).check();
      await expect(table.getByText('Calculated share',{exact:true})).toHaveCount(0);
      const consent = table.getByRole('checkbox',{name:'Require consent from Suppliers',exact:true});
      await expect(consent).toBeChecked();
      await expect.poll(async () => (await consent.boundingBox())?.width).toBe(16);
      await consent.uncheck();
      await help.click();
      await expect(guide).toBeVisible();
      await expect(guide).toContainText('An empty required chamber prevents quorum.');
      for (const topic of ['Approval counts','Abstentions and ties','Separate member approvals',
        'Eligible in multiple chambers','Tally visibility','Effective timing']) {
        await expect(guide.getByRole('heading',{name:topic,exact:true})).toBeVisible();
      }
      for (const detail of ['Once Teamseed accepts your vote', 'still give you at most one vote there',
        'Only people authorized to finalize the ballot', 'public decision page currently shows the outcome',
        'when the operator finalizes the ballot if that happens later']) {
        await expect(guide).toContainText(detail);
      }
      await expect(guide).toContainText('5 of 7 equals 71.43%');
      await expect(guide).toContainText('one abstention meet quorum');
      if (viewport.width < 620) {
        await expect.poll(() => guide.evaluate(dialog => Math.abs(dialog.getBoundingClientRect().bottom - window.innerHeight))).toBeLessThanOrEqual(1);
      }
      await guide.getByRole('button',{name:'Close',exact:true}).click();
      await expect(help).toBeFocused();
      await expect(consent).not.toBeChecked();
      await expect(abstention).not.toBeChecked();
      await abstention.check();
      await expect(abstention).toHaveAccessibleDescription(/cast abstention counts toward quorum/);
      await page.getByRole('radio',{name:/^Weighted chamber shares/}).check();
      await expect(weight).toHaveValue('0.25');
      await page.getByRole('radio',{name:/^Chamber consent/}).check();
      await expect(consent).not.toBeChecked();
      if (viewport.width === 1440) {
        await consent.check();
        await page.locator('summary').filter({hasText:/^Separate member approvals$/}).click();
        await expect(page.getByText(/such as a separate patron-member tally/)).toBeVisible();
        await page.getByRole('combobox',{name:/^Bylaw section/}).selectOption(section('4.3').id);
        await button('Link separate approval').click();
        await button('Test with sample votes').click();
        const suppliers = page.getByRole('region',{name:'Sample votes',exact:true}).getByRole('group',{name:'Suppliers',exact:true});
        for (const label of ['Eligible slots','Approve','Reject','Abstain']) await suppliers.getByLabel(label,{exact:true}).fill('0');
        await button('Test policy').click();
        await expect(heading('Quorum was not met in this test')).toBeVisible();
        const scenarios = [['decisive_cast_weight','71.43%','Adopted'],['all_cast_weight','62.5%','Adopted'],['eligible_weight','50%','Rejected']];
        for (const [base, percent, outcome] of scenarios) {
          await approvalCounts.selectOption(base);
          await button('Test with sample votes').click();
          for (const [label,value] of [['Eligible slots','10'],['Approve','5'],['Reject','2'],['Abstain','1']]) {
            await suppliers.getByLabel(label,{exact:true}).fill(value);
          }
          await button('Test policy').click();
          await expect(heading(outcome + ' in this test')).toBeVisible();
          const tally = page.getByRole('region',{name:'Sample votes',exact:true}).getByRole('status');
          await expect(tally.getByRole('listitem').filter({hasText:'Suppliers'})).toContainText(percent + ' approval');
          await expect(tally).toContainText('One separate approval still needs verification.');
        }
        await approvalCounts.selectOption('decisive_cast_weight');
        await button('Test with sample votes').click();
        for (const [label,value] of [['Eligible slots','10'],['Approve','4'],['Reject','0'],['Abstain','1']]) {
          await suppliers.getByLabel(label,{exact:true}).fill(value);
        }
        await button('Test policy').click();
        await expect(heading('Adopted in this test')).toBeVisible();
        await suppliers.getByLabel('Abstain',{exact:true}).fill('0');
        await button('Test policy').click();
        await expect(heading('Quorum was not met in this test')).toBeVisible();
      }
    }
    await page.setViewportSize({width:1440,height:868});
    assert.equal((await read<SetupEditing>()).revision,saved.revision);

    const grant = await write<Grant>('/draft-grants',{expectedRevision:saved.revision,agentId:agent.id,documents:['bylaws','voting_configuration']},201);
    const exactClause = section('4.5');
    const payload = { grantId:grant.id,idempotencyKey:randomUUID(),bylaws:{baseDraftId:draft2,changes:[{
      op:'replace',sectionId:exactClause.id,expectedSha256:exactClause.sha256,
      markdown:sectionText(original,exactClause).trimEnd() + ' A founder compares the exact revision.\n\n',
    }]},votingConfiguration:{base:{configurationId:config.id,chamberRegistrySha256:saved.chamberRegistrySha256},rules:config.rules}};
    const {client,transport} = sandboxMcpClient(tokens.mcp,new URL(origin + '/mcp'));
    try {
      await client.connect(transport);
      assert.deepEqual((await client.listTools()).tools.map(tool => tool.name),['teamseed_submit_founding_draft_suggestion']);
      const reply = await client.callTool({name:'teamseed_submit_founding_draft_suggestion',arguments:payload});
      const suggestion = reply.structuredContent?.result as SuggestionReceipt;
      assert.ok(suggestion?.id,JSON.stringify(reply.structuredContent));
      assert.equal(suggestion.baseDrafts.bylaws,draft2);
      assert.equal(suggestion.votingConfigurationBase?.configurationId,config.id);
      await page.goto(origin + suggestion.reviewPath);
      await expect(page.getByText('A founder compares the exact revision.',{exact:false}).first()).toBeVisible();
    } finally { await client.close(); }
    assert.equal((await read<SetupEditing>()).documentDrafts.bylaws,draft2);

    const notes = saved.draft.bylaws!.sections.find(row => row.entryKind === 'notes')!;
    await open('review');
    await saveFoundingEvidence(page);
    await resolveFoundingNotes(page,notes.id);
    saved = await read<SetupEditing>();
    const finalBylaws = saved.documentDrafts.bylaws!;
    assert.notEqual(finalBylaws,draft2);
    assert.equal((await read<Snapshot>(bylawDrafts + '/' + draft2)).document.bodyMarkdown,original);
    const latestConfiguration = await write<SetupEditing>('/draft',{expectedRevision:saved.revision,draft:saved.draft,
      votingConfiguration:{configuration,base:{configurationId:config.id,chamberRegistrySha256:saved.chamberRegistrySha256}}},200,'PUT');
    saved = latestConfiguration;
    if (process.env.TEAMSEED_FOUNDING_AMENDMENTS) { await configureAmendmentRule(page, origin!); saved = await read<SetupEditing>(); }
    const finalConfiguration = saved.votingConfiguration!;
    await open('review');
    await saveFoundingEvidence(page);
    saved = await read<SetupEditing>();
    const completion = {expectedRevision:saved.revision,purposeAndObjectivesSha256:saved.purposeAndObjectivesSha256,
      bylawsDraftId:finalBylaws,chamberRegistrySha256:saved.chamberRegistrySha256,votingConfigurationId:finalConfiguration.id,confirmRatified:true};
    await write('/complete',{...completion,bylawsDraftId:draft2},409);
    const recorded = await recordFoundingThroughReview(page);
    const key = (await recorded.request().allHeaders())['idempotency-key'];
    await expect(page).toHaveURL(origin + '/setup');
    const { receipt } = await read<{ receipt: FoundingReceipt }>();
    assert.equal(receipt.recordedInputs?.configurationId,finalConfiguration.id);
    assert.equal(receipt.recordedInputs?.objectives.length,3);
    assert.equal(receipt.recordedInputs?.chambers.length,4);
    assert.deepEqual(await write<FoundingReceipt>('/complete',completion,200,'POST',key),receipt);
    await expect(heading('Founding receipt')).toBeVisible();
    await checkHelp('Use the founding receipt','preserves the founding inputs');
    await verifyFoundingReceipt(page, receipt, await read<Snapshot>(bylawDrafts + '/' + finalBylaws));
    if (process.env.TEAMSEED_FOUNDING_AMENDMENTS) await verifyAmendmentWorkflow(browser, context, page, receipt, provider);
    passed = true;
  } catch (error) {
    const diagnostics = '.teamseed/visual/' + process.env.TEAMSEED_AUDIT_PROJECT;
    await mkdir(diagnostics,{recursive:true});
    await page.screenshot({path:diagnostics + '/founding-failure.png',fullPage:true}).catch(() => {});
    if (browserErrors.length) console.error('Browser errors', browserErrors);
    throw error;
  } finally {
    await browser.close();
    if (passed) { await entryVisuals.finish(true); await visuals.finish(true); }
    else { await entryVisuals.finish(false).catch(() => {}); await visuals.finish(false).catch(() => {}); }
  }
});
