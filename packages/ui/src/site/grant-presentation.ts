import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { sponsoredGrantWorkflow } from '@fractalsynapse/treeseed/identity/sponsored-grant-workflow';
import type { capabilityGrantWorkflow } from '@fractalsynapse/treeseed/workspace/capability-grant-workflow';
import type { authorityDelegationOptions } from '../../../access/src/authority.ts';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { LibraryPage } from '../../../knowledge/src/library.ts';
import type { TeamPage } from '../../../workspace/src/teams.ts';
import { agentPermissions } from '../work/agent-permissions.ts';
import { apiEndpoint, fetchOperation } from './api-client.ts';
import type { Detail } from './knowledge-client.ts';
import { selectedOption } from './named-picker.ts';
import { sitePath } from './routes.ts';

async function groups(request: Request) {
  const response = await fetchOperation(request, 'listTeams');
  if (!response.ok) return;
  const page: TeamPage = await response.json();
  return page.items;
}
const fields: Record<string, string> = {
  'knowledge:read': 'Read knowledge', 'knowledge:draft': 'Draft official documents', 'workspace:read': 'Open the workspace',
  'search:read': 'Search', 'knowledge:export': 'Export knowledge', 'membership:admin': 'Administer memberships',
  'authority:admin': 'Administer authority', 'identity:admin': 'Manage identity connections',
  'proposals:read_review': 'Read proposal reviews', 'proposals:review': 'Review proposals', 'publication:manage': 'Manage publications',
  'progress:manage': 'Manage projects and measures',
};
const labelFor = (capability: string) => fields[capability] ?? agentPermissions.find(({ id }) => id === capability)?.label ?? capability;

export const cooperativeAuthority: SharedPageContext['authority'] = {
  path: sitePath('admin-authority'), administration: sitePath('administration'),
  introduction: 'These grants cover Teamseed work. Manage organization representatives under',
  related: { label: 'People & memberships', path: sitePath('admin-memberships') },
  allowed: account => account.capabilities.includes('authority:admin'), groups,
  csrf: request => csrfForRequest(request) ?? '',
  createEndpoint: apiEndpoint('createAuthorityGrant'), optionPath: apiEndpoint('listAuthorityParticipantOptions'),
  revokeEndpoint: grantId => expandPath(apiEndpoint('revokeAuthorityGrant'), { grantId }),
  labels(capabilities) {
    const combinedReview = capabilities.includes('proposals:read_review') && capabilities.includes('proposals:review');
    return capabilities.flatMap(capability => combinedReview && capability === 'proposals:read_review' ? ['Read and review proposals']
      : combinedReview && capability === 'proposals:review' ? [] : [labelFor(capability)]).join(', ');
  },
  async participant(request, id) {
    return (await selectedOption(request, 'listAuthorityParticipantOptions', 'participantId', id, {}, { purpose: 'filter' })) ?? undefined;
  },
  async list(request, query) {
    const response = await fetchOperation(request, 'listAuthorityGrants', {}, query);
    return response.ok ? response.json() as ReturnType<ReturnType<typeof capabilityGrantWorkflow>["list"]> : undefined;
  },
  async choices(request, teamId) {
    const response = await fetchOperation(request, 'getAuthorityDelegationOptions', {}, teamId ? new URLSearchParams({ teamId }) : undefined);
    const options: Awaited<ReturnType<typeof authorityDelegationOptions>> | undefined = response.ok ? await response.json() : undefined;
    return options?.capabilities.map(value => ({ value, label: labelFor(value) })) ?? [];
  },
};

export function cooperativeAgents(mcpEndpoint: string): SharedPageContext['agents'] {
  return {
    path: sitePath('agent-grants'), mcpEndpoint, createEndpoint: apiEndpoint('createAgentGrant'),
    documentsEndpoint: `${apiEndpoint('listDocuments')}?edition=any`, permissions: agentPermissions,
    defaultPermission: 'knowledge:read', quickPermissions: ['knowledge:read', 'knowledge:draft'],
    handoffPermissions: ['knowledge:read', 'knowledge:draft', 'proposals:draft'],
    retainedLink: 'Open saved proposal', retainedMessage: 'The assistant’s saved work is available to people with access to the proposal.',
    briefInstruction: 'Return exact citations and links to any draft for the sponsor to review.',
    handoffNote: 'A person reviews and sends any proposal the agent prepares.',
    csrf: request => csrfForRequest(request) ?? '',
    revokeEndpoint: grantId => expandPath(apiEndpoint('revokeAgentGrant'), { grantId }),
    allowed: account => account.capabilities.includes('agents:manage'),
    canReadDocuments: account => account.capabilities.includes('knowledge:read'), groups,
    async list(request, cursor) {
      const response = await fetchOperation(request, 'listAgentGrants', {}, cursor ? new URLSearchParams({ cursor }) : undefined);
      if (!response.ok) return;
      type List = Awaited<ReturnType<ReturnType<typeof sponsoredGrantWorkflow>['list']>>;
      type Grant = List['items'][number] & { retainedProposalReviews?: { candidateNumber: number; title: string; path: string }[] };
      const { items, nextCursor } = await response.json() as Omit<List, 'items'> & { items: Grant[] };
      return { nextCursor, items: items.map(grant => ({
        ...grant, retained: grant.retainedProposalReviews?.map(review => ({
          path: review.path, label: `${review.title} · Candidate v${review.candidateNumber}`,
        })),
      })) };
    },
    async document(request, id) {
      const response = await fetchOperation(request, 'getDocument', { documentId: id });
      if (!response.ok) return;
      const detail: Detail = await response.json();
      return { id, label: detail.document.title, path: detail.selectedVersion ? sitePath('document', { documentId: id }) : undefined };
    },
    async documents(request, query) {
      const response = await fetchOperation(request, 'listDocuments', {}, query);
      return response.ok ? response.json() as Promise<LibraryPage> : undefined;
    },
  };
}
