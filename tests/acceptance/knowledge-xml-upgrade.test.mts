import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { captureInstallationSnapshot, restoreInstallationSnapshot } from './installation-snapshot.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const baseline = process.env.TEAMSEED_XML_BASELINE_IMAGE;
const project = process.env.TEAMSEED_AUDIT_PROJECT ?? '';
const restored = process.env.TEAMSEED_XML_RESTORE_PROJECT ?? '';
const run = promisify(execFile);
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const publicPath = '/api/v1/public/records/individual-ownership';

test('upgrade preserves published knowledge and retained Markdown, and a pre-upgrade snapshot restores the previous release',
  { skip: !baseline, timeout: 360000 }, async () => {
    assert.match(project, /^teamseed-audit-\d+$/);
    assert.equal(restored, project + '-restored');
    assert.equal(baseline, project + ':xml-baseline');
    const compose = (args: string[], stack: string, image?: string) =>
      run('docker', ['compose', '-p', stack, ...args], {
        timeout: 165000, env: image ? { ...process.env, TEAMSEED_IMAGE: image } : process.env,
      });
    const start = (stack: string, image?: string) => compose(['up', '--no-build', '--wait', '--wait-timeout', '150'], stack, image);
    const ledger = async (stack: string) => (await compose(['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
      '-Atqc', 'SELECT name FROM schema_migrations ORDER BY name'], stack)).stdout.trim().split('\n');
    async function response(path: string, options?: RequestInit) {
      const result = await fetch(new URL(path, origin), options);
      assert.equal(result.status, options?.method === 'POST' ? 201 : 200, path + ': ' + (result.ok ? '' : await result.text()));
      return result;
    }

    await start(project, baseline);
    const documentIds = ['doc_supplier_onboarding'];
    const archived = await (await response('/api/v1/knowledge-exports', { method: 'POST',
      headers: { Authorization: 'Bearer ' + await sandboxToken('api'), 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ documentIds }),
    })).json();
    const published = await (await response(publicPath)).json();
    const before = await ledger(project);
    assert.ok(!before.includes('066_knowledge_xml.sql'));
    const saved = await captureInstallationSnapshot(project, baseline);

    async function verifyExistingKnowledge() {
      const pack = await response(archived.downloadPath, { headers: { Authorization: 'Bearer ' + await sandboxToken('api') } });
      assert.equal(sha(new Uint8Array(await pack.arrayBuffer())), archived.sha256);
      assert.deepEqual(await (await response(publicPath)).json(), published);
      const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
      try {
        await client.connect(transport);
        const resource = await client.readResource({ uri: archived.resourceUri });
        assert.equal(JSON.parse(resource.contents[0].text).receipt.sha256, archived.sha256);
      } finally { await client.close(); }
    }

    await compose(['down'], project, baseline);
    await start(project);
    const applied = (await ledger(project)).filter(name => !before.includes(name));
    assert.ok(applied.includes('066_knowledge_xml.sql'));
    assert.ok(applied.includes('067_historical_knowledge.sql'));
    await verifyExistingKnowledge();
    const xml = await (await response('/api/v1/public/knowledge-xml/current/preview?shelves=purpose_and_objectives')).json();
    const fresh = await response(xml.head.exactXmlUrl);
    assert.equal(sha(new Uint8Array(await fresh.arrayBuffer())), xml.head.sha256);
    await compose(['restart', 'app'], project);
    await start(project);
    assert.equal(sha(new Uint8Array(await (await response(xml.head.exactXmlUrl)).arrayBuffer())), xml.head.sha256);
    await verifyExistingKnowledge();
    await compose(['down'], project);

    await restoreInstallationSnapshot(restored, saved, baseline);
    await start(restored, baseline);
    assert.deepEqual(await ledger(restored), before);
    await verifyExistingKnowledge();
    console.log('Applied migrations:', applied.join(', '), 'Restored the old migration ledger and exact saved Markdown bytes.');
  });
