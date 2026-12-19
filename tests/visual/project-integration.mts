import { mkdir, readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { readCatalog, isProjectReference } from './catalog.mts';
import { collected, evaluatePage, writeReport } from './report.mts';
import { artifacts } from './session.mts';
import { sql } from './db.mts';
import { withProfileNames } from './profile-names.ts';
import { withReferenceTime } from './reference-time.mts';
import { signInRiverbend } from './scenarios/riverbend-ballot-fixture.mts';
import { verify, verifyCopiedCitation } from './scenarios/screen.mts';
import { dashboard, guide, intake, projectAdoption, projectReport, projectReportingNames, stageProjectVisual, supplier, visualProjectState } from './scenarios/project-integration-fixture.mts';

const root = 'docs/project-integration-mockups/work/';
const progress = '/work/progress';
const measures = progress + '/measures';
const dir = progress + '/projects';
const profile = dir + '/' + intake;
const strategy = '/work/knowledge/' + supplier + '/progress';
const view = strategy + '?tab=projects';
const link = view + '&action=link';
const updateView = strategy + '?tab=updates';
const projectHeading = 'Application intake automation';
const exact = updateView + '&projectId=' + intake + '&updateId=' + projectReport;
const screen = (file) => ({ 1440: root + file + '.png', 390: root + file + '-mobile.png' });
const byHeading = (name) => (page) => expect(page.getByRole('heading', { name, exact: true }).first()).toBeVisible();
const byText = (value) => (page) => expect(page.getByRole('main').getByText(value, { exact: true }).first()).toBeVisible();
const byStatus = (value) => (page) => expect(page.getByRole('main').getByRole('status').filter({ hasText: value }).first()).toBeVisible();
const all = (path, text) => async (page) => {
  await byHeading(text)(page);
  await expect(page.getByRole('navigation', { name: 'Progress pages' }).getByRole('link', { name: 'Projects' })).toHaveAttribute('href', path);
};
const fieldOverview = page => page.locator('.project-overview-editor [contenteditable=true]');
const undoOverviewEdit = (text) => async (page) => {
  await page.getByRole('radio', { name: /^Undo / }).click();
  await expect(fieldOverview(page)).not.toContainText(text);
};
const caseFor = (parent, name, path, check, settings = {}) => ({
  state: name, role: 'operator', path, mockup: screen(parent + '/' + name),
  check, before: () => visualProjectState(), ...settings,
});

const directories = [
  caseFor('progress/projects', 'index', dir, all(dir, 'Projects')),
  caseFor('progress/projects', 'empty', dir, byHeading('No projects yet'), { before: () => visualProjectState({ archive: 'all' }) }),
  caseFor('progress/projects', 'no-matches', dir + '?query=warehouse', byHeading('No matching projects')),
  caseFor('progress/projects', 'archived', dir + '?state=archived', byHeading(projectHeading), { before: () => visualProjectState({ archive: 'intake' }) }),
];
const newForms = [
  caseFor('progress/projects/new', 'index', dir + '/new', async page => {
    await byHeading('New project')(page);
    await expect(fieldOverview(page)).toBeVisible();
  }),
  caseFor('progress/projects/new', 'validation', dir + '/new', async page => {
    await page.getByRole('textbox', { name: 'Project name' }).fill('Supplier guide refresh');
    await page.getByRole('textbox', { name: 'What does this project deliver?' }).fill('Update the application checklist and explain the review process.');
    await page.getByRole('textbox', { name: 'Project tracker URL' }).fill('http://github.com/riverbend-example/supplier-guide');
    await page.getByLabel('Owning working group').selectOption({ label:'Operations' });
    const markdown = fieldOverview(page);
    await markdown.pressSequentially('### Scope');
    await markdown.press('Enter');
    await page.keyboard.insertText('Update the ');
    await markdown.press('ControlOrMeta+B');
    await page.keyboard.insertText('application checklist');
    await markdown.press('ControlOrMeta+B');
    await page.keyboard.insertText(' and explain who to contact during review.');
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.locator('#tracker-error')).toContainText('starts with https://');
    await expect(fieldOverview(page)).toContainText('application checklist');
  }, { after: undoOverviewEdit('and explain who to contact during review.') }),
];

