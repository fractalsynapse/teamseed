const scenario = (file: string, ...args: string[]) => ['node', `tests/visual/scenarios/${file}.mts`, ...args];
const publication = (file: string, ...args: string[]) => ['node', `tests/visual/publication/${file}.mts`, ...args];
const browser = (...args: string[]) => ['npx', 'playwright', 'test', '--workers=1', ...args];
const isolated = (command: string[]) => ['node', 'tests/visual/isolated-browser.mts', ...command];

export const plan: Record<string, string[][]> = {
  home: [scenario('installation-entry')],
  'corporate-home': [scenario('home')],
  'public-record': [
    scenario('library-catalog-fixture', 'seed'),
    scenario('library-catalog'),
    scenario('library-catalog-fixture', 'clear'),
    scenario('library-fixture', 'before'),
    scenario('public-record', 'compare', 'before', 'before'),
    scenario('library-fixture', 'withdraw'),
    scenario('public-record', 'compare', 'after', 'after'),
    scenario('library-fixture', 'large'),
    scenario('library-scale'),
    scenario('library-fixture', 'clear'),
  ],
  'public-edition': [publication('publication-preview'), publication('public-current', 'current')],
  'public-version': [publication('public-current', 'exact'), scenario('restore-supplier-fixture')],
  'investor-prospectus': [],
  'sign-in': [scenario('sign-in', 'compare', 'default'), scenario('sign-in', 'compare', 'unavailable', 'unavailable')],
  'account-recovery': [scenario('account-recovery', 'compare', 'default'), scenario('account-recovery', 'compare', 'linked')],
  'provider-teamseed-login': [scenario('provider-basic', 'provider-teamseed-login')],
  'provider-invalid-credentials': [scenario('provider-basic', 'provider-invalid-credentials')],
  'provider-platfolio-login': [scenario('provider-basic', 'provider-platfolio-login')],
  'provider-reset-credentials': [scenario('provider-basic', 'provider-reset-credentials')],
  'workspace': [
    scenario('workspace-pending'),
    scenario('workspace-active'),
    isolated(browser('ballot-lifecycle.spec.ts', 'proposals.spec.ts', '--project','desktop',
      '--grep','a supplier casts through|a scoped agent hands')),
  ],
  'search': [scenario('search')],
  'account': [scenario('account-sign-in-details'), scenario('account-overview'), scenario('account-dialogs')],
  'notices': [scenario('notices')],
  'membership-request': [
    scenario('account-membership', 'fixtures'), scenario('account-membership', 'admission'),
    ['env','TEAMSEED_CAPTURE_AFFILIATION=1', ...browser('ballot-lifecycle.spec.ts', '--project','desktop','--grep','a former representative')],
  ],
  'agent-grants': [scenario('agent-grants', 'verified')],
  'knowledge': [scenario('knowledge', 'catalog'), scenario('knowledge', 'exports')],
  'document-version': [
    ['env', 'TEAMSEED_POLICY_READER_GATE=1', ...browser('voting-policy.spec.ts', '--grep', 'an operator reads the local policy edition')],
    scenario('document-version'),
    isolated(scenario('draft-proposal-handoff', 'document-version')),
  ],
  'document-revision': [scenario('document-revision'), scenario('policy-editor-parity'), isolated(scenario('draft-proposal-handoff', 'document-revision'))],
  'proposal': [
    scenario('proposal', 'verified', 'main'), scenario('proposal', 'verified', 'moderation'), scenario('proposal', 'verified', 'updated'),
    isolated(scenario('proposal-argument-history')),
    isolated(browser('proposals.spec.ts', '--project', 'desktop')),
  ],
  'ballots': [scenario('audit-ballot-list-fixture'), scenario('ballots', 'verified')],
  'ballot': [scenario('ballot', 'verified'), scenario('ballot-late')],
  'decisions': [scenario('decisions', 'verified')],
  'chamber': [isolated(scenario('chamber'))],
  'progress': [isolated(scenario('progress'))],
  'measures': [isolated(scenario('measures'))],
  'measure': [isolated(scenario('measure'))],
  'strategy-progress': [isolated(scenario('strategy-progress'))],
  'administration': [isolated(scenario('administration'))],
  'admin-memberships': [isolated(scenario('admin-memberships'))],
  'admin-member': [isolated(scenario('admin-member'))],
  'admin-authority': [isolated(scenario('admin-authority'))],
  'admin-identity': [isolated(scenario('admin-identity')), isolated(scenario('admin-identity-tls'))],
  'admin-identity-recovery': [isolated(scenario('admin-identity-recovery'))],
  'admin-policies': [isolated(scenario('admin-policies'))],
  'admin-publications': [isolated(publication('publications-latest'))],
  'publication-preview': [isolated(publication('preview'))],
  'admin-audit': [isolated(scenario('admin-audit'))],
  'mcp-client': [scenario('mcp-client')],
  'employee-recruiting': [],
};

export function commandsFor(page: string) {
  return plan[page] ?? [scenario(page)];
}

const fixtureParents: Record<string, string> = {
  'public-edition': 'public-record',
  'public-version': 'public-edition',
  invitation: 'invitations',
  'membership-request': 'invitation',
  proposal: 'governance',
  'proposal-review': 'proposal',
  ballots: 'proposal-review',
  ballot: 'ballots',
  'vote-receipt': 'ballot',
  decisions: 'ballots',
  decision: 'decisions',
};

export function fixtureParent(page: string) {
  return Object.hasOwn(fixtureParents, page) ? fixtureParents[page] : undefined;
}

export function pagesFor<T extends { id: string }>(catalog: T[], requested: string[]) {
  if (!requested.length) return catalog;
  const included = new Set();
  function include(id: string) {
    if (!catalog.some((page) => page.id === id)) throw new Error(`Unknown page supplied to the visual gate: ${id}`);
    if (included.has(id)) return;
    included.add(id);
    const parent = fixtureParent(id);
    if (parent) include(parent);
  }
  for (const id of requested) include(id);
  return catalog.filter(({ id }) => included.has(id));
}
