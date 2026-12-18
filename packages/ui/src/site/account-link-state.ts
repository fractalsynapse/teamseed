import type { workspaceSession } from '../../../workspace/src/workspace-session.ts';
import { sitePath } from './routes.ts';

export function accountLinkState(account: Awaited<ReturnType<typeof workspaceSession>>, query: URLSearchParams) {
  const issue = query.get('issue');
  const solePlatfolio = account.identities.length === 1 && account.identities[0].provider === 'platfolio';
  const protectedView = solePlatfolio && query.get('sign-in') === 'protected';
  const connectedProvider = query.get('connected');
  const removedProvider = query.get('unlinked');
  const linked = account.identities.length > 1 && account.identities.some(({ provider }) => provider === connectedProvider);
  const unlinked = (removedProvider === 'teamseed' || removedProvider === 'platfolio') && account.identities.length === 1
    && account.identities.every(({ provider }) => provider !== removedProvider);
  const result = linked ? 'linked' : unlinked ? 'unlinked' : undefined;
  const resultProvider = (linked ? connectedProvider : removedProvider) === 'platfolio' ? 'Platfolio' : 'Teamseed';
  const conflict = query.get('recovery') === 'opened' && account.identityRecoveries?.some(({ state }) => state === 'proof_required')
    ? 'focused' : issue === 'link' ? 'inline' : undefined;
  const message = issue === 'expired' ? 'This link request expired. Start from your sign-in methods again.' : issue === 'recovery'
      ? 'Provider proof could not be verified. Try again using your recorded sign-in.' : '';
  const accountRecovery = `${sitePath('account-recovery')}?linked=1`;
  const overviewPath = sitePath('account');
  const profilePath = account.capabilities.includes('account:write') && !result && !protectedView && !issue && !conflict &&
    account.identities.some(({ id, provider }) => id === account.sessionIdentityId && provider === 'teamseed') ? `${overviewPath}?profile=1` : undefined;
  return { issue, solePlatfolio, protectedView, linked, result, resultProvider, conflict, message, accountRecovery, profilePath };
}
