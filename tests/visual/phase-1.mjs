import { spawnSync } from 'node:child_process';
import { visualEnvironment } from './session.mjs';
import { riverbendProfile } from './scenarios/phase-1-references.mjs';

visualEnvironment();
if (!riverbendProfile) throw new Error('Run this gate with the neutral single-stack audit.');
const scenario = (file, ...args) => [`tests/visual/scenarios/${file}.mjs`, ...args];
const builtIn = [
  ['Administration', scenario('phase-1-administration')],
  ['Organization settings without an external origin', scenario('admin-organization')],
  ['Sign-in', scenario('phase-1-sign-in', 'sign-in')],
  ['Account recovery', scenario('phase-1-sign-in', 'account-recovery')],
  ['Provider sign-in', scenario('provider-basic', 'provider-teamseed-login')],
  ['Invalid credentials', scenario('provider-basic', 'provider-invalid-credentials')],
  ['Password reset and email confirmation', scenario('provider-basic', 'provider-reset-credentials')],
  ['Expired reset link', scenario('provider-expired-token')],
  ['Initial and replacement passwords', scenario('provider-required-action')],
  ['Public library', scenario('phase-1-public-reader', 'public-record')],
  ['Exact public edition', scenario('phase-1-public-reader', 'public-version')],
];
const external = [
  ['Organization settings with an external origin', scenario('admin-organization')],
  ['External edition preview', scenario('phase-1-publication', 'publication-preview')],
  ['External edition withdrawal', scenario('phase-1-publication', 'admin-publications')],
];
const pages = process.env.TEAMSEED_PUBLIC_READER_ORIGIN ? external : builtIn;
for (const [page, command] of pages) {
  console.log(`Checking ${page}`);
  const result = spawnSync(process.execPath, command, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(`${page} remains open.`);
    process.exit(result.status ?? 1);
  }
  console.log(`${page} closed.`);
}
