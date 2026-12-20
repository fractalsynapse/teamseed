const qualifiedName = String.raw`(?:"?[a-z_][a-z0-9_]*"?\s*\.\s*)?"?([a-z_][a-z0-9_]*)"?`;
const directReference = new RegExp(String.raw`\b(?:FROM|JOIN|UPDATE|INTO|COPY|TRUNCATE(?:\s+TABLE)?|LOCK(?:\s+TABLE)?|(?:ALTER|DROP)\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX\s+[\w"]+\s+ON)\s+(?:(?:IF\s+EXISTS|ONLY)\s+)*${qualifiedName}\b`, 'gi');

export function coreSchemaReference(source: string, coreTables: ReadonlySet<string>) {
  for (const match of source.matchAll(directReference)) {
    const table = match[1].toLowerCase();
    if (coreTables.has(table)) return table;
  }
}
