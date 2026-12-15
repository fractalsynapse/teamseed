import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { captureInstallationSnapshot, restoreInstallationSnapshot } from './installation-snapshot.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const baseline = process.env.TEAMSEED_SPLIT_BASELINE_IMAGE;
const project = process.env.TEAMSEED_AUDIT_PROJECT ?? '';
const restored = process.env.TEAMSEED_SPLIT_RESTORE_PROJECT ?? '';
const run = promisify(execFile);
const exactApi = '/api/v1/public/records/individual-ownership?versionId=ver_individual_ownership_1';
const exactPage = '/record/individual-ownership/versions/ver_individual_ownership_1';

test('the split runtime reuses the retained TeamSeed installation and rolls back to the baseline image',
  { skip: !baseline, timeout: 360000 }, async () => {
    assert.match(project, /^teamseed-audit-\d+$/);
    assert.equal(restored, project + '-restored');
    assert.equal(baseline, project + ':split-baseline');
    const compose = (stack: string, image: string | undefined, ...args: string[]) =>
      run('docker', ['compose', '-p', stack, ...args], {
        timeout: 165000, env: image ? { ...process.env, TEAMSEED_IMAGE: image } : process.env,
      });
    const start = (stack: string, image?: string) => compose(stack, image, 'up', '--no-build', '--wait', '--wait-timeout', '150');
    const ledger = async (stack: string) => (await compose(stack, undefined, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
      '-Atqc', 'SELECT name, checksum FROM schema_migrations ORDER BY name')).stdout;
    const sha = async (response: Response) => createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex');

    async function request(path: string, options?: RequestInit, status = 200) {
      const response = await fetch(new URL(path, origin), options);
      assert.equal(response.status, status, path);
      return response;
    }

    async function createMarkdownExport() {
      return (await request('/api/v1/knowledge-exports', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + await sandboxToken('api'), 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({ documentIds: ['doc_supplier_onboarding'] }),
      }, 201)).json();
    }

    await start(project, baseline);
    const before = await ledger(project);
    assert.match(before, /067_historical_knowledge\.sql/);
    const markdown = await createMarkdownExport();
    const xml = await (await request('/api/v1/public/knowledge-xml/current/preview?shelves=purpose_and_objectives')).json();
    const edition = await (await request(exactApi)).json();
    const snapshot = await captureInstallationSnapshot(project, baseline);

    async function verifyCompatibility(stack: string) {
      assert.equal(await ledger(stack), before);
      assert.deepEqual(await (await request(exactApi)).json(), edition);
      assert.match(await (await request(exactPage)).text(), /public-benefit-objective/);
      const headers = { Authorization: 'Bearer ' + await sandboxToken('api') };
      assert.equal(await sha(await request(markdown.downloadPath, { headers })), markdown.sha256);
      assert.equal(await sha(await request(xml.head.exactXmlUrl)), xml.head.sha256);
      const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
      try {
        await client.connect(transport);
        const resource = await client.readResource({ uri: markdown.resourceUri });
        assert.equal(JSON.parse(resource.contents[0].text).receipt.sha256, markdown.sha256);
      } finally {
        await client.close();
      }
    }

    await compose(project, baseline, 'down');
    await start(project);
    await verifyCompatibility(project);
    const written = await createMarkdownExport();
    assert.notEqual(written.exportId, markdown.exportId);
    const headers = { Authorization: 'Bearer ' + await sandboxToken('api') };
    assert.equal(await sha(await request(written.downloadPath, { headers })), written.sha256);
    await compose(project, undefined, 'down');

    await restoreInstallationSnapshot(restored, snapshot, baseline);
    await start(restored, baseline);
    await verifyCompatibility(restored);
  });
