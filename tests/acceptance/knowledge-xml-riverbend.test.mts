import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { sql } from '../visual/db.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { visualEnvironment } from '../visual/session.mts';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralParticipant } from './neutral-fixture.ts';

const strategy = 'xml_riverbend_reliable_service';
const bylaw = 'xml_riverbend_bylaws';
const accessible = 'xml_riverbend_accessible_ai';
const ownership = 'xml_riverbend_individual_ownership';
const policy = 'xml_riverbend_voting_policy';
const earlier = '2026-12-09T15:30:00Z';
const reference = '2026-12-13T15:30:00Z';
const newer = '2026-12-14T13:00:00Z';
const fixture = 'Riverbend Cooperative with five readable sample documents';
const role = 'Taylor Reed · Workspace knowledge exporter';
const books = [
  { id: accessible, title: 'Accessible AI', type: 'objective', edition: 1, references: [] },
  { id: ownership, title: 'Individual ownership', type: 'objective', edition: 1, references: [bylaw] },
  { id: bylaw, title: 'Riverbend bylaws', type: 'bylaw', edition: 3, references: [policy] },
  { id: strategy, title: 'Reliable local service', type: 'strategy', edition: 1, references: [bylaw, accessible] },
  { id: policy, title: 'Voting policy', type: 'policy', edition: 2, references: [bylaw, accessible] },
];
const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";

const series = {
  all: 'xml_series_1277e400-11e3-4acd-8fc0-b00aef7862bb',
  selected: 'xml_series_36cb7db6-f1f2-4bed-8e7e-33dd88ecdd91',
};
const fixtureSnapshots = {
  initial: 'xml_snapshot_019e7260-eeea-4a05-adcb-42f4488b3597',
  earlier: 'xml_snapshot_8906d952-b8dd-483d-9de2-ea4b3c957efa',
  newer: 'xml_snapshot_3cec2990-00ea-4c4b-808e-2cf351e00cf0',
  selected: 'xml_snapshot_fb609eaa-9e9b-4b37-b118-2171b3cc38a8',
};

async function pinHead(context: BrowserContext, fromSeries: string, toSeries: string, snapshotId: string) {
  const { project } = visualEnvironment();
  const metadata = await context.request.get('/api/v1/knowledge-xml/series/' + fromSeries);
  assert.equal(metadata.status(), 200, await metadata.text());
  const { head } = await metadata.json() as { head: { snapshotId: string; exactXmlUrl: string; sha256: string } };
  if (head.snapshotId === snapshotId) return;
  assert.match(head.snapshotId, /^xml_snapshot_[0-9a-f-]+$/);
  const reply = await context.request.get(head.exactXmlUrl);
  assert.equal(reply.status(), 200);
  const original = await reply.body();
  assert.equal(createHash('sha256').update(original).digest('hex'), head.sha256);
  const xml = original.toString('utf8');
  const header = 'snapshotId="' + head.snapshotId + '"';
  assert.ok(xml.slice(0, 512).includes(header));
  const pinned = Buffer.from(xml.replace(header, 'snapshotId="' + snapshotId + '"'));
  // Fixture-only rekeying uses the genuine graph, exact file endpoint and artifact writer.
  // The replacement changes the archive header and its validator together in the disposable stack.
  const sha = execFileSync('docker', ['compose', '-p', project, 'exec', '-T', 'app', 'node', '--input-type=module', '-e', [
    "import { readFileSync } from 'node:fs';",
    "import { localArtifacts } from '@fractalsynapse/treeseed/artifacts';",
    "console.log(await localArtifacts(process.env.TREESEED_EXPORT_DIRECTORY, 'xml').write(process.argv[1], [readFileSync(0)]));",
  ].join(' '), snapshotId], { input: pinned, encoding: 'utf8', timeout: 15000 }).trim();
  assert.equal(sha, createHash('sha256').update(pinned).digest('hex'));
  const originId = literal(fromSeries), approvedId = literal(toSeries), previous = literal(head.snapshotId), approvedSnapshot = literal(snapshotId);
  sql(`BEGIN;
    INSERT INTO knowledge_xml_series(id,workspace_id,profile,audience,scope,owner_id,owner_kind)
      SELECT ${approvedId},workspace_id,profile,audience,scope,owner_id,owner_kind FROM knowledge_xml_series WHERE id=${originId}
      ON CONFLICT (id) DO NOTHING;
    INSERT INTO knowledge_xml_snapshots(id,workspace_id,series_id,snapshot_at,content_digest,sha256,bytes,counts,pins)
      SELECT ${approvedSnapshot},workspace_id,${approvedId},snapshot_at,content_digest,${literal(sha)},${pinned.byteLength},counts,pins
      FROM knowledge_xml_snapshots WHERE id=${previous};
    UPDATE knowledge_xml_series SET head_id=${approvedSnapshot} WHERE id=${approvedId};
    ${fromSeries === toSeries ? 'DELETE FROM knowledge_xml_snapshots WHERE id=' + previous + ';' : ''}
    COMMIT;`);
}
const previewFor = (seriesId: string) => '/work/knowledge/exports?series=' + seriesId;

