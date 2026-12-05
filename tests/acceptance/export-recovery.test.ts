import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const project = process.env.TEAMSEED_ACCEPTANCE_EXPORT_PROJECT;
const run = promisify(execFile);

test('a saved pack survives a new governing edition, restart, and restoration', { skip: !project }, async () => {
  assert.match(project!, /^teamseed-export-acceptance-\d+$/);
  const compose = (args: string[], input?: Buffer | string) => execFileSync('docker', ['compose', '-p', project!, ...args], {
    input, timeout: 90_000, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const db = (sql: string) => compose(['exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'teamseed'], sql);
  let token = await sandboxToken('api');
  const submit = (key: string) => fetch(new URL('/api/v1/knowledge-exports', origin), {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentIds: ['doc_supplier_onboarding'] }),
  });
  const create = async (key = randomUUID()) => {
    const response = await submit(key);
    assert.equal(response.status, 201);
    return response.json();
  };
  const read = (id: string) => fetch(new URL(`/api/v1/knowledge-exports/${id}`, origin), { headers: { Authorization: `Bearer ${token}` } });

  const firstKey = randomUUID();
  const first = await create(firstKey);
  const before = await (await read(first.exportId)).json();
  assert.match(before.markdown, /15 business days/);

  // The isolated fixture advances the edition clock without emulating a governed ballot.
  db(`
    INSERT INTO governance_editions (id, document_id, number, parent_version_id, created_at, content)
    SELECT 'ver_supplier_onboarding_4', document_id, 4, id, now(),
      jsonb_set(jsonb_set(content, '{bodyMarkdown}', to_jsonb(replace(content->>'bodyMarkdown', '15 business days', '10 business days'))), '{measureTargets,0,target}', '"10"')
    FROM governance_editions WHERE id = 'ver_supplier_onboarding_3';
    INSERT INTO governance_adoptions VALUES ('doc_supplier_onboarding', 'ver_supplier_onboarding_4', 'fixture_export_transition', now());
  `);
  const second = await create();
  assert.match((await (await read(second.exportId)).json()).markdown, /10 business days/);
  assert.deepEqual(await (await read(first.exportId)).json(), before);

  db("UPDATE governance_books SET visibility='team',team_id='team_export_hidden' WHERE id='doc_supplier_onboarding'");
  try {
    assert.equal((await read(first.exportId)).status, 404);
    assert.equal((await submit(firstKey)).status, 404);
    assert.equal((await fetch(new URL(first.downloadPath, origin), { headers: { Authorization: `Bearer ${token}` } })).status, 404);
    const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
    try {
      await client.connect(transport);
      await assert.rejects(client.readResource({ uri: first.resourceUri }), /unavailable/);
    } finally { await client.close(); }
  } finally {
    db("UPDATE governance_books SET visibility='organization',team_id=NULL WHERE id='doc_supplier_onboarding'");
  }

  assert.match(first.exportId, /^pack_[A-Za-z0-9_-]+$/);
  const artifact = `/var/lib/teamseed/exports/${first.exportId}.md`;
  const backup = compose(['exec', '-T', 'app', 'cat', artifact]);
  assert.equal(createHash('sha256').update(backup).digest('hex'), first.sha256);
  // Keep the event loop running while the old HTTP listener closes its connections.
  await run('docker', ['compose', '-p', project!, 'down'], { timeout: 90_000 });
  await run('docker', ['compose', '-p', project!, 'up', '--wait', '--wait-timeout', '90'], { timeout: 100_000 });
  token = await sandboxToken('api');
  assert.deepEqual(await (await read(first.exportId)).json(), before);

  compose(['exec', '-T', 'app', 'rm', artifact]);
  try {
    assert.equal((await read(first.exportId)).status, 503);
  } finally {
    compose(['exec', '-T', 'app', 'sh', '-c', 'umask 077; cat > "$1"', 'restore', artifact], backup);
  }
  assert.deepEqual(await (await read(first.exportId)).json(), before);
});
