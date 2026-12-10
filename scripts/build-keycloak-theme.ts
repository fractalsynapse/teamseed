import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';

const destination = process.argv[2];
if (!destination) throw new Error('Provide the Keycloak theme JavaScript output directory.');
await mkdir(destination, { recursive: true });

for (const name of ['broker-profile', 'cooperative-brand']) {
  const source = new URL(`../config/keycloak/scripts/${name}.ts`, import.meta.url);
  const script = stripTypeScriptTypes(await readFile(source, 'utf8'));
  await writeFile(join(destination, name + '.js'), script);
}