const directory = 'knowledge/doc_supplier_onboarding/progress';
const projects = [
  caseFor(directory, 'with-projects', strategy, async page => {
    await byHeading('Commitments in force')(page);
    await expect(page.getByRole('link', { name:'View adoption decision' })).toHaveAttribute('href', '/work/governance/decisions/' + projectAdoption);
    await expect(page.getByRole('navigation', { name: 'Strategy progress' }).getByRole('link', { name:'Projects' })).toHaveAttribute('href', view);
    await expect(page.getByRole('region', { name:'Strategy updates' }).getByRole('article')).toHaveCount(1);
  }, { before: () => visualProjectState({ overviewReport: true }) }),
  caseFor(directory, 'projects', view, async page => {
    await expect(page.getByRole('link', { name: projectHeading, exact: true }).first()).toHaveAttribute('href', profile);
    await expect(page.getByRole('link', { name: 'Manage link for Supplier status dashboard' })).toHaveAttribute('href', view + '&action=manage&projectId=' + dashboard);
  }),
  caseFor(directory, 'projects-reader', view, async page => {
    await byHeading(projectHeading)(page);
    await expect(page.getByRole('link', { name: /Manage link for/ })).toHaveCount(0);
  }, { role: 'reader' }),
  caseFor(directory, 'no-linked-projects', view, byText('No projects are linked to this strategy.'), { before: () => visualProjectState({ link:'none', attributed:false }) }),
  caseFor(directory, 'link-project', link, async page => {
    await page.getByRole('searchbox').fill('supplier');
    await page.getByRole('radio', { name: /Supplier guide refresh/ }).check();
    await page.getByRole('textbox', { name: 'How does this project support the strategy?' }).fill('Reduce rework by making the application checklist clear.');
    await page.getByRole('textbox', { name: 'How does this project support the strategy?' }).blur();
    await page.mouse.move(0, 0);
    await expect(page.getByRole('button', { name: 'Link project', exact:true })).toBeEnabled();
  }),
  caseFor(directory, 'no-matching-projects', link, async page => {
    await page.getByRole('searchbox').fill('warehouse');
    await byText('No available projects match the search.')(page);
    await expect(page.getByRole('button', { name: 'Link project', exact:true })).toBeDisabled();
    await page.getByRole('searchbox').blur();
  }),
  caseFor(directory, 'created-project-selected', link + '&projectId=' + guide + '&saved=created', async page => {
    await byStatus('Supplier guide refresh was created and is ready to link.')(page);
    await expect(page.getByRole('radio', { name: /Supplier guide refresh/ })).toBeChecked();
    await expect(page.getByText('Searching projects…', { exact:true })).toHaveCount(0);
  }),
  caseFor(directory, 'project-linked', view + '&saved=linked', async page => {
    await byStatus('Project linked to Supplier onboarding.')(page);
    await expect(page.getByRole('region', { name:'Projects', exact:true }).getByRole('heading', { level:3 }))
      .toHaveText([projectHeading, 'Supplier status dashboard', 'Supplier guide refresh']);
  }, { before:() => visualProjectState({ link:'linked' }) }),
  caseFor(directory, 'manage-link', view + '&action=manage&projectId=' + intake, async page => {
    await expect(page.getByRole('textbox', { name: 'How does this project support the strategy?' })).toHaveValue('Route complete applications to a named reviewer.');
  }),
  caseFor(directory, 'unlink-project', view + '&action=unlink&projectId=' + intake, byHeading('Unlink this project?')),
  caseFor(directory, 'project-unlinked', view + '&saved=unlinked', async page => {
    await byStatus('Project unlinked. Its past updates are still available.')(page);
    await expect(page.getByRole('link', { name:'Open exact update' })).toBeVisible();
  }, { before: () => visualProjectState({ link:'unlinked' }) }),
  caseFor(directory, 'no-project-updates', updateView + '&projectId=' + guide, byText('No updates have been reported for this project on this strategy.'),
    { role:'reader', before: () => visualProjectState({ link:'linked' }) }),
  caseFor(directory, 'project-update', exact, async page => {
    const updates = page.getByRole('region', { name:'Strategy updates' });
    await expect(updates.getByLabel('Project', { exact:true })).toHaveValue(intake);
    await expect(updates.getByRole('status').filter({ hasText:'Viewing the exact update' })).toBeVisible();
    const article = page.getByRole('article', { name:'Cited update' });
    await expect(article).toBeFocused();
    await expect(article.getByRole('link', { name: projectHeading })).toHaveAttribute('href', profile);
    await expect(article.getByRole('link', { name: 'Supplier onboarding v4' })).toBeVisible();
  }, {
    isolated: true,
    after: (page) => verifyCopiedCitation(page, page.getByRole('article', { name:'Cited update' }),
      `teamseed://documents/${supplier}/progress-updates/${projectReport}`),
  }),
];

