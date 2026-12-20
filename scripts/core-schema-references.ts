const qualifiedName = String.raw`(?:"?[a-z_][a-z0-9_]*"?\s*\.\s*)?"?([a-z_][a-z0-9_]*)"?`;
const directReference = new RegExp(String.raw`\b(?:FROM|JOIN|UPDATE|INTO|COPY|TRUNCATE(?:\s+TABLE)?|LOCK(?:\s+TABLE)?|(?:ALTER|DROP)\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX\s+[\w"]+\s+ON)\s+(?:(?:IF\s+EXISTS|ONLY)\s+)*${qualifiedName}\b`, 'gi');

export function coreSchemaReference(source: string, coreTables: ReadonlySet<string>) {
  for (const template of source.matchAll(/`([^`]+)`/g)) {
    const query = template[1];
    const projections = [...query.matchAll(/\b(?:FROM|JOIN)\s+\$\{[^{}]*\.readProjection\(['"]([\w-]+)['"]\)\}\s+(?:AS\s+)?("?\w+"?)/gi)];
    if (!projections.length) continue;
    for (const lock of query.matchAll(/\bFOR\s+(?:NO\s+KEY\s+UPDATE|KEY\s+SHARE|UPDATE|SHARE)(?:\s+OF\s+("?\w+"?(?:\s*,\s*"?\w+"?)*))?/gi)) {
      const targets = lock[1]?.split(',').map(alias => alias.trim().replaceAll('"', '').toLowerCase());
      const locked = projections.find(match => !targets || targets.includes(match[2].replaceAll('"', '').toLowerCase()));
      if (locked) return `read projection ${locked[1]}`;
    }
  }
  for (const match of source.matchAll(directReference)) {
    const table = match[1].toLowerCase();
    if (coreTables.has(table)) return table;
  }
}
