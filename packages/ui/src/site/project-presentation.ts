import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import { membershipDate, membershipShortDate } from '../work/membership-labels.ts';
import { apiEndpoint } from './api-client.ts';
import { projectCreationReturn, projectTeams, readProject, readProjectList, strategyProjectPath } from './project-client.ts';
import { sitePath } from './routes.ts';

export const cooperativeProjects: SharedPageContext['projects'] = {
  parameter: 'projectId', directory: sitePath('projects'), createPath: sitePath('project-new'),
  introduction: 'Find the work that supports your cooperative’s strategies.',
  emptyHint: 'Create a project profile to link work to a strategy.', storageKey: 'teamseed.page',
  createEndpoint: apiEndpoint('createProject'), titlePlaceholder: 'Supplier guide refresh',
  archiveConsequences: ['Reporters lose the ability to attribute new updates to this project.',
    'Readers can still open its earlier updates and their exact strategy editions.'],
  restoredMessage: 'Project restored. Linked strategies can receive new reports.',
  canRead: account => account.capabilities.includes('progress:read'),
  canCreate: account => account.capabilities.includes('progress:manage'),
  csrf: request => csrfForRequest(request) ?? '',
  referenceTime: () => visualReferenceTime() ?? new Date(),
  date: membershipDate, shortDate: membershipShortDate,
  list: readProjectList, read: readProject, scopes: projectTeams,
  async creationReturn(request, url) {
    const strategyId = await projectCreationReturn(request, url.searchParams.get('strategyId'));
    return strategyId ? strategyProjectPath(strategyId, { action: 'link' }) : undefined;
  },
  readEndpoint: projectId => expandPath(apiEndpoint('getProject'), { projectId }),
  updateEndpoint: projectId => expandPath(apiEndpoint('updateProject'), { projectId }),
};
