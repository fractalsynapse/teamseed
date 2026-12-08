import { expect } from '@playwright/test';
import { verify } from './screen.mjs';

await verify({ slug: 'public-record', variant: 'large-library', cases: [{
  state: 'bylaws-stay-on-first-page',
  role: 'visitor',
  path: '/record',
  async check(page) {
    const bylaws = page.getByRole('region', { name: 'Bylaws', exact: true });
    await expect(bylaws.getByRole('link', { name: 'Fractal Synapse bylaws', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Purpose and objectives', exact: true })
      .getByRole('link', { name: 'Why we exist', exact: true })).toBeVisible();
    const next = page.getByRole('link', { name: 'Next page', exact: true });
    await expect(next).toBeVisible();
    await next.click();
    await expect(page).toHaveURL(/cursor=/);
    await expect(bylaws).toHaveCount(0);
    await page.getByRole('link', { name: 'First page', exact: true }).click();
    await expect(bylaws.getByRole('link', { name: 'Fractal Synapse bylaws', exact: true })).toBeVisible();
  },
}] });
