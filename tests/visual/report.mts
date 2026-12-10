import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { artifacts, visualEnvironment } from './session.mts';

export type CaptureEvidence = {
  state?: string;
  role?: string;
  mockup?: string;
  fixture?: string;
  path?: string;
  actual?: string;
  diff?: string;
  error?: string;
  referenceDigest?: string;
  viewport?: { width: number; height: number };
  comparison?: { matches: boolean; changed?: number; captureDigest?: string };
};

type Reference = { file: string; digest: string; state?: string; viewport?: string };
type Page = { id: string; external?: boolean; screens: Reference[] };
type ApprovedCapture = {
  digests: string[];
  state: string;
  role: string;
  fixture: string;
  viewport: { width: number; height: number };
};
export type VisualException = {
  page: string;
  mockup: string;
  digest: string;
  approval: string;
  capture?: ApprovedCapture | null;
};
type PageReport = ReturnType<typeof evaluatePage> & {
  fixture?: string;
  checks?: { command: string[]; exitCode: number | null; signal?: string; log: string }[];
};

export async function collected(page: string): Promise<CaptureEvidence[]> {
  const folder = artifacts(`captures/${page}/`);
  const runs = await readdir(folder).catch((error) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  });
  return (await Promise.all(runs.sort().map(async (run) =>
    JSON.parse(await readFile(new URL(run + '/results.json', folder), 'utf8'))))).flat();
}

function matchesApprovedCapture(approved: ApprovedCapture | null | undefined, row: CaptureEvidence) {
  const digest = row.comparison?.captureDigest;
  if (!digest || !approved?.digests?.includes(digest)) return false;
  return approved.state === row.state && approved.role === row.role && approved.fixture === row.fixture
    && approved.viewport?.width === row.viewport?.width && approved.viewport?.height === row.viewport?.height;
}

export function evaluatePage(page: Page, rows: CaptureEvidence[], succeeded: boolean, exceptions: VisualException[], attempted = true) {
  const results = page.screens.map((screen) => {
    const evidence = rows.filter((row) => row.mockup === screen.file);
    const exception = exceptions.find((item) => item.page === page.id && item.mockup === screen.file
      && item.digest === screen.digest && item.approval);
    let status = attempted ? 'missing scenario' : 'not run';
    if (evidence.some((row) => row.error)) {
      status = 'interaction or capture failed';
    } else if (evidence.length) {
      if (evidence.some((row) => !row.actual || !row.comparison)) status = 'missing capture';
      else if (evidence.some((row) => !row.state || !row.role || !row.fixture || !row.path || !row.viewport?.width || !row.viewport?.height))
        status = 'missing scenario metadata';
      else if (evidence.some(({ referenceDigest }) => referenceDigest !== screen.digest))
        status = 'reference changed during the run';
      else if (evidence.every((row) => row.comparison?.matches)) status = 'passed';
      else if (succeeded && evidence.every((row) => row.comparison?.matches || matchesApprovedCapture(exception?.capture, row))) {
        status = 'approved exception';
      } else status = 'visual difference';
    } else if (succeeded && exception && !Object.hasOwn(exception, 'capture')) {
      status = 'approved exception';
    }
    return { ...screen, status, evidence, ...(status === 'approved exception' && { approval: exception?.approval }) };
  });
  const unknown = rows.filter((row) => row.mockup && !page.screens.some((screen) => screen.file === row.mockup));
  const external = page.external && page.screens.length === 0;
  const nonvisual = ['home', 'identity-return', 'investor-prospectus'].includes(page.id);
  const closes = !external && succeeded && unknown.length === 0 && results.every(({ status }) => ['passed', 'approved exception'].includes(status))
    && (page.screens.length > 0 || nonvisual);
  return { id: page.id, closes, external, attempted, results, unknown };
}

async function replaceReport(name: string, data: string) {
  const temporary = artifacts(name + '.tmp');
  await writeFile(temporary, data);
  await rename(temporary, artifacts(name));
}

export async function writeReport(pages: PageReport[]) {
  const { root } = visualEnvironment();
  const href = (filename: string) => relative(root, resolve(filename));
  const summary = ['# Visual acceptance', ''];
  const cells = ['| Page | Status | Passed | Approved exceptions | Open |', '| --- | --- | ---: | ---: | ---: |'];
  const details = [];
  for (const page of pages) {
    const passed = page.results.filter((item) => item.status === 'passed').length;
    const exceptions = page.results.filter((item) => item.status === 'approved exception').length;
    cells.push(`| [${page.id}](#${page.id}) | ${page.external ? 'External boundary' : page.closes ? 'Closed' : 'Open'} | ${passed} | ${exceptions} | ${page.results.length - passed - exceptions} |`);
    details.push(`## ${page.id}`, '', `[Design index](${href('docs/design-index.md')}#${page.id})`, '');
    if (page.fixture) details.push(page.fixture === 'baseline' ? 'Starts from the seeded database.' : `Starts from the saved fixture for [${page.fixture}](#${page.fixture}).`, '');
    if (page.checks?.length) {
      details.push('**Acceptance checks**', '');
      for (const { command, exitCode, signal, log } of page.checks) {
        const status = exitCode === 0 ? 'Passed' : `Failed (${signal ?? (exitCode === null ? 'no exit code' : `exit ${exitCode}`)})`;
        details.push(`- ${status} · \`${command.join(' ')}\` · [Log](${log})`);
      }
      details.push('');
    }
    details.push('| State | Mockup | Result | Browser evidence |', '| --- | --- | --- | --- |');
    for (const item of page.results) {
      const evidence = item.evidence.map(({ role, viewport, fixture, state, path, actual, diff, comparison, error }) =>
        [`${role} at ${viewport?.width} × ${viewport?.height}`, fixture && `${fixture} / ${state}`, path && `\`${path}\``,
          actual && `[capture](${href(actual)})`,
          diff && `[diff](${href(diff)})`, comparison && `${comparison.changed} changed pixels`, error && 'interaction failed']
          .filter(Boolean).join(' · ')).join('<br>');
      const notes = [evidence, item.approval].filter(Boolean).join('<br>');
      details.push(`| ${item.state} | [${item.viewport}](${href(item.file)}) | ${item.status} | ${notes || '—'} |`);
    }
    if (page.unknown.length) details.push('', 'Unindexed capture references: ' + page.unknown.map((row) => row.mockup).join(', '));
    details.push('');
  }
  await replaceReport('report.md', [...summary, ...cells, '', ...details].join('\n'));
  await replaceReport('report.json', JSON.stringify(pages, null, 2) + '\n');
}
