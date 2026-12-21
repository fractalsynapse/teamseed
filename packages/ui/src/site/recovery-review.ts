import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { RecoveryDetail } from '../../../access/src/identity-recovery.ts';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { WebLocals } from '../../../runtime/src/request-context.ts';
import { classNames, membershipDeadline, membershipStates, membershipTime } from '../work/membership-labels.ts';
import { impactLabels, providerLabels, recoveryDecisions } from '../work/recovery-labels.ts';
import { apiEndpoint, fetchOperation } from './api-client.ts';
import { sitePath } from './routes.ts';

const proofHeadings = { teamseed: 'Existing Teamseed account', platfolio: 'Platfolio-linked account under review' };
const capacity = { individual: 'Individual membership', authorized_representative: 'Authorized representative',
  affiliation_only: 'Verified affiliation only' };

export function cooperativeRecoveryReview(locals: WebLocals): NonNullable<SharedPageContext['recoveryReview']> {
  return {
    connectionsPath: sitePath('admin-identity'),
    allowed: account => account.capabilities.includes('identity:admin'),
    csrf: csrfForRequest,
    endpoint: recoveryId => expandPath(apiEndpoint('recordIdentityRecoveryDisposition'), { recoveryId }),
    now: () => locals.referenceTime?.getTime() ?? Date.now(),
    time: membershipTime,
    deadline: membershipDeadline,
    impactLabel: kind => impactLabels[kind as keyof typeof impactLabels] ?? kind,
    dispositions: recoveryDecisions,
    async read(request, recoveryId) {
      const response = await fetchOperation(request, 'getIdentityRecoveryCase', { recoveryId });
      if (!response.ok) return;
      const recovery: RecoveryDetail = await response.json();
      const proofs = [...recovery.proofs].sort((a, b) => Number(a.provider !== 'teamseed') - Number(b.provider !== 'teamseed'));
      const disposition = recovery.disposition;
      return {
        state: recovery.state, path: recovery.path, revision: recovery.revision, impacts: recovery.impacts,
        disposition: disposition && {
          label: recoveryDecisions[disposition.decision], reason: disposition.reason, recordedAt: disposition.recordedAt,
          actor: locals.participantLabel?.(disposition.actorId) ?? disposition.actorId,
        },
        proofs: proofs.map(proof => ({
          title: proofHeadings[proof.provider as keyof typeof proofHeadings] ?? proof.provider,
          providerLabel: providerLabels[proof.provider] ?? proof.provider,
          displayName: proof.accountSummary?.displayName, verifiedAt: proof.verifiedAt, expiresAt: proof.expiresAt,
          records: proof.accountSummary && 'holdings' in proof.accountSummary ? proof.accountSummary.holdings.map(holding =>
            [holding.organizationName, classNames[holding.class as keyof typeof classNames], membershipStates[holding.state], capacity[holding.capacity]]
              .filter(Boolean).join(' · ')) : undefined,
        })),
      };
    },
  };
}
