import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { identityConnectionWorkflow } from '@fractalsynapse/treeseed/identity/connection-workflow';
import type { listIdentityRecoveries } from '../../../access/src/identity-recovery.ts';
import type { listAuditEvents } from '../../../governance/src/argument-audit.ts';
import { readLocalConfig } from '../../../runtime/src/local-config.ts';
import type { PublicWorkspaceProfile } from '../../../runtime/src/installation.ts';
import { membershipDeadline } from '../work/membership-labels.ts';
import { recoveryStates } from '../work/recovery-labels.ts';
import { apiEndpoint, fetchOperation } from './api-client.ts';
import { sitePath } from './routes.ts';

export const cooperativeAudit: SharedPageContext['audit'] = {
  path: sitePath('admin-audit'), administration: sitePath('administration'), storageKey: 'teamseed.page',
  allowed: account => account.capabilities.includes('audit:read'),
  filters(query) {
    const selected = new URLSearchParams();
    for (const key of ['proposalId', 'candidateVersionId', 'argumentId']) {
      const value = query.get(key);
      if (value !== null) selected.set(key, value);
    }
    return selected;
  },
  async read(request, filter, cursor) {
    const mode = filter.get('argumentId') ? 'moderation' : filter.get('proposalId') && filter.get('candidateVersionId') ? 'handoff' : undefined;
    const query = new URLSearchParams(filter);
    query.set('limit', mode ? '20' : '5');
    if (cursor) query.set('cursor', cursor);
    const response = await fetchOperation(request, 'listAuditEvents', {}, query);
    if (!response.ok) return;
    const page: Awaited<ReturnType<typeof listAuditEvents>> = await response.json();
    const current = page.items.find(event => event.candidate)?.candidate;
    const caption = mode === 'moderation' ? 'Moderation record' : mode === 'handoff'
      ? current ? `${current.title} · Candidate v${current.number}` : 'Candidate handoff'
      : 'Review recorded actions and follow them to their source records.';
    return { caption, events: page.items, mode, nextCursor: page.nextCursor };
  },
};

export function cooperativeIdentity(profile: PublicWorkspaceProfile): SharedPageContext['identity'] {
  return {
    path: sitePath('admin-identity'), administration: sitePath('administration'), signIn: sitePath('sign-in'),
    workspaceName: profile.name,
    allowed: account => account.capabilities.includes('identity:admin'),
    csrf: request => csrfForRequest(request) ?? '',
    providerName: provider => readLocalConfig().brokers[provider]?.label ?? provider,
    providerHelp: provider => profile.signInOptions?.find(choice => choice.provider === provider)?.helpText,
    checkedAt: instant => membershipDeadline(instant, ' · '),
    saveEndpoint: connectionId => expandPath(apiEndpoint('saveIdentityConnection'), { connectionId }),
    disableEndpoint: connectionId => expandPath(apiEndpoint('disableIdentityConnection'), { connectionId }),
    verifyEndpoint: connectionId => expandPath(apiEndpoint('verifyIdentityConnection'), { connectionId }),
    async connections(request) {
      const response = await fetchOperation(request, 'listIdentityConnections');
      return response.ok ? response.json() as ReturnType<ReturnType<typeof identityConnectionWorkflow>['list']> : undefined;
    },
    async options(request, connectionId) {
      const response = await fetchOperation(request, 'listIdentityConnectionOptions', { connectionId });
      return response.ok ? response.json() as ReturnType<ReturnType<typeof identityConnectionWorkflow>['options']> : undefined;
    },
    async recoveries(request, cursor) {
      const response = await fetchOperation(request, 'listIdentityRecoveryCases', {}, cursor ? new URLSearchParams({ cursor }) : undefined);
      if (!response.ok) return;
      const { items, nextCursor }: Awaited<ReturnType<typeof listIdentityRecoveries>> = await response.json();
      return { nextCursor, items: items.map(entry => ({
        path: entry.path, title: entry.proofs.map(({ participantId }) => participantId).join(' and '), label: recoveryStates[entry.state],
      })) };
    },
  };
}