const profilesRoot = 'progress/projects/' + intake;
const profiles = [
  caseFor('progress/projects/' + guide, 'created', dir + '/' + guide + '?saved=created', async page => {
    await byStatus('Project created.')(page);
    await byText('No project updates have been reported.')(page);
  }),
  caseFor(profilesRoot, 'index', profile, async page => {
    await byHeading('Project overview')(page);
    await expect(page.getByRole('region', { name:'Linked strategies' }).getByRole('heading', { level:3 }))
      .toHaveText(['Supplier onboarding', 'Membership application quality']);
    await expect(page.getByRole('link', { name:'Application review time', exact:true })).toHaveAttribute('href', '/work/progress/measures/measure_supplier_review_duration');
    await expect(page.getByRole('link', { name:'Open project tracker' })).toHaveAttribute('href','https://github.com/riverbend-example/supplier-intake');
  }, { after: async page => {
    await page.getByRole('link', { name:'Open exact update' }).click();
    await expect(page).toHaveURL(exact);
    await expect(page.getByRole('article', { name:'Cited update' })).toBeFocused();
    await expect(page.getByRole('combobox', { name:'Project', exact:true })).toHaveValue(intake);
  } }),
  caseFor(profilesRoot, 'no-overview', profile, async page => {
    await byHeading('Linked strategies')(page);
    await expect(page.getByRole('heading', { name:'Project overview' })).toHaveCount(0);
  }, { before: () => visualProjectState({ overview:false }) }),
  caseFor(profilesRoot, 'reader', profile, async page => {
    await byHeading('Project overview')(page);
    await expect(page.locator('nav[aria-label="Workspace"] a[href="/work/admin"]')).toHaveCount(1);
    await expect(page.getByRole('link', { name:'Edit project' })).toHaveCount(0);
    await expect(page.getByText('Reporting setup', { exact:true })).toHaveCount(0);
  }, { role:'profile-reader' }),
  caseFor(profilesRoot, 'reporting-setup', profile + '?reporting=1', async page => {
    await byText('Copy project ID')(page);
    await expect(page.getByRole('link', { name:'Edit project' })).toHaveCount(0);
  }, { role:'reporter', after: page => verifyCopiedCitation(page, page.locator('.project-reporting'), intake,
    { label:'Copy project ID', confirmation:'Project ID copied.' }) }),
  caseFor(profilesRoot, 'edit', profile + '?edit=1', page => expect(fieldOverview(page)).toContainText('Check submissions for missing documents')),
  caseFor(profilesRoot, 'stale-edit', profile + '?edit=1', async page => {
    const markdown = fieldOverview(page);
    await expect(markdown).toContainText('Check submissions for missing documents');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await markdown.evaluate(async (editor) => {
      const draft = editor.cloneNode(true);
      if (draft.lastElementChild?.matches('p') && !draft.lastElementChild.textContent.trim()) draft.lastElementChild.remove();
      const html = draft.innerHTML + '<p><strong>Next:</strong> pilot the checklist with five suppliers.</p>';
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type:'text/html' }) })]);
    });
    await markdown.focus();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('ControlOrMeta+V');
    await expect(markdown.getByRole('listitem')).toHaveCount(3);
    await expect(markdown.getByText('pilot the checklist with five suppliers.')).toBeVisible();
    sql(`UPDATE progress_projects SET revision = 2 WHERE id = '${intake}';`);
    await page.getByRole('button', { name:'Save project' }).click();
    await expect(page.getByRole('alert')).toContainText('changed while you were editing');
    await expect(fieldOverview(page)).toContainText('pilot the checklist');
  }, { after: undoOverviewEdit('pilot the checklist with five suppliers.') }),
  caseFor(profilesRoot, 'archive', profile + '?archive=review', byHeading('Before you archive')),
  caseFor(profilesRoot, 'archived', profile + '?saved=archived', byStatus('Project archived.'), { before: () => visualProjectState({ archive:'intake' }) }),
  caseFor(profilesRoot, 'restored', profile + '?saved=restored', byStatus('Project restored.')),
  caseFor(profilesRoot, 'unavailable', profile, byHeading('This project is unavailable'), { role:'unrelated', status:404 }),
];

