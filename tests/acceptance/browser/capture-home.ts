import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expect, type Page, type TestInfo } from '@playwright/test';
import sharp from 'sharp';
import { withProfileNames } from '../../visual/profile-names.ts';

const workMockups = new URL('../../../docs/mockups/work/', import.meta.url);
type CaptureViewport = { width: number; height: number };
const defaultViewports: CaptureViewport[] = [{ width: 1440, height: 868 }, { width: 390, height: 844 }];

export async function captureHome(page: Page, info: TestInfo, state: string) {
  if (!process.env.TEAMSEED_CAPTURE_HOME) return;
  const files = state === 'default' ? ['index.png', 'mobile.png'] : [`${state}.png`, `${state}-mobile.png`];
  const viewports = await Promise.all(files.map(async (file) => {
    const { width, height } = await sharp(new URL(file, workMockups).pathname).metadata();
    return { width, height };
  }));
  const participantId = state === 'agent-draft-ready' ? 'employee-author' : 'supplier-delegate';
  await withProfileNames({ [participantId]: 'Avery Chen' }, async () => {
    await page.reload();
    const session = await page.request.get(apiEndpoint('getSession'));
    expect(session.status()).toBe(200);
    expect(await session.json()).toMatchObject({ participantId, displayName: 'Avery Chen' });
    await expect(page.getByRole('link', { name: 'Account for Avery Chen' })).toBeVisible();
    await captureState(page, info, `home-${state}`, viewports, false);
  });
}

export async function captureState(page: Page, info: TestInfo, filename: string, viewports = defaultViewports, fullPage = true) {
  const original = page.viewportSize();
  try {
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      await page.screenshot({ path: info.outputPath(`${filename}-${viewport.width}.png`), fullPage });
    }
  } finally {
    if (original) await page.setViewportSize(original);
  }
}

export async function expectSponsoredHomeCandidate(sponsor: Page, member: Page, proposal: { id: string; reviewPath: string }, saved: { id: string; number: number }) {
  const handoff = sponsor.getByRole('link', { name: `Check candidate v${saved.number}`, exact: true })
    .and(sponsor.locator(`a[href="${proposal.reviewPath}"]`));
  await expect(handoff).toBeVisible();
  await expect(sponsor.getByText('Private draft by sponsored-drafter · Sponsored by you')).toBeVisible();
  const [sponsorHome, memberHome] = await Promise.all([sponsor.request.get(apiEndpoint('getWorkHome')), member.request.get(apiEndpoint('getWorkHome'))]);
  expect(sponsorHome.status()).toBe(200);
  expect(memberHome.status()).toBe(200);
  expect((await sponsorHome.json()).tasks).toContainEqual(expect.objectContaining({
    targetId: proposal.id, versionId: saved.id, candidateNumber: saved.number,
    agentDraft: expect.objectContaining({ agentId: 'sponsored-drafter', sponsorId: 'employee-author' }),
  }));
  expect((await memberHome.json()).tasks).not.toContainEqual(expect.objectContaining({ targetId: proposal.id }));
}
