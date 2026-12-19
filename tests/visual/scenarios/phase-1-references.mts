export const riverbendProfile = process.env.TEAMSEED_ORGANIZATION_NAME === 'Riverbend Cooperative' && process.env.TEAMSEED_AUDIT_FIXTURE !== 'fractalsynapse';

export function riverbendProviderPair(state) {
  const root = 'docs/split-mockups/sign-in/provider';
  return { 1280: `${root}/${state}.png`, 390: `${root}/${state === 'index' ? 'mobile' : state + '-mobile'}.png` };
}

export function requirePhaseOneCaptures(page, captures) {
  const exceptions = JSON.parse(readFileSync('tests/visual/exceptions.json', 'utf8'));
  const index = readFileSync('docs/split-review.md', 'utf8');
  const screens = captures.map(({ mockup, referenceDigest, state, viewport }) => {
    if (!mockup || !index.includes(`(${mockup.replace('docs/', '')})`)) {
      throw new Error(`The Phase 1 image matrix must index ${mockup ?? state}.`);
    }
    return { file: mockup, digest: referenceDigest, state, viewport };
  });
  const result = evaluatePage({ id: page, screens }, captures, true, exceptions);
  for (const { status, evidence } of result.results) {
    if (status === 'passed') continue;
    for (const { state, viewport, comparison, diff } of evidence) {
      console.error(status, state, viewport, comparison?.changed, diff);
    }
  }
  if (!result.closes) throw new Error(`The Phase 1 gate for ${page} remains open.`);
}
import { readFileSync } from 'node:fs';
import { evaluatePage } from '../report.mts';
