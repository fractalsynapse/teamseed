import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { HistoricalKnowledgeBackups } from '@fractalsynapse/treeseed/xml/historical-workflow';
import type { seriesMetadata } from '../../../knowledge/src/xml/snapshots.ts';
import { apiEndpoint, fetchOperation } from './api-client.ts';
import { sitePath } from './routes.ts';

export const cooperativeBackups: SharedPageContext['backups'] = {
  path: sitePath('knowledge-xml-admin'), administration: sitePath('administration'), library: sitePath('knowledge'),
  currentExport: sitePath('knowledge-xml'), startEndpoint: apiEndpoint('startKnowledgeXmlBackup'), adminLabel: 'your cooperative’s administrator',
  countLabels: { governance_books: 'Documents', governance_editions: 'Editions', ballots: 'Ballots' }, downloadPrefix: 'teamseed',
  isTemplateView: url => ['template', 'new', 'edit', 'dependencies'].includes(url.searchParams.get('view') ?? ''),
  csrf: csrfForRequest,
  mayRead: account => account.capabilities.includes('knowledge:backup_read'),
  mayCreate: account => account.capabilities.includes('knowledge:backup_create'),
  async latest(request) {
    const response = await fetchOperation(request, 'listKnowledgeXmlSeries', {}, new URLSearchParams({ profile: 'historical_knowledge' }));
    if (!response.ok) return;
    const page = await response.json() as { items: ReturnType<typeof seriesMetadata>[] };
    return page.items[0];
  },
  async job(request, backupId) {
    const response = await fetchOperation(request, 'getKnowledgeXmlBackup', { backupId });
    return response.ok ? response.json() as Awaited<ReturnType<HistoricalKnowledgeBackups<never>['status']>> : undefined;
  },
};
