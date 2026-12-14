import { integrationsPaused } from '../../runtime/src/restoration.ts';
import type { Context } from 'cordis';
import type { Pool } from 'pg';
import { firstMembershipPath } from '../../access/src/membership/founding-admission.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { latestMembershipOutcomes } from '../../access/src/membership/outcomes.ts';
import { accountMembershipParticipation } from '../../access/src/membership/participation.ts';
import { authorizedAffiliationActivity } from '../../access/src/membership/activity.ts';
import { identityOrganizationLabel, readAccount } from '../../access/src/identity-management.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { projectPendingNotices } from '../../runtime/src/work-events.ts';
import { listProposals, listSponsoredDrafts } from '../../governance/src/proposal-lists.ts';
import { ballotPriorities } from '../../governance/src/ballot-priorities.ts';
import { formerRepresentativeReceipts } from '../../governance/src/former-representative-receipts.ts';
import { agentDraftAttribution, type AgentDraftAttribution } from './agent-draft.ts';
import { getTeam, pageTeams } from './teams.ts';
import { searchWorkspace, type SearchQuery } from './search.ts';
import { getNoticePreferences, listNotices, markNoticeRead, saveNoticePreferences, unreadNoticeCount, type NoticePreferences } from './notices.ts';
import { changeBrandImage, readBrandImage } from './branding.ts';
import { getSignInSettings, saveSignInSettings } from './sign-in-settings.ts';
import type { BrandSlot } from '../../runtime/src/presentation.ts';
import { readOrganizationSettings, saveOrganizationSettings, type OrganizationSettingsInput } from './organization.ts';

type HomeTask = {
  kind: string;
  title: string;
  targetId: string;
  versionId: string;
  dueAt: string | null;
  path: string;
  candidateNumber?: number;
  agentDraft?: AgentDraftAttribution;
};

export async function workHome(pool: Pool, principal: Principal) {
  const canDraft = principal.capabilities.includes('knowledge:draft');
  const canReview = principal.capabilities.includes('proposals:review');
  const [snapshot, review, ballots, firstAdmissionPath] = await Promise.all([
    canDraft || canReview ? readBooks(pool, principal, new Date()) : undefined,
    canReview ? listProposals(pool, principal, { state: 'in_review', limit: 8 }) : undefined,
    ballotPriorities(pool, principal),
    firstMembershipPath(pool, principal, visualReferenceTime() ?? new Date()),
  ]);
  const drafts = Array.from(canDraft ? snapshot?.books.values() ?? [] : []).flatMap((book) => {
    const edition = snapshot?.history(book.id).find((version) => !version.effectiveAt && version.author_id === principal.id);
    return edition ? [{ book, edition }] : [];
  }).sort((left, right) => Date.parse(right.edition.created_at) - Date.parse(left.edition.created_at) || left.edition.id.localeCompare(right.edition.id));
  const draftTasks = drafts.slice(0, 20).map(({ book, edition }) => ({
    kind: 'draft', title: edition.content.title, targetId: book.id, versionId: edition.id, candidateNumber: edition.number, dueAt: null,
    path: sitePath('document-version', { documentId: book.id, versionId: edition.id }),
  }));
  const sponsored = snapshot && principal.capabilities.includes('proposals:draft') ? await listSponsoredDrafts(pool, principal, snapshot) : [];
  const reviewTasks = [...sponsored, ...(review?.items ?? [])].flatMap((proposal) => {
    const edition = snapshot?.exact(proposal.documentId, proposal.candidateVersionId);
    if (!edition) return [];
    const agentDraft = agentDraftAttribution(edition);
    return [{ kind: 'proposal_review', title: agentDraft ? edition.content.title : proposal.title, targetId: proposal.id,
      versionId: proposal.candidateVersionId, dueAt: null, path: proposal.reviewPath,
      candidateNumber: edition.number, ...(agentDraft && { agentDraft }) }];
  });
  const tasks: HomeTask[] = [...ballots, ...reviewTasks, ...draftTasks];
  return { tasks, resumePath: tasks[0]?.path ?? null, ...(firstAdmissionPath && { firstMembershipPath: firstAdmissionPath }) };
}

