import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { artifacts } from './session.mts';
import { readReference } from './catalog.mts';
import { compareImages } from './images.mts';

const pair = (folder, wide, compact = wide + '-mobile') =>
  ({ 1440: `docs/mockups/${folder}/${wide}.png`, 390: `docs/mockups/${folder}/${compact}.png` });
const defaults = (folder) => pair(folder, 'index', 'mobile');
const mapStates = (folder, states) => Object.fromEntries(states.map((state) => [state, pair(folder, state)]));

const preview = 'work/admin/publications/previews/preview_supplier_onboarding_v4';
const maps = {
  'admin-publications': ['live-latest', 'operator', {
    default: defaults('work/admin/publications'),
    ...mapStates('work/admin/publications', ['edition-management', 'edition-withdrawn', 'publication-queue',
      'select-decision', 'select-document', 'withdraw-edition']),
  }],
  'publication-preview': ['preview-approved-014', 'operator', {
    ...mapStates(preview, ['published', 'waiting']),
    ready: defaults(preview),
    changed: pair(preview, 'preview-changed'),
    expired: pair(preview, 'preview-expired'),
    decision: pair(preview + '_decision', 'decision-preview'),
    renewed: pair(preview + '_renewed', 'preview-renewed'),
    'updated-projection': pair(preview + '_renewed', 'preview-updated-projection'),
  }],
};

async function attach(page, entries) {
  const folder = artifacts(`captures/${page}/imported/`);
  await mkdir(folder, { recursive: true });
  const rows = [];
  for (const entry of entries) {
    const { mockup, actual, state, viewport: { width } } = entry;
    const expected = await readReference(mockup);
    const difference = new URL(state + '-' + width + '-diff.png', folder).pathname;
    const comparison = await compareImages(mockup, actual, difference);
    rows.push({ ...entry, referenceDigest: expected.digest, comparison, diff: comparison.matches ? undefined : difference });
  }
  await writeFile(new URL('results.json', folder), JSON.stringify(rows, null, 2));
}

export async function importPublication(page, scenario) {
  const mapping = maps[page];
  if (!mapping) return;
  const [directory, role, references] = mapping;
  const source = artifacts(`publication/${directory}/`);
  let evidence;
  try { evidence = JSON.parse(await readFile(new URL('verified.json', source), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  await attach(page, evidence.flatMap((entry) => {
    const { state, width } = entry;
    const mockup = references[state]?.[width];
    if (!mockup || entry.fromFirstRun) return [];
    return [{ state, role, mockup, path: entry.path ?? entry.location, fixture: directory,
      scenario, viewport: { width, height: entry.height ?? (width === 1440 ? 868 : 844) }, renderer: entry.renderer,
      actual: new URL(`${state}-${width}.png`, source).pathname }];
  }));
}

export async function importBrowser(page) {
  const fixtures = {
    workspace: [
      ['default','supplier','index'], ['vote-received','supplier','vote-received'], ['agent-draft-ready','employee','agent-draft-ready'],
    ],
    'membership-request': [['representation-changed','employee','representation-changed']],
  }[page];
  if (!fixtures) return;
  const root = artifacts(`browser/${page}/`);
  let source;
  try { source = await readdir(root, { recursive: true }); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  const rows = [];
  for (const [state, role, file] of fixtures) {
    const prefix = page === 'workspace' ? 'home-' : '';
    const references = page === 'workspace'
      ? pair('work', file, file === 'index' ? 'mobile' : file + '-mobile')
      : pair('work/account/membership', file);
    for (const width of [1440,390]) {
      const filename = source.find((name) => name.endsWith(`/${prefix}${state}-${width}.png`));
      if (!filename) continue;
      const { height } = await readReference(references[width]);
      rows.push({ state, role, path: page === 'workspace' ? '/work' : '/work/account/membership',
        viewport: { width, height },
        scenario: page === 'workspace' ? 'Ballot and proposal Playwright journeys' : 'Former representative Playwright journey',
        mockup: references[width], fixture: 'fresh browser scenario', actual: new URL(filename, root).pathname });
    }
  }
  if (rows.length) await attach(page, rows);
}
