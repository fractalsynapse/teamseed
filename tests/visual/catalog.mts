import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { designReferenceFile } from '../../packages/runtime/src/catalog-files.ts';
import { loadContracts } from '../../packages/runtime/src/product-catalog.ts';

export const isChamberAdmissionReference = ({ file }: { file: string }) => file.startsWith('docs/split-mockups/founding-chamber-admissions/');
export const isFoundingLongDraftReference = ({ file }: { file: string }) => file.startsWith('docs/split-mockups/founding-draft-handoff/setup/long-bylaws/');
export const isFoundingHandoffReference = ({ file }: { file: string }) => file.startsWith('docs/split-mockups/founding-draft-handoff/') && !isFoundingLongDraftReference({ file });
export const isFoundingReference = ({ file }: { file: string }) => file.startsWith('docs/split-mockups/phase-3/');
export const isFoundingRedesignReference = ({ file }: { file: string }) => file.startsWith('docs/split-mockups/founding-redesign/');
export const isProjectReference = ({ file }: { file: string }) => file.startsWith('docs/project-integration-mockups/');

export const isFoundingReceiptReference = ({ file }: { file: string }) => file.startsWith('docs/founding-receipt-refinements/');

export const isPeopleMembershipReference = ({ file }: { file: string }) => file.startsWith('docs/people-memberships-mockups/');

export const isFoundingPolicyReference = ({ file }: { file: string }) =>
  file.startsWith('docs/mockups/work/knowledge/founding-voting-policy/');
export const isRiverbendPolicyReference = ({ file }: { file: string }) =>
  file.startsWith('docs/split-mockups/phase-2/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_2/policy-exact');

function isHistoricalFoundingEditor(file: string) {
  return file.startsWith('docs/split-mockups/phase-3/setup/') &&
    !/\/(?:welcome|verification|claim|claim-expired|claimed-elsewhere|unavailable|configured)(?:-mobile)?\.png$/.test(file);
}

export async function readCatalog() {
  const text = await readFile(designReferenceFile('design-index.md'), 'utf8');
  const { routes } = loadContracts();
  const catalog = text.split(/^## Page catalog$/m)[1]?.split(/^## /m)[0];
  if (!catalog) throw new Error('The design index has no Page catalog.');
  const pages = [...catalog.matchAll(/^#### ([\w-]+)\n([\s\S]*?)(?=^#{2,4} |(?![\s\S]))/gm)]
    .map(([, id, section]) => ({
      id,
      path: routes[id]?.path,
      external: /External service boundary/.test(section),
      websiteOwned: /External service boundary\. The Fractal Synapse website/.test(section),
      screens: section.split('\n').flatMap((line) => {
        const state = line.match(/^\| ([^|]+) \|/)?.[1];
        return [...line.matchAll(/\[(Desktop|Mobile)\]\(((?:mockups|split-mockups|project-integration-mockups|people-memberships-mockups|knowledge-xml-mockups|founding-receipt-refinements)\/[^)]+\.png)\)/g)].map(([, viewport, file]) =>
          ({ state, viewport, file: 'docs/' + file }));
      }),
    }));
  for (const id of Object.keys(routes)) {
    if (!pages.some((page) => page.id === id)) throw new Error('Sitemap route is missing from the design index: ' + id);
  }
  for (const page of pages) {
    if (new Set(page.screens.map(({ file }: { file: string }) => file)).size !== page.screens.length) {
      throw new Error('Repeated mockup within ' + page.id);
    }
    for (const screen of page.screens) Object.assign(screen, await readReference(screen.file));
  }
  const indexed = new Set(pages.flatMap(({ screens }) => screens.map(({ file }: { file: string }) => file)));
  const roots = ['docs/mockups', 'docs/split-mockups/phase-2', 'docs/split-mockups/phase-3', 'docs/split-mockups/founding-redesign',
    'docs/split-mockups/phase-6', 'docs/project-integration-mockups', 'docs/people-memberships-mockups', 'docs/knowledge-xml-mockups', 'docs/founding-receipt-refinements'];
  const unindexed = (await Promise.all(roots.map(async (root) => {
    const files = await readdir(root, { recursive: true }).catch(error => {
      if (error.code === 'ENOENT' && root.endsWith('/phase-2')) return [];
      throw error;
    });
    return files.filter(file => file.endsWith('.png') && !file.startsWith('archive/') && !file.startsWith('assets/'))
      .map(file => root + '/' + file).filter(file => !isHistoricalFoundingEditor(file) && !indexed.has(file));
  }))).flat();
  if (unindexed.length) throw new Error('Active mockups are missing from the design index: ' + unindexed.join(', '));
  return pages;
}

export async function readReference(file: string) {
  const path = resolve(file);
  const name = relative(resolve('docs'), path);
  const website = resolve(process.env.TEAMSEED_WEBSITE_CHECKOUT ?? '../fractalsynapse-website', 'docs/mockups/404');
  const websiteFallback = [resolve(website, 'index.png'), resolve(website, 'mobile.png')].includes(path);
  if (!websiteFallback && !/^(?:mockups|split-mockups|branding-split-mockups|project-integration-mockups|people-memberships-mockups|knowledge-xml-mockups|founding-receipt-refinements)\/.+\.png$/.test(name)) throw new Error('Invalid mockup path: ' + file);
  const png = await readFile(path);
  if (png.length < 24 || png.toString('hex', 0, 8) !== '89504e470d0a1a0a' || png.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Invalid mockup PNG: ' + file);
  }
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    digest: createHash('sha256').update(png).digest('hex'),
  };
}
