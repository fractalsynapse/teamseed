import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { importBrowser, importPublication } from './import-captures.mts';
import { isChamberAdmissionReference, isFoundingPolicyReference, isRiverbendPolicyReference, isFoundingReference, isFoundingHandoffReference, isFoundingLongDraftReference, isProjectReference, isPeopleMembershipReference, readCatalog } from './catalog.mts';
import { openDatabaseSnapshots } from './database-snapshots.mts';
import { commandsFor, fixtureParent, pagesFor } from './plan.mts';
import { collected, evaluatePage, writeReport } from './report.mts';
import { artifacts, visualEnvironment, websiteVisualOrigin } from './session.mts';

const requested = process.argv.slice(2);
const catalog = await readCatalog();
if (requested.includes('--inventory')) {
  console.log(JSON.stringify(catalog, null, 2));
} else {
  if (requested.includes('founding-setup')) {
    throw new Error('Run founding-visual on an unclaimed installation and the retained receipt scenario separately. See docs/local-development.md.');
  }
  if (requested.includes('public-fallback')) {
    throw new Error('Run tests/visual/phase-6-fallback.mts under both neutral-visual and phase-4-website for the two approved Teamseed profiles.');
  }
  const projectOnly = catalog.filter(({ screens }) => screens.length > 0 && screens.every(isProjectReference));
  if (projectOnly.some(({ id }) => requested.includes(id))) {
    throw new Error('Run project references with npm run audit -- neutral-visual node tests/visual/project-integration.mts.');
  }
  if (requested.includes('admin-membership-subject')) {
    throw new Error('Run the Riverbend People gate with npm run audit -- founding node --test tests/acceptance/people-memberships.test.mts.');
  }
  const website = websiteVisualOrigin();
  const { project } = visualEnvironment();
  const parent = resolve('.teamseed/visual');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(resolve(parent, project + '-'));
  process.env.TEAMSEED_VISUAL_RUN_DIR = root;
  await mkdir(artifacts('logs/'), { recursive: true });
  const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
  const initializedCatalog = catalog.filter(({ id, websiteOwned }) =>
    id !== 'admin-membership-subject' && id !== 'founding-setup' && id !== 'public-fallback' && (website || !websiteOwned))
    .filter(page => !page.screens.length || page.screens.some(screen => !isProjectReference(screen))).map(page => ({
      ...page, screens: page.screens.filter(screen => !isFoundingReference(screen) && !isChamberAdmissionReference(screen) &&
        !isFoundingHandoffReference(screen) && !isFoundingLongDraftReference(screen) && !isProjectReference(screen) && !isPeopleMembershipReference(screen) &&
        !isFoundingPolicyReference(screen) && !isRiverbendPolicyReference(screen)
        && !(page.id === 'public-record' && screen.file.startsWith('docs/knowledge-xml-mockups/'))),
    }));
  const pages = pagesFor(initializedCatalog, requested);
  const results = pages.map((page) => evaluatePage(page, [], false, exceptions, false));
  await writeReport(results);
  console.log(`Visual acceptance report: ${root}/report.md`);
  console.log('Use the first-run and retained receipt audits in docs/local-development.md for founding setup.');
  console.log('Run npm run audit -- neutral-visual node tests/visual/project-integration.mts for project integration.');
  console.log('Run npm run audit -- founding node --test tests/acceptance/people-memberships.test.mts for People & memberships.');
  console.log('Use the separate website and Teamseed fallback profile runs for their approved references.');
  if (pages.some(({ id }) => id === 'public-record')) {
    console.log('Verify the built-in and website public XML references with knowledge-xml-gate.mts --public.');
  }
  if (pages.some(({ id }) => id === 'document-version')) {
    console.log('Run the separate retained founding and Riverbend policy reader checks in docs/voting-policy-reader-review.md.');
  }
  const snapshots = await openDatabaseSnapshots();
  const parentPages = new Set(pages.map(({ id }) => fixtureParent(id)));
  let available = 'baseline';
  try {
    snapshots.capture(available);
    for (const [pageIndex, page] of pages.entries()) {
      console.log(`Checking ${page.id}`);
      const commands = commandsFor(page.id);
      const fixture = commands.length ? fixtureParent(page.id) ?? 'baseline' : undefined;
      if (fixture && available !== fixture) await snapshots.restore(fixture);
      const checks = [];
      let succeeded = commands.length > 0;
      for (const [index, [command, ...args]] of commands.entries()) {
        const scenario = args.at(-1) ?? command;
        const env = { ...process.env, TZ: 'UTC', TEAMSEED_VISUAL_SCENARIO: [command, ...args].join(' '),
          TEAMSEED_PROPOSAL_FIXTURE_SUFFIX: `-approved-014-${project}` };
        const log = `logs/${page.id}-${index + 1}.log`;
        const invocation = command === 'npx' || args.includes('npx') ? [...args, '--output', artifacts(`browser/${page.id}/${index}/`).pathname] : args;
        const run = spawnSync(command, invocation, { env, encoding: 'utf8', timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
        await writeFile(artifacts(log), [run.stdout, run.stderr, run.error?.message].filter(Boolean).join('\n'));
        checks.push({ command: [command, ...args], exitCode: run.status, signal: run.signal ?? undefined, log });
        if (run.status !== 0) {
          console.error(`${page.id} scenario failed (${scenario}). See ${log}`);
          succeeded = false;
        }
      }
      try {
        await importPublication(page.id, commands.map((command) => command.join(' ')).join(' then '));
        await importBrowser(page.id);
      } catch (error) {
        console.error(page.id, 'capture import failed:', error.message);
        const log = `logs/${page.id}-capture-import.log`;
        await writeFile(artifacts(log), String(error));
        checks.push({ command: ['Import browser captures'], exitCode: 1, log });
        succeeded = false;
      }
      const result = evaluatePage(page, await collected(page.id), succeeded, exceptions);
      console.log(`${page.id} ${result.closes ? 'closed' : 'open'}`);
      results[pageIndex] = { ...result, fixture, checks };
      await writeReport(results);
      available = parentPages.has(page.id) ? page.id : undefined;
      if (available) snapshots.capture(available);
    }
  } finally {
    await snapshots.close();
  }
  console.log(`Visual acceptance report: ${root}/report.md`);
  process.exitCode = results.every((page) => page.closes || page.external) ? 0 : 1;
}
