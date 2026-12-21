import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import type { SignInDetails } from '@fractalsynapse/treeseed/identity/account-provider';
import { cooperativeReaderOptions } from '../../../knowledge/src/reader-markdown.ts';
import { accountLinkState } from './account-link-state.ts';
import { browserCookie, browserCsrf, browserProof, readBrowserCookie } from '../../../access/src/browser-intents.ts';
import { identifyResume, safeResume } from '../../../access/src/return-paths.ts';
import { brandSlots } from '../../../runtime/src/presentation.ts';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import type { LibraryPage } from '../../../knowledge/src/library.ts';
import type { WebLocals } from '../../../runtime/src/request-context.ts';
import type { listMemberships } from '../../../access/src/membership/memberships.ts';
import type { listInvitations } from '../../../access/src/membership/invitations.ts';
import type { searchWorkspace } from '../../../workspace/src/search.ts';
import type { CooperativeNoticePage } from '../../../workspace/src/notices.ts';
import type { TeamSummary } from '../../../workspace/src/teams.ts';
import { publicEditionLabel, publicTypeLabel } from '../public/public-record-labels.ts';
import { readerRelations } from '../public/reader-relations.ts';
import { chamberLabel, membershipDate, membershipDeadline } from '../work/membership-labels.ts';
import { noticeLabels, noticeOptions, noticeRefreshEvent } from '../work/notice-labels.ts';
import { apiEndpoint, fetchOperation } from './api-client.ts';
import { cooperativePublicLibrary } from './public-library-presentation.ts';
import { cooperativeReleasePages, type CooperativeReleasePages } from './release-presentation.ts';
import { cooperativeDocumentAuthoring, cooperativeDocumentReading } from './document-presentation.ts';
import { cooperativeAgents, cooperativeAuthority } from './grant-presentation.ts';
import { cooperativeBackups } from './backup-presentation.ts';
import { readCooperativeHome } from './home-presentation.ts';
import { cooperativeAudit, cooperativeIdentity } from './admin-presentation.ts';
import { cooperativeRecoveryReview } from './recovery-review.ts';
import { cooperativeProjects } from './project-presentation.ts';
import { cooperativeLibrary } from './library-presentation.ts';
import { loadExportPage } from './export-page.ts';
import { loadPublicBook } from './public-reader.ts';
import { sitePath } from './routes.ts';
import { workspaceEntry } from './workspace-entry.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { PublicBook } from '../../../publication/src/public-records.ts';

const scoped = (path: string, teamId: string) => `${path}?${new URLSearchParams({ teamId })}`;
const noticeDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric',
});
const noticeClock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeStyle: 'short' });