function stageDocuments() {
  sql(`BEGIN;
    UPDATE documents SET visibility='team',team_id='xml_unrelated_visual_records'
      WHERE workspace_id=(SELECT workspace_id FROM installation_workspace);
    ${books.map(({ id, title, type, edition, references }) => {
      const version = id + '_' + edition;
      const effective = id === strategy ? '2026-12-10T15:30:00Z' : '2026-12-01T15:30:00Z';
      const content = JSON.stringify({ title, bodyMarkdown: '## ' + title + '\n\nAn approved edition for the Riverbend fixture.',
        summary: 'Riverbend Cooperative governing knowledge.', measureTargets: [],
        links: references.map(target => ({ relation: 'supports', target: { type: 'document', id: target } })),
      });
      return `INSERT INTO documents(id,workspace_id,document_type,title,visibility)
          SELECT ${literal(id)},workspace_id,${literal(type)},${literal(title)},'organization' FROM installation_workspace;
        INSERT INTO document_editions(id,document_id,number,created_at,content)
          VALUES(${literal(version)},${literal(id)},${edition},${literal(effective)},${literal(content)});
        WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES(${literal(id)},${literal(version)},${literal(version + '_decision')},${literal(effective)})), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;`;
    }).join('\n')}
    INSERT INTO document_editions(id,document_id,number,parent_version_id,created_at,content)
      SELECT '${strategy}_2', document_id, 2, id, '${newer}', jsonb_set(content,'{summary}','"Revised service priorities"')
      FROM document_editions WHERE id='${strategy}_1';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES('${strategy}','${strategy}_2','${strategy}_2_decision','${newer}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    COMMIT;`);
}

