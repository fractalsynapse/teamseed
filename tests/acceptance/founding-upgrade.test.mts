import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import type { SetupEditing } from '../../packages/founding/src/model.ts';
import type { Snapshot } from '../../packages/founding/src/draft-model.ts';
import { sql } from '../visual/db.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const source = process.env.TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE;
const setup = origin + '/api/v1/installation/setup';
const retained = process.env.TEAMSEED_VERIFY_RETAINED_SETUP === '1';

test('upgrade retains the exact founding account and bylaws', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || !process.env.TEAMSEED_AUDIT_RESTORE_DIR || !source || !origin,
  timeout: 60_000,
}, async () => {
  const exactBytes = await readFile(source!);
  if (retained) {
    const before = await readFile(join(process.env.TEAMSEED_AUDIT_RESTORE_DIR!, 'setup-before.txt'), 'utf8');
    const after = sql(`SELECT state,revision,configuration_id,md5(draft::text),md5(document_drafts::text),md5(COALESCE(receipt::text,''))
      FROM installation_founding;
      SELECT count(*) FROM founding_document_drafts;
      SELECT count(*) FROM founding_voting_configurations;`);
    assert.equal(after, before.trim(), 'preserve the complete working draft, exact revision pins and both histories');
    assert.match(sql("SELECT name FROM schema_migrations WHERE name LIKE '064_%';"), /^064_bylaw_amendment_voting.sql$/);
  }
  const subject = sql('SELECT subject FROM installation_founding WHERE state = \'claimed\';');
  assert.match(subject, /^[a-f0-9-]{36}$/);
  const draftId = sql("SELECT document_drafts->>'bylaws' FROM installation_founding WHERE state = 'claimed';");
  assert.match(draftId, /^founding_draft_[a-z0-9-]+$/);
  const { identityAdmin, signIntoProvider } = await import('../visual/scenarios/provider-fixture.mts');
  const account = '/admin/realms/teamseed/users/' + subject;
  const response = await identityAdmin(account);
  assert.equal(response.status, 200);
  const { username, emailVerified } = await response.json() as { username: string; emailVerified: boolean };
  assert.equal(emailVerified,true);
  const password = randomUUID();
  const changed = await identityAdmin(account + '/reset-password', { method:'PUT',
    body:JSON.stringify({ type:'password',value:password,temporary:false }) });
  assert.equal(changed.status,204);

  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const page = await browser.newPage({ viewport:{width:1440,height:868} });
    await page.goto(origin + (retained ? '/setup?step=voting-policy' : '/setup'));
    await page.getByRole('link',{ name:'Verify founding account' }).click();
    await signIntoProvider(page,{username,password});
    // The retained claim redirects to its earliest incomplete step. Its chamber
    // citations still need review against the current bylaw draft.
    await expect(page.getByRole('heading',{name:retained ? 'Chambers' : 'Purpose & objectives',exact:true})).toBeVisible();
    const state = await page.request.get(setup);
    assert.equal(state.status(),200);
    const editing = await state.json() as SetupEditing;
    assert.equal(editing.documentDrafts.bylaws,draftId);
    const readDraft = await page.request.get(setup + '/documents/bylaws/drafts/' + draftId);
    assert.equal(readDraft.status(),200);
    const exact = await readDraft.json() as Snapshot;
    if (retained) {
      assert.ok(editing.votingConfiguration?.id);
      const history = await page.request.get(setup + '/documents/bylaws/drafts');
      assert.equal(history.status(), 200);
      const draft2 = (await history.json()).items.find((draft: { id: string; draftNumber: number }) => draft.draftNumber === 2);
      assert.ok(draft2, 'preserve the historical Draft 2 alongside the current draft');
      const old = await page.request.get(setup + '/documents/bylaws/drafts/' + draft2.id);
      assert.equal(old.status(), 200);
      assert.deepEqual(Buffer.from((await old.json()).document.bodyMarkdown), exactBytes);
      return;
    }
    assert.equal(exact.draft.draftNumber,2);
    assert.deepEqual(Buffer.from(exact.document.bodyMarkdown),exactBytes);
    await page.getByRole('textbox',{name:'Purpose wording',exact:true}).fill('Our cooperative exists to help members build shared infrastructure.');
    await page.getByRole('button',{name:'Save and continue',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Founding bylaws',exact:true})).toBeVisible();
    await expect(page.getByText('12 articles · 41 numbered clauses')).toBeVisible();
    await page.getByRole('link',{name:'Draft history',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Draft 2',exact:true})).toBeVisible();
  } finally { await browser.close(); }
});
