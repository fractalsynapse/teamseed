import { expect, type Page } from '@playwright/test';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';

export async function submitReplacementWithRecovery(page: Page, proposalId: string) {
  const endpoint = expandPath(apiEndpoint('sendProposalForReview'), { proposalId });
  const submission = (url: URL) => url.pathname === endpoint;
  const message = 'Review submission is temporarily unavailable.';
  const submit = page.getByRole('button', { name: 'Send for review', exact: true });
  const recovery = page.getByRole('link', { name: 'Open saved candidate' });
  await page.route(submission, (route) => route.fulfill({ status: 503, json: { message } }));
  let savedPath;
  try {
    await submit.click();
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(submit).toBeDisabled();
    savedPath = await recovery.getAttribute('href');
    expect(savedPath).toContain('candidateVersionId=');
  } finally {
    await page.unroute(submission);
  }
  await recovery.click();
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === savedPath);
  await submit.click();
  await expect(page.getByText('In review', { exact: true })).toBeVisible();
  return savedPath!;
}
