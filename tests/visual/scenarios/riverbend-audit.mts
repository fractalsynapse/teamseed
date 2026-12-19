import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { argumentTitle, argumentWording, oldChamber, restrictionReason, riverbendSession, stageRiverbendArgument } from './riverbend-argument-fixture.mts';
import { signInRiverbend } from './riverbend-ballot-fixture.mts';
import { verify } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for Riverbend Audit.');
}

const slug = 'admin-audit';
const folder = 'docs/split-mockups/phase-2/work/admin/audit';
const recordedAt = '2026-12-17T20:00:00.000Z';
const eventId = 'audit_delivery_restricted';
const revisionId = 'argrev_delivery_1';
const browser = await chromium.launch();
let states;
try {
  const { candidate, argument, params, operator, representative, moderator } = await stageRiverbendArgument(browser, { revisionId });
  const filter = new URLSearchParams({ argumentId: argument.id });
  const path = `/work/admin/audit?${filter}`;
  const endpoint = `/api/v1/admin/audit?${filter}`;
  const restricted = await withReferenceTime(recordedAt, () => moderator.write('moderateArgument', { visibility: 'restricted', reason: restrictionReason }, params));
  expect(restricted).toMatchObject({ argumentId: argument.id, recordedAt, visibility: 'restricted' });
  const { items: [saved], nextCursor } = await moderator.read('listAuditEvents', {}, filter);
  expect(nextCursor).toBeNull();
  expect(saved).toMatchObject({ actorId: operator.participantId, actorLabel: 'Jordan Rivera',
    candidate: { versionId: candidate.id, number: 2, title: candidate.title, path: candidate.path },
    chamberName: oldChamber, reason: restrictionReason, event: 'argument.visibility_changed', result: 'restricted',
    previousVisibility: 'visible', occurredAt: recordedAt, reviewPath: argument.path, target: { id: argument.id, versionId: revisionId } });
  sql(`UPDATE proposal_argument_moderation SET id = '${eventId}' WHERE id = '${saved.id}';`);
  const people = { 'audit operator': operator, 'organization representative': representative };
  states = await verify({ slug, variant: 'riverbend-audit', desktopContext: true, partialRaster: false, mobileHeight: 875,
    authenticate: (page, destination, role) => signInRiverbend(page, destination, people[role]), cases: [
      { state: 'moderation-after-rename', role: 'audit operator', path,
        mockup: { 1440: `${folder}/audit.png`, 390: `${folder}/audit-mobile.png` },
        async check(page) {
          const main = page.getByRole('main');
          await expect(main.getByRole('link', { name: '← Administration' })).toHaveAttribute('href', '/work/admin');
          await expect(main.getByRole('heading', { name: 'Audit', exact: true })).toBeVisible();
          const record = main.getByRole('region', { name: 'Moderation events' }).getByRole('article');
          await expect(record).toHaveCount(1);
          for (const value of [eventId, revisionId, 'Jordan Rivera', oldChamber, restrictionReason, 'Visible → Restricted']) {
            await expect(record.getByText(value, { exact: true })).toBeVisible();
          }
          await expect(record.locator('time')).toHaveAttribute('datetime', recordedAt);
          await expect(record.getByRole('link', { name: `${candidate.title} · Candidate v2` })).toHaveAttribute('href', candidate.path);
          await expect(record.getByRole('link', { name: argumentTitle })).toHaveAttribute('href', argument.path);
          const response = await page.request.get(endpoint);
          expect(response.status()).toBe(200);
          expect(await response.json()).toEqual({ items: [{ ...saved, id: eventId }], nextCursor: null });
        },
        async after(page) {
          await page.getByRole('link', { name: argumentTitle, exact: true }).click();
          await expect(page).toHaveURL(new URL(argument.path, origin).href);
          const dialog = page.getByRole('dialog', { name: argumentTitle });
          await expect(dialog.getByText(argumentWording, { exact: true })).toBeVisible();
          await expect(dialog.getByText('Against proposal v2 · Argument revision 1')).toBeVisible();
          await expect(dialog.getByRole('button', { name: 'Restore visibility' })).toBeVisible();
        },
      },
      { state: 'audit-hidden-from-member', role: 'organization representative', path, status: 404,
        async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
          expect((await page.request.get(endpoint)).status()).toBe(403);
        },
      },
    ] });

  const auditReader = await provisionNeutralParticipant({ firstName: 'Avery', lastName: 'Chen', operator: true });
  sql(`UPDATE authority_grants SET capabilities = capabilities || ARRAY['arguments:read'] WHERE participant_id = '${auditReader.participantId}';`);
  const reader = await riverbendSession(browser, auditReader);
  expect(await reader.read('listAuditEvents', {}, filter)).toEqual({ items: [], nextCursor: null });
  await withReferenceTime('2026-12-17T21:15:00.000Z', () => moderator.write('moderateArgument', {
    visibility: 'visible', reason: 'The route details were verified.',
  }, params));
  const { items: readerItems } = await reader.read('listAuditEvents', {}, filter);
  expect(readerItems.map(({ result }) => result)).toEqual(['visible', 'restricted']);
  for (const entry of readerItems) expect(entry).not.toHaveProperty('chamberName');
} finally {
  await browser.close();
}

const entry = (await readCatalog()).find(item => item.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, states, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;
