import { readdirSync, readFileSync } from 'node:fs';

const roots = ['apps', 'packages', 'scripts', 'tests'];
const source = /\.(?:[cm]?[jt]sx?|astro|css)$/;
let overLimit = 0;
for (const root of roots) {
  const directory = new URL(`../${root}/`, import.meta.url);
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !source.test(file.name)) continue;
    const path = `${file.parentPath}/${file.name}`;
    const lines = readFileSync(path, 'utf8').trimEnd().split('\n').length;
    if (lines <= 500) continue;
    overLimit++;
    console.error(`${path} has ${lines} lines. The limit is 500.`);
  }
}
if (overLimit) process.exitCode = 1;