export function sharedCooperativePages(locals: WebLocals): SharedPageContext<PublicBook, CooperativeReleasePages> {
  const { publicProfile, retainedWorkspaceLayout } = locals;
  const help = publicProfile.websiteLinks?.accountAccessPath;
  const recoveryContact = help ? { name: publicProfile.name, href: new URL(help, publicProfile.publicRecordOrigin).href } : undefined;
  return {
    readerOptions: cooperativeReaderOptions,
    recoveryReview: cooperativeRecoveryReview(locals),
    unavailable: {
      path: '/404',
      home: { href: sitePath('home'), label: 'Back to Teamseed' },
      library: { href: sitePath('public-record'), label: 'Browse governance documents' },
    },
    entry: {
      workspace: sitePath('workspace'), signIn: sitePath('sign-in'),
      async signedIn(request) { return (await fetchOperation(request, 'getSession')).ok; },
    },
    auth: {
      recoveryPath: sitePath('account-recovery'), continueEndpoint: apiEndpoint('createContinuation'),
      primaryProvider: 'teamseed',
      choices: publicProfile.signInOptions ?? [{ provider: 'teamseed', label: 'Use your cooperative account' }],
      providerLabels: locals.signInBrokerLabels, heading: publicProfile.signInHeading,
      introduction: 'Access the cooperative’s documents, proposals, and decisions.',
      accountMismatch: 'This sign-in does not match a Teamseed account.',
      resetHref: locals.teamseedPasswordReset, resetLabel: 'Reset Teamseed password',
      resetIntro: 'Reset the password for the Teamseed account you use to sign in.',
      primaryRecoveryLabel: 'Recover a Teamseed account', primaryRecoveryHelp: 'Get a reset link for your Teamseed sign-in.',
      recoveryContact, safeResume, identifyResume,
      browser: { browserCookie, browserCsrf, browserProof, readBrowserCookie },
    },
    search: {
      path: sitePath('search'), storageKey: 'teamseed.page', defaultEdition: 'effective',
      recordKinds: { document: 'Documents', proposal: 'Proposals', decision: 'Decisions', measure: 'Measures' },
      editions: { effective: 'In force', draft: 'Drafts', historical: 'Earlier editions', any: 'All editions' },
      kindHeadings: { document: { historical: 'Earlier document editions' } },
      allowed: account => account.capabilities.includes('workspace:read'),
      async read(request, filters) {
        const response = await fetchOperation(request, 'search', {}, filters);
        if (!response.ok) return { status: response.status };
        const page: Awaited<ReturnType<typeof searchWorkspace>> = await response.json();
        return { status: response.status, nextCursor: page.nextCursor, items: page.items.map(item => {
          const { target, documentType, candidateNumber, effectiveAt, teamLabel, contextLabel, relatedStrategyTitle, targetEditionNumber, stateLabel } = item;
          const row = { ...item, kind: target.type };
          const typeLabel = documentType ? documentType[0].toUpperCase() + documentType.slice(1) : undefined;
          if (target.type === 'measure') return { ...row,
            caption: relatedStrategyTitle ? `Measure · ${relatedStrategyTitle}` : 'Measure',
            supporting: [targetEditionNumber ? `Target from v${targetEditionNumber}` : stateLabel] };
          if (target.type === 'proposal') return { ...row,
            caption: [typeLabel ? `${typeLabel} revision` : undefined, candidateNumber ? `Candidate v${candidateNumber}` : undefined].filter(Boolean).join(' · '),
            supporting: [stateLabel, teamLabel ?? contextLabel].filter((value): value is string => Boolean(value)) };
          const supporting = [effectiveAt ? `Effective ${membershipDate(effectiveAt)}` : undefined, teamLabel, !effectiveAt && !teamLabel ? contextLabel : undefined]
            .filter((value): value is string => Boolean(value && value !== stateLabel));
          const caption = target.type === 'document'
            ? stateLabel.replace(/ · In force$/, ' in force').replace(/ · Earlier edition$/, ' · Historical') : stateLabel;
          return { ...row, caption, supporting };
        }) };
      },
      async scopes(request) {
        const response = await fetchOperation(request, 'listTeams');
        if (!response.ok) return;
        const groups: { items: TeamSummary[]; nextCursor: string | null } = await response.json();
        return groups.items;
      },
    },
    invitations: {
      path: sitePath('invitations'), storageKey: 'teamseed.page',
      present: account => ({
        back: { href: sitePath('membership-request'), label: 'Membership' },
        limited: !account.capabilities.includes('workspace:read'), compact: !retainedWorkspaceLayout,
        shellClass: retainedWorkspaceLayout && !account.capabilities.includes('workspace:read') ? 'admission' : undefined,
        backClass: retainedWorkspaceLayout ? 'back-to-membership' : 'workspace-back',
        heading: 'Invitations', section: 'Your invitations',
        introduction: retainedWorkspaceLayout ? 'Review invitations sent to your verified account.' : 'Find your invitations and return to a saved admission.',
        empty: 'You have no invitations. An invitation sent to this account will appear here.',
      }),
      async read(request, cursor) {
        const query = new URLSearchParams(cursor ? { cursor } : {});
        const response = await fetchOperation(request, 'listInvitations', {}, query);
        if (!response.ok) return;
        const page: Awaited<ReturnType<typeof listInvitations>> = await response.json();
        const states = {
          pending: { label: 'Ready to accept', tone: 'attention' },
          accepted: { label: 'Accepted', tone: 'positive' },
          expired: { label: 'Expired' },
          revoked: { label: 'Revoked' },
        } as const;
        const items = page.items.map(({ class: chamber, chamberName, expiresAt, organizationName, path, state }) => {
          const label = chamberLabel(chamber, chamberName);
          const holder = organizationName ? 'Organization' : 'Individual';
          const expiry = `${state === 'pending' ? 'Expires' : 'Expiry'} ${membershipDate(expiresAt)}`;
          const base = { path, title: label, caption: `${organizationName ?? holder} · ${expiry}`, status: states[state] };
          if (!retainedWorkspaceLayout) return {
            ...base,
            ...(state === 'pending' && { status: { label: 'Pending', tone: 'positive' as const } }),
            ...(state === 'accepted' && { status: { label: 'Accepted' }, caption: organizationName ?? 'Individual membership' }),
          };
          return { ...base, title: `${organizationName ? organizationName + ' · ' : ''}${label} invitation`, caption: `${holder} · ${expiry}` };
        });
        return { items, nextCursor: page.nextCursor };
      },
    },
    administration: {
      summary: 'Manage memberships, access, and governance operations.',
      navigationLabel: 'Cooperative administration',
      links: [
        { title: 'People & memberships', id: 'admin-memberships', capability: 'membership:admin', caption: 'Review membership sources, admission decisions, and representatives.' },
        { title: 'Authority', id: 'admin-authority', capability: 'authority:admin', caption: 'Review and delegate specific permissions for people and working groups.' },
        { title: 'Identity connections', id: 'admin-identity', capability: 'identity:admin', caption: 'Configure and verify how people sign in.' },
        { title: 'Voting policy', id: 'admin-policies', capability: 'policies:read', caption: 'Read the cooperative’s voting rules and test them with sample votes.' },
        { title: 'Publications', id: 'admin-publications', capability: 'publication:manage', caption: 'Open and share the exact editions available to visitors.' },
        { title: 'Audit', id: 'admin-audit', capability: 'audit:read', caption: 'Trace administrative and governance actions to their records.' },
        { title: 'Organization settings', id: 'admin-organization', capability: 'authority:admin', caption: 'Set the cooperative name and public reader.' },
        { title: 'Chambers', id: 'admin-chambers', capability: 'authority:admin', caption: 'Configure chamber names, admission rules, and archival.' },
      ].map(({ id, ...section }) => ({
        ...section, href: sitePath(id),
        ...(id === 'admin-publications' && { action: { href: `${sitePath(id)}?manage=1`, label: 'Manage publication records' } }),
      })),
      async priority(request, account) {
        if (!account.capabilities.includes('membership:admin')) return;
        const query = new URLSearchParams({ ...(retainedWorkspaceLayout && { class: 'investor' }), state: 'pending', order: 'oldest_pending', limit: '1' });
        const response = await fetchOperation(request, 'listMemberships', {}, query).catch(() => undefined);
        if (!response?.ok) return;
        const queue: Awaited<ReturnType<typeof listMemberships>> = await response.json();
        const pending = queue.items[0];
        if (!pending) return;
        return {
          title: retainedWorkspaceLayout ? 'Investor admission to review' : 'Admission to review',
          path: sitePath('admin-member', { membershipId: pending.id }), action: 'Review membership',
          caption: `${pending.holderDisplayName}${!retainedWorkspaceLayout && pending.chamberName ? ` · ${pending.chamberName}` : ''} · Pending admission`,
        };
      },
    },
    xmlExports: {
      path: sitePath('knowledge-xml'), library: sitePath('knowledge'), templateLabel: 'Cooperative template', downloadPrefix: 'teamseed',
      countLabels: { document: 'Documents', edition: 'Editions', relationship: 'Relationships', measure: 'Measures', chamber: 'Chambers',
        bylaw: 'Bylaw books', voting_rule: 'Voting rule sets', ballot: 'Ballots' },
      currentCountLabels: { document: 'Documents', relationship: 'Relationships' },
      allowed: account => account.capabilities.includes('knowledge:xml_read'),
      series: (request, seriesId) => fetchOperation(request, 'getKnowledgeXmlSeries', { seriesId }),
      snapshot: (request, snapshotId) => fetchOperation(request, 'getKnowledgeXmlSnapshot', { snapshotId }),
      history: (request, seriesId, query) => fetchOperation(request, 'listKnowledgeXmlSnapshots', { seriesId }, query),
      list: (request, query) => fetchOperation(request, 'listKnowledgeXmlSeries', {}, query),
      async form(request) { return (await loadExportPage(request, 'new', true)).form; },
    },
    account: {
      workspaceName: publicProfile.name, product: 'Teamseed', accountName: 'cooperative account',
      overviewPath: sitePath('account'), signOutPath: `${sitePath('sign-in')}?sign-out=1`,
      recoveryPath: `${sitePath('account-recovery')}?linked=1`, passwordRecoveryPath: sitePath('account-recovery'),
      viewEndpoint: apiEndpoint('getAccountSignInDetails'), verifyEndpoint: apiEndpoint('reauthenticateAccountSignInDetails'),
      beginEndpoint: apiEndpoint('beginAccountSignInChange'), confirmEndpoint: apiEndpoint('confirmAccountSignInChange'),
      savePreferencesEndpoint: apiEndpoint('saveNoticePreferences'), noticeOptions, noticeRefreshEvent,
      csrf: request => csrfForRequest(request) ?? '',
      async allowProfile(request) {
        const url = new URL(request.url);
        const { account } = await workspaceEntry(request, url);
        return Boolean(account && accountLinkState(account, url.searchParams).profilePath);
      },
      async readProfile(request) {
        const response = await fetchOperation(request, 'getAccountSignInDetails').catch(() => null);
        return response?.ok ? response.json() as Promise<SignInDetails> : null;
      },
      async readPreferences(request) {
        const response = await fetchOperation(request, 'getNoticePreferences');
        return response.ok ? response.json() : undefined;
      },
    },
    library: cooperativeLibrary,
    documentReading: cooperativeDocumentReading(),
    documentAuthoring: cooperativeDocumentAuthoring(!retainedWorkspaceLayout),
    backups: cooperativeBackups,
    authority: cooperativeAuthority,
    agents: cooperativeAgents(locals.mcpEndpoint),
    projects: cooperativeProjects,
    releases: cooperativeReleasePages(publicProfile),
    publicLibrary: cooperativePublicLibrary(publicProfile),
    home: { workspaceName: publicProfile.name, library: sitePath('knowledge'), read: readCooperativeHome },
    audit: cooperativeAudit,
    identity: cooperativeIdentity(publicProfile),
    settings: {
      path: sitePath('admin-organization'), administration: sitePath('administration'), library: sitePath('public-record'),
      introduction: 'Manage your cooperative’s identity, sign-in, and public reader.',
      productName: 'Teamseed', profileLabel: 'Cooperative profile', profileId: 'cooperative-profile', nameLabel: 'Cooperative name',
      brandFallback: 'Uses the cooperative name',
      read: request => fetchOperation(request, 'getOrganizationSettings'),
      canManageIdentity: account => account.capabilities.includes('identity:admin'),
      csrf: request => csrfForRequest(request) ?? '',
      endpoint: apiEndpoint('saveOrganizationSettings'),
      brandEndpoints: Object.fromEntries(brandSlots.map(asset => [asset, expandPath(apiEndpoint('saveOrganizationBrandAsset'), { asset })])) as SharedPageContext<PublicBook>['settings']['brandEndpoints'],
      signInPresentation: {
        localName: 'Local account', localLabel: 'Use your cooperative account', endpoint: apiEndpoint('saveSignInSettings'),
        async read(request) {
          const response = await fetchOperation(request, 'getSignInSettings');
          return response.ok ? response.json() : undefined;
        },
      },
      wordmarkTreatment: locals.wordmarkTreatment,
    },
    workspaceEntry,
    reader: {
      profile: publicProfile,
      versionParameter: 'versionId',
      read: loadPublicBook,
      async present(request, book, exact) {
        const adoptedLink = !exact && book.kind === 'decision' ? book.links[0] : undefined;
        const adoptedPath = adoptedLink && /^\/record\/([^/]+)\/versions\/([^/]+)$/.exec(adoptedLink.path);
        const adopted = adoptedPath ? await loadPublicBook(request, adoptedPath[1], adoptedPath[2]) : undefined;
        const adoptedHeading = adopted?.documentType === 'strategy' ? 'Adopted strategy' : undefined;
        if (adopted && adoptedLink) {
          adoptedLink.title = [adopted.title, publicEditionLabel(adopted.editionNumber)].filter(Boolean).join(' · ');
        }
        const typeLabel = book.documentType === 'objective' && retainedWorkspaceLayout
          ? 'Public benefit objective' : publicTypeLabel(book.documentType);
        const editionLinks = book.links.filter(({ path }) => path.startsWith(`${book.publicPath}/versions/`) && path !== book.editionPath);
        return {
          typeLabel, editionLinks, productName: publicProfile.name ?? 'Teamseed',
          quoteTitle: book.kind === 'document',
          citationTitle: book.kind === 'decision' ? 'Cite this decision' : 'Cite this edition',
          currentEditionArrow: book.documentType === 'objective',
          featuredSection: book.successCriterion ? { id: 'book-success-criterion', title: 'Success criterion', text: book.successCriterion } : undefined,
          library: { href: sitePath('public-record'), label: 'Governance documents' },
          relations: readerRelations({ ...book, links: book.links.filter(link => !editionLinks.includes(link)) }, true, adoptedHeading),
        };
      },
    },
    group: {
      parameter: 'teamId', home: sitePath('workspace'),
      search: id => scoped(sitePath('search'), id),
      library: id => scoped(sitePath('knowledge'), id),
      async read(request, teamId) {
        const [teamResponse, booksResponse] = await Promise.all([
          fetchOperation(request, 'getTeam', { teamId }),
          fetchOperation(request, 'listDocuments', {}, new URLSearchParams({ teamId, limit: '8' })),
        ]);
        if (!teamResponse.ok || !booksResponse.ok) return;
        const team: TeamSummary = await teamResponse.json();
        const books: LibraryPage = await booksResponse.json();
        const items = await Promise.all(books.items.map(async book => {
          const response = book.effectiveVersionId && await fetchOperation(request, 'getDocumentVersion', {
            documentId: book.id, versionId: book.effectiveVersionId,
          });
          const edition: BookEdition | undefined = response && response.ok ? await response.json() : undefined;
          const type = book.type[0].toUpperCase() + book.type.slice(1);
          return { title: edition?.title ?? book.title, path: edition?.path ?? book.path, effectiveAt: edition?.effectiveAt ?? '',
            caption: edition ? `${type} · v${edition.number} in force` : `${type} · In force` };
        }));
        items.sort((left, right) => right.effectiveAt.localeCompare(left.effectiveAt));
        return { ...team, items };
      },
    },
    notices: {
      path: sitePath('notices'), preferences: `${sitePath('account')}#notice-preferences`, storageKey: 'teamseed.page',
      csrf: request => csrfForRequest(request) ?? '',
      async read(request, _account, cursor) {
        const query = new URLSearchParams({ limit: '15', ...(cursor ? { cursor } : {}) });
        const response = await fetchOperation(request, 'listNotices', {}, query);
        if (!response.ok) return;
        const page: CooperativeNoticePage = await response.json();
        const { account } = await workspaceEntry(request, new URL(request.url));
        return { nextCursor: page.nextCursor, items: page.items.map(item => {
          const date = new Date(item.createdAt);
          const timeLabel = item.agentDraft ? membershipDeadline(item.createdAt)
            : `${noticeDate.format(date)} · ${noticeClock.format(date).replace('AM', 'a.m.').replace('PM', 'p.m.')} ET`;
          return {
            id: item.id, path: item.path, title: item.title + (item.candidateNumber ? ` · Candidate v${item.candidateNumber}` : ''),
            createdAt: item.createdAt, readAt: item.readAt, topicLabel: noticeLabels[item.topic], timeLabel,
            action: expandPath(apiEndpoint('markNoticeRead'), { noticeId: item.id }), actionLabel: item.title,
            attribution: item.agentDraft && `Drafted by ${item.agentDraft.agentLabel ?? item.agentDraft.agentId} · Sponsored by ${item.agentDraft.sponsorId === account?.participantId ? 'you' : item.agentDraft.sponsorLabel ?? item.agentDraft.sponsorId}`,
          };
        }) };
      },
    },
  };
}