export async function workspaceSession(pool: Pool, principal: Principal) {
  return inTransaction(pool, async (transaction) => {
    await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const account = await readAccount(transaction, principal);
    const active = account.identities.find(({ id }) => id === principal.sessionIdentityId);
    const identities = await Promise.all(account.identities.map(async (identity) => {
      const organizationLabel = identity.provider === 'platfolio' ? await identityOrganizationLabel(transaction, principal, identity.id) : undefined;
      return { ...identity, ...(organizationLabel ? { organizationLabel } : {}) };
    }));
    const [{ membershipParticipation, membershipAffiliations: affiliations }, membershipOutcomeLinks, unreadNotices] = await Promise.all([
      accountMembershipParticipation(transaction, principal, account.memberships),
      latestMembershipOutcomes(transaction, principal),
      unreadNoticeCount(transaction, principal),
    ]);
    const endedHoldings = affiliations.filter(({ representationEndedAt }) => representationEndedAt).map(({ membershipId }) => membershipId);
    const [activity, receipts] = await Promise.all([
      authorizedAffiliationActivity(transaction, principal, endedHoldings),
      formerRepresentativeReceipts(transaction, principal, endedHoldings),
    ]);
    const membershipAffiliations = affiliations.map((affiliation) => {
      const platfolioActivity = activity.get(affiliation.membershipId);
      const priorVoteReceipt = receipts.get(affiliation.membershipId);
      return { ...affiliation, ...(platfolioActivity && { platfolioActivity }), ...(priorVoteReceipt && { priorVoteReceipt }) };
    });
    return { ...account, identities, ...(active && { sessionIdentityId: active.id }),
      membershipParticipation, membershipAffiliations, membershipOutcomeLinks, unreadNoticeCount: unreadNotices };
  });
}

export const workspacePlugin = {
  inject: ['teamseedOperations', 'teamseedPool', 'teamseedInstallation'],
  apply(ctx: Context, config: LocalConfig) {
    const pool = ctx.teamseedPool;
    function register(id: string, handle: (input: OperationInput, principal: Principal, key: string) => unknown) {
      ctx.effect(() => ctx.teamseedOperations.register(id, (input, principal) => {
        if (!principal) throw unavailableRecord();
        return handle(input, principal, String(input.header['Idempotency-Key'] ?? ''));
      }));
    }
    register('getSession', (_input, principal) => workspaceSession(pool, principal));
    ctx.effect(() => ctx.teamseedOperations.register('getPublicWorkspaceProfile', () => readPublicProfile(pool, config)));
    register('getOrganizationSettings', (_input, principal) => readOrganizationSettings(pool, config, principal));
    register('saveOrganizationSettings', ({ body }, principal, key) => saveOrganizationSettings(pool, config, principal, body as OrganizationSettingsInput, key));
    ctx.effect(() => ctx.teamseedOperations.register('getPublicBrandAsset',
      ({ path }) => readBrandImage(pool, path.asset as BrandSlot, String(path.digest))));
    register('saveOrganizationBrandAsset', ({ path, query, body }, principal, key) =>
      changeBrandImage(pool, config, principal, path.asset as BrandSlot, Number(query.expectedRevision), key, body as Buffer));
    register('removeOrganizationBrandAsset', ({ path, query }, principal, key) =>
      changeBrandImage(pool, config, principal, path.asset as BrandSlot, Number(query.expectedRevision), key));
    register('getSignInSettings', (_input, principal) => getSignInSettings(pool, principal));
    register('saveSignInSettings', ({ body }, principal, key) =>
      saveSignInSettings(pool, config, principal, body as Parameters<typeof saveSignInSettings>[3], key));
    register('getWorkHome', (_input, principal) => workHome(pool, principal));
    register('listTeams', ({ query }, principal) => pageTeams(pool, principal, query));
    register('getTeam', ({ path }, principal) => getTeam(principal, String(path.teamId)));
    register('search', ({ query }, principal) => searchWorkspace(pool, principal, query as SearchQuery));
    register('getNoticePreferences', (_input, principal) => getNoticePreferences(pool, principal));
    register('saveNoticePreferences', ({ body }, principal, key) => saveNoticePreferences(pool, principal, body as NoticePreferences, key));
    register('listNotices', ({ query }, principal) => listNotices(pool, principal, query));
    register('markNoticeRead', ({ path }, principal, key) => markNoticeRead(pool, principal, String(path.noticeId), key));
    const { workspaceId } = ctx.teamseedInstallation;
    if (process.env.TEAMSEED_NOTICE_DELIVERY !== '0') ctx.effect(() => pollTask(async () => { if (!await integrationsPaused(pool, workspaceId)) await projectPendingNotices(pool, workspaceId); },
      () => console.error('The local notice queue could not be read.')));
  },
};
