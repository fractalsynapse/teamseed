import { sitePath } from '../../ui/src/site/routes.ts';
import { readApprovedFile } from '../../runtime/src/catalog-files.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';

const { resources } = readApprovedFile<{ resources: { observation: { uriTemplate: string } } }>('mcp.yaml');

export function observationCitation(measureId: string, observationId: string) {
  return expandPath(resources.observation.uriTemplate, { measureId, observationId });
}

export function observationPath(measureId: string, observationId: string) {
  return `${sitePath('measure', { measureId })}?${new URLSearchParams({ observationId })}`;
}

export function splitObservationCitations(text: string) {
  const pattern = /teamseed:\/\/measures\/([a-zA-Z0-9_-]+)\/observations\/([a-zA-Z0-9_-]+)/g;
  let position = 0;
  const parts: { text: string; path?: string }[] = [];
  for (const match of text.matchAll(pattern)) {
    if (match.index > position) parts.push({ text: text.slice(position, match.index) });
    parts.push({ text: match[0], path: observationPath(match[1], match[2]) });
    position = match.index + match[0].length;
  }
  return [...parts, { text: text.slice(position) }];
}
