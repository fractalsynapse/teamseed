import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import type { TeamPage } from '../../../workspace/src/teams.ts';
import type { HomeTask } from '../../../workspace/src/work-home.ts';
import { fetchOperation } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';

export const readCooperativeHome: SharedPageContext['home']['read'] = async request => {
  const { account } = await workspaceEntry(request, new URL(request.url));
  if (!account) return;
  const active = account.capabilities.includes('workspace:read');
  const syncing = account.platfolioActivity?.state === 'syncing';
  const awaiting = account.memberships.some(({ state }) => state === 'pending');
  const limited = !active || (syncing && !account.memberships.some(({ state }) => state === 'active'));
  const [homeResponse, teamsResponse] = !limited
    ? await Promise.all(['getWorkHome', 'listTeams'].map((id) => fetchOperation(request, id))) : [];
  if (!limited && (!homeResponse?.ok || !teamsResponse?.ok)) return;
  const home: { tasks: HomeTask[]; resumePath: string | null; firstMembershipPath?: string } | undefined = await homeResponse?.json();
  const teams: TeamPage | undefined = await teamsResponse?.json();
  const capacities = new Map(account.membershipParticipation.map(item => [item.membershipId, item.capacity]));
  const activeMemberships = account.memberships.filter(item => item.state === 'active'
    && (capacities.get(item.id) === 'individual' || capacities.get(item.id) === 'authorized_representative'));
  const editorial = !limited && Boolean(home?.firstMembershipPath || activeMemberships.length && teams?.items.length);
  const drafts = home?.tasks.filter(({ kind }) => kind === 'draft').map(task => ({ ...task,
    caption: task.candidateNumber ? `Your draft · Version ${task.candidateNumber}` : 'Your draft' })) ?? [];
  return { editorial, limited, drafts, hasSecondaryPanel: activeMemberships.length > 0,
    mainClass: editorial ? "workspace-home people-home people-memberships" : undefined, groups: teams?.items ?? [],
    presentation: { account, limited, syncing, awaiting, home, activeMemberships } };
};