const cases = {
  progress: [caseFor('progress','overview-with-projects',progress, async page => {
    await all(dir,'Progress')(page);
    await expect(page.getByRole('region', { name:'Latest updates' }).getByRole('listitem')).toHaveCount(2);
  }, { before: () => visualProjectState({ attributed:false }) })],
  measures: [
    caseFor('progress/measures','with-projects',measures,all(dir,'Measures')),
    caseFor('progress/measures','supplier-onboarding-with-projects',measures + '?strategyId=' + supplier,
      async page => expect(page.getByRole('button',{ name: 'Strategy: Supplier onboarding' })).toBeVisible()),
  ],
  'strategy-progress': projects,
  projects: directories,
  'project-new': newForms,
  project: profiles,
};

if (process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative' || process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse') {
  throw new Error('Use npm run audit -- neutral-visual node tests/visual/project-integration.mts.');
}
const selected = process.argv.slice(2);
if (selected.some(id => !Object.hasOwn(cases,id))) throw new Error('Unknown project integration page.');
await mkdir(artifacts('.'), { recursive: true });
const people = await stageProjectVisual();
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const reports = [];
await withProfileNames(projectReportingNames, () => withReferenceTime('2026-12-29T17:00:00Z', async () => {
  const catalog = await readCatalog();
  for (const page of catalog.filter(item => Object.hasOwn(cases,item.id) && (!selected.length || selected.includes(item.id)))) {
    let interactions = true;
    try {
      await verify({ slug:page.id, variant:'project-integration', cases:cases[page.id], desktop:[1440,900], mobileHeight:844, desktopContext:true,
        partialRaster: page.id !== 'strategy-progress',
        authenticate: (browserPage, destination, role) => signInRiverbend(browserPage, destination, people[role]) });
    } catch (error) {
      interactions = false;
      console.error(error);
    }
    const result = evaluatePage({ ...page, screens:page.screens.filter(isProjectReference) }, await collected(page.id), interactions, exceptions);
    reports.push(result);
    await writeReport(reports);
    console.log(page.id, result.closes ? 'closed' : 'open');
  }
}));
console.log('Project visual report:', artifacts('report.md').pathname);
process.exitCode = reports.every(report => report.closes) ? 0 : 1;
