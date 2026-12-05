import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { localArtifacts } from '../src/artifacts.ts';

test('an interrupted write exposes no partial file and a successful retry yields exact bytes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'teamseed-exports-'));
  const artifacts = localArtifacts(directory);
  function* interrupted() {
    yield 'incomplete';
    throw new Error('interrupted stream');
  }
  try {
    await assert.rejects(artifacts.write('pack_test', interrupted()), /interrupted stream/);
    assert.deepEqual(await readdir(directory), []);
    const source = ['# Exact edition\n', 'Verified UTF-8: café.\n'];
    const checksum = await artifacts.write('pack_test', source);
    assert.equal(checksum, createHash('sha256').update(source.join('')).digest('hex'));
    assert.equal(await artifacts.read('pack_test'), source.join(''));
    const { stream, size } = await artifacts.download('pack_test');
    assert.equal(size, Buffer.byteLength(source.join('')));
    assert.equal(await new Response(stream).text(), source.join(''));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
