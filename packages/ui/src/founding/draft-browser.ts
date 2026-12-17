import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { DraftKind } from '../../../founding/src/draft-model.ts';

export type SetupEndpoints = { state: string; claim: string; save: string; complete: string; history: string; exact: string; comparison: string;
  handoff: string; authorize: string; revoke: string; suggest: string; mcp: string; importBook: string; configuration: string; evaluate: string;
  edition: string };
export type DraftRoute = { step?: 'bylaws' | 'voting-policy'; view?: 'history' | 'read' | 'changes'; document?: DraftKind;
  draft?: string; from?: string; to?: string; handoff?: string; section?: string; configuration?: string };
export const foundingDocumentsPath = '/setup?step=bylaws';
export const kindLabel = (kind: DraftKind) => kind === 'bylaws' ? 'Bylaws' : 'Initial voting policy';

export function foundingPath(route: DraftRoute = {}) {
  const params = new URLSearchParams({ step: route.step ?? (route.document === 'voting_policy' || route.configuration ? 'voting-policy' : 'bylaws') });
  for (const [name, value] of Object.entries(route)) if (value && name !== 'section') params.set(name, value);
  return '/setup?' + params + (route.section ? '#' + encodeURIComponent(route.section) : '');
}

export function normalizeDraftRoute(params: URLSearchParams): DraftRoute {
  const kind = params.get('document');
  const view = params.get('view');
  const handoff = params.get('handoff');
  const id = (key: string) => {
    const value = params.get(key) ?? '';
    return /^founding_draft_[A-Za-z0-9_-]{1,100}$/.test(value) ? value : undefined;
  };
  const configuration = params.get('configuration') ?? '';
  const step = params.get('step');
  return { step: step === 'bylaws' || step === 'voting-policy' ? step : undefined, document: kind === 'voting_policy' ? kind : 'bylaws',
    view: view === 'history' || view === 'read' || view === 'changes' ? view : undefined,
    handoff: handoff && /^(1|suggestion_[A-Za-z0-9_-]{1,100})$/.test(handoff) ? handoff : undefined,
    draft: id('draft'), from: id('from'), to: id('to'),
    configuration: /^founding_configuration_[A-Za-z0-9_-]{1,100}$/.test(configuration) ? configuration : undefined };
}

export const configurationUrl = (endpoints: SetupEndpoints, configurationId: string) => expandPath(endpoints.configuration, { configurationId });

export function readDraftUrl(endpoints: SetupEndpoints, kind: DraftKind, draftId: string) {
  return expandPath(endpoints.exact, { documentKind: kind, draftId });
}
export const historyUrl = (endpoints: SetupEndpoints, documentKind: DraftKind) => expandPath(endpoints.history, { documentKind });
export const comparisonUrl = (endpoints: SetupEndpoints, documentKind: DraftKind, from: string, to: string) =>
  expandPath(endpoints.comparison, { documentKind }) + '?' + new URLSearchParams({ fromDraftId: from, toDraftId: to });
export const handoffUrl = (endpoints: SetupEndpoints, handoff?: string) =>
  endpoints.handoff + (handoff && handoff !== '1' ? '?' + new URLSearchParams({ suggestionId: handoff }) : '');