test(process.env.TEAMSEED_XML_SELECTOR_ONLY === '1' ? 'the workspace Export selector opens and closes at both widths'
  : 'the Riverbend exporter follows the approved Current edition scenario and its exact history', {
  skip: !process.env.TEAMSEED_XML_VISUAL_OUT, timeout: 120000,
}, async () => {
  const { origin } = visualEnvironment();
  const workspace = sql('SELECT name FROM workspaces JOIN installation_workspace ON workspace_id=id');
  assert.equal(workspace, 'Riverbend Cooperative');
  const member = await provisionNeutralParticipant({ firstName: 'Taylor', lastName: 'Reed', operator: true });
  sql(`UPDATE authority_grants SET capabilities=ARRAY['workspace:read','knowledge:read','knowledge:export']
    WHERE participant_id=${literal(member.participantId)}`);
  stageDocuments();

  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const context = await browser.newContext({ baseURL: origin, timezoneId: 'America/New_York',
      locale: 'en-US', colorScheme: 'light', deviceScaleFactor: 1 });
    context.setDefaultTimeout(9000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const page = await context.newPage();
    const save = page.getByRole('button', { name: 'Create XML link' });
    const copy = page.getByRole('button', { name: 'Copy XML link' });
    const exportMenu = page.locator('summary[aria-label=Export]');
    const screenshot = async (state: string, context = fixture) => {
      await page.mouse.move(0, 0);
      await captureXml(page, state, role, context);
    };
    let previewPath = '';
    await withReferenceTime(reference, async () => {
      await page.goto('/work/knowledge');
      await enterNeutralProvider(page);
      await completeNeutralSignIn(page, member);
      const choices = page.getByRole('navigation', { name: 'Export choices' });
      const current = choices.getByRole('link', { name: /^Current edition/ });
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        await exportMenu.focus();
        await page.keyboard.press('Enter');
        await expect(current).toBeFocused();
        await expect(choices.getByRole('link')).toHaveCount(3);
        assert.ok(await choices.evaluate(element => element.getBoundingClientRect().left >= 0 &&
          element.getBoundingClientRect().right <= innerWidth));
        await page.keyboard.press('Escape');
        await expect(exportMenu).toBeFocused();
        await expect(choices).toBeHidden();
      }
      await page.keyboard.press('Enter');
      await expect(current).toBeFocused();
      await screenshot('selector');
      if (process.env.TEAMSEED_XML_SELECTOR_ONLY === '1') return;
      await current.click();
      await expect(save).toBeVisible();
    });

    if (process.env.TEAMSEED_XML_SELECTOR_ONLY === '1') return;
    await withReferenceTime(earlier, async () => {
      await save.click();
      await expect(copy).toBeVisible();
      const created = new URL(page.url()).searchParams.get('series');
      assert.ok(created);
      await pinHead(context, created, series.all, fixtureSnapshots.initial);
      previewPath = new URL(previewFor(series.all), origin).href;
      await page.evaluate(() => sessionStorage.clear());
    });

    let earlierPath = '';
    const scopeOnly = process.env.TEAMSEED_XML_SCOPE_ONLY === '1';
    const copyOnly = process.env.TEAMSEED_XML_COPY_ONLY === '1';
    const historyOnly = process.env.TEAMSEED_XML_HISTORY_ONLY === '1';
    let pinnedTransfer: { tab: Page; checksum: string; url: string } | undefined;
    await withReferenceTime(reference, async () => {
      await pinHead(context, series.all, series.all, fixtureSnapshots.earlier);
      await page.goto(previewPath);
      const snapshot = page.getByRole('region', { name: 'Snapshot', exact: true });
      await expect(snapshot.locator('dt').filter({ hasText: /^Documents$/ }).locator('..').locator('dd')).toHaveText('5');
      await expect(snapshot.locator('dt').filter({ hasText: /^Relationships$/ }).locator('..').locator('dd')).toHaveText('6');
      await expect(snapshot.getByText('Editions', { exact: true })).toHaveCount(0);
      const content = page.locator('main.workspace-xml-current');
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(content).toHaveCSS('padding', '36px 42px 55px');
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(content).toHaveCSS('padding', '21px 15px 30px');
      await screenshot('current-all');
      const { href } = new URL((await page.locator('.xml-address').textContent())!, origin);
      const stable = await page.request.get(href);
      assert.equal(stable.status(), 200);
      const exactUrl = await page.getByRole('link', { name: 'Download XML' }).getAttribute('href');
      const saved = await page.request.get(exactUrl!);
      assert.equal(saved.status(), 200);
      const checksum = createHash('sha256').update(await saved.body()).digest('hex');
      assert.equal(stable.headers()['teamseed-sha256'], checksum);
      if (process.env.TEAMSEED_XML_BASE_ONLY === '1') return;
      if (!scopeOnly) {
        await copy.click();
        const copied = page.getByText('XML link copied.');
        await expect(copied).toBeVisible();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.locator('.xml-address').textContent());
        for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
          await page.setViewportSize(viewport);
          const confirmation = await copied.boundingBox();
          const downloadButton = await page.getByRole('link', { name: 'Download XML' }).boundingBox();
          assert.ok(confirmation && downloadButton && confirmation.y >= downloadButton.y + downloadButton.height);
        }
        await screenshot('current-copied');
        if (copyOnly) return;

        if (!historyOnly) {
          const tab = await context.newPage();
          await tab.goto(previewPath);
          const approvedDownload = tab.getByRole('link', { name: 'Download XML' });
          await expect(approvedDownload).toHaveAttribute('href', exactUrl!);
          pinnedTransfer = { tab, checksum, url: exactUrl! };
        }
      }
      await page.getByRole('link', { name: 'Change scope' }).click();
      await expect(page.getByRole('heading', { name: 'Choose documents' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', new URL(previewPath).pathname + new URL(previewPath).search);
      await expect(save).toBeDisabled();
      const query = page.getByRole('searchbox', { name: 'Find a document' });
      for (const title of ['Riverbend bylaws', 'Reliable local service']) {
        await query.fill(title);
        await query.press('Enter');
        await page.getByRole('checkbox', { name: title, exact: true }).check();
      }
      await query.fill('');
      await query.press('Enter');
      await expect(page.getByRole('checkbox', { name: 'Accessible AI' })).toBeVisible();
      await query.fill('Riverbend');
      await expect(page.getByText('2 documents selected')).toBeVisible();
      await expect(page.getByRole('group', { name: 'Include these documents' })).toBeVisible();
      const search = page.getByRole('button', { name: 'Search', exact: true });
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        const field = await query.boundingBox();
        const button = await search.boundingBox();
        assert.ok(field && button && button.x + button.width <= field.x + field.width &&
          button.y >= field.y && button.y + button.height <= field.y + field.height);
      }
      await query.blur();
      await screenshot('current-scope');
      await save.click();
      await expect(copy).toBeVisible();
      await expect(page.getByText('Selected documents')).toBeVisible();
      const selectedSeries = new URL(page.url()).searchParams.get('series');
      assert.ok(selectedSeries && selectedSeries !== series.all);
      await pinHead(context, selectedSeries, series.selected, fixtureSnapshots.selected);
      await page.goto(previewFor(series.selected));
      await expect(copy).toBeVisible();
      await screenshot('current-selected');
      const scoped = (await page.locator('.xml-address').textContent())!;
      assert.notEqual(scoped, href);
      assert.equal((await page.request.get(href)).headers()['teamseed-sha256'], checksum);
      await page.getByRole('link', { name: 'Change scope' }).click();
      await expect(page.getByRole('checkbox', { name: 'Riverbend bylaws' })).toBeChecked();
      await expect(page.getByRole('checkbox', { name: 'Reliable local service' })).toBeChecked();
      await page.getByRole('link', { name: 'Cancel' }).click();
      await expect(page.locator('.xml-address')).toHaveText(scoped);
      if (scopeOnly) return;

      await page.goto(previewPath);
      await page.getByRole('link', { name: 'Export history' }).click();
      const current = page.getByRole('radio', { name: /Dec 13, 2026.*Current/ });
      await expect(current).toBeVisible();
      earlierPath = (await current.getAttribute('value'))!;
    });

    if (process.env.TEAMSEED_XML_BASE_ONLY === '1' || scopeOnly) return;
    await withReferenceTime(newer, async () => {
      await pinHead(context, series.all, series.all, fixtureSnapshots.newer);
      await page.goto(previewPath);
      await expect(page.getByText('Snapshot updated')).toBeVisible();
      await expect(page.getByText('A newer snapshot is available. The XML link stayed the same.')).toBeVisible();
      await screenshot('current-newer', fixture + ' · Reliable local service edition 2 in force');
      if (copyOnly) return;
      await page.getByRole('link', { name: 'Export history' }).click();
      const snapshots = page.getByRole('region', { name: 'Current edition snapshots' });
      await expect(snapshots.getByRole('radio')).toHaveCount(3);
      await expect(snapshots.getByRole('radio', { name: /Dec 14, 2026.*Current/ })).toBeVisible();
      await snapshots.getByRole('radio', { name: /Dec 13, 2026/ }).check();
      await screenshot('current-history', fixture + ' · three exact snapshots');
      await snapshots.getByRole('button', { name: 'Open snapshot' }).click();
      const file = page.getByRole('link', { name: 'Download this snapshot' });
      await expect(file).toBeVisible();
      await expect(page.getByText('Earlier snapshot')).toBeVisible();
      assert.equal(new URL(page.url()).searchParams.get('snapshot'), earlierPath);
      earlierPath = page.url();
      const downloaded = await page.request.get((await file.getAttribute('href'))!);
      assert.equal(downloaded.status(), 200);
      assert.equal(downloaded.headers()['teamseed-snapshot-id'], new URL(earlierPath).searchParams.get('snapshot'));
      await page.setViewportSize({ width: 390, height: 844 });
      const action = await file.boundingBox();
      const latest = await page.getByRole('link', { name: 'Return to latest' }).boundingBox();
      assert.ok(action && latest && latest.y >= action.y + action.height);
      await screenshot('current-exact', fixture + ' · prior snapshot retained after head advanced');
      if (historyOnly) return;
      assert.ok(pinnedTransfer);
      const { tab, url, checksum } = pinnedTransfer;
      await tab.route(url, route => route.abort('connectionreset'), { times: 1 });
      await tab.getByRole('link', { name: 'Download XML' }).click();
      await expect(tab.getByRole('alert').getByText('Download interrupted')).toBeVisible();
      await captureXml(tab, 'current-interrupted', role, fixture + ' · earlier preview transfer interrupted after the stable link advanced');
      const download = tab.waitForEvent('download');
      await tab.getByRole('button', { name: 'Retry download' }).click();
      const downloadedRetry = await download;
      assert.equal(await downloadedRetry.failure(), null);
      const filePath = await downloadedRetry.path();
      assert.ok(filePath);
      assert.equal(createHash('sha256').update(await readFile(filePath)).digest('hex'), checksum);
      await tab.close();

      sql(`UPDATE documents SET visibility='team',team_id='xml_restricted_strategy'
        WHERE id=${literal(strategy)}`);
      assert.equal((await page.goto(earlierPath))?.status(), 404);
      await expect(page.getByRole('heading', { name: 'Snapshot unavailable' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Download this snapshot' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Copy XML link' })).toHaveCount(0);
      await screenshot('current-denied', fixture + ' · previously readable strategy restricted');
      await page.getByRole('link', { name: 'Export current edition' }).click();
      await expect(save).toBeVisible();
    });
  } finally { await browser.close(); }
});
