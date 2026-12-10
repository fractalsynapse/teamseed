import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { visualEnvironment } from '../session.mts';

const { origin } = visualEnvironment();
const entry = await fetch(origin, { redirect: 'manual' });
assert.equal(entry.status, 303);
assert.equal(entry.headers.get('location'), '/sign-in');
const browser = await chromium.launch();
try {
  for (const role of ['employee', 'supplier', 'applicant']) {
    const page = await browser.newPage({ baseURL: origin });
    await signIn(page, '/work/account', role);
    await page.goto('/');
    await expect(page).toHaveURL(new URL('/work', origin).href);
    await page.close();
  }
} finally { await browser.close(); }
