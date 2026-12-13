import type { Context } from 'cordis';
import { retainedGrantReviews } from '../../../governance/src/proposal-lists.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { OperationInput } from '../../../runtime/src/operations.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import { participantName } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { authorityDelegationOptions, createAuthorityGrant, listAuthorityGrants, listAuthorityParticipantOptions, revokeAuthorityGrant } from '../authority.ts';
import { changeIdentityConnection, listIdentityConnections, listIdentityConnectionOptions } from '../identity-connections.ts';
import { createAgentGrant, listAgentGrants, revokeAgentGrant } from '../agent-grants.ts';
import { acceptInvitation, createInvitation, getInvitation, listInvitationOrganizationOptions, listInvitations, retryInvitationAccountSetup, revokeInvitation } from './invitations.ts';
import { decideMembership, listMemberships } from './memberships.ts';
import { getMembershipReview } from './review.ts';
import { createRepresentation, listRepresentations, listRepresentativeOptions, revokeRepresentation } from './representations.ts';
import { getMembershipOutcome } from './outcomes.ts';
import { requestMembership } from './requests.ts';
import { createChamber, getManagedChamber, listInvitationChambers, listManagedChambers, updateChamber } from './chamber-registry.ts';
import { createMembershipOrganization, recordMembershipAdmissionEvidence } from './managed-admission.ts';
import { recordEligibility, saveAdmissionHolder } from './connected-admissions.ts';
import { listDirectAdmissionOptions, recordDirectMembershipAdmission } from './direct-admission.ts';
import { getMembershipSubject, listMembershipSubjects, type SubjectKey } from './subjects.ts';
import { recordOrganizationAffiliation } from './managed-affiliations.ts';

export const membershipPlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context, config: LocalConfig) {
    const pool = ctx.teamseedPool;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    function register(id: string, handle: (input: OperationInput, principal: Principal, now: Date, key: string) => unknown) {
      ctx.effect(() => ctx.teamseedOperations.register(id, (input, principal) => {
        if (!principal) throw unavailableRecord();
        return handle(input, principal, new Date(), String(input.header['Idempotency-Key'] ?? ''));
      }));
    }

    register('listManagedChambers', ({ query }, actor, now) => listManagedChambers(pool, actor, query, referenceTime(now), config.admissionConnections));
    register('createChamber', ({ body }, actor, now, key) => createChamber(pool, actor, body as Parameters<typeof createChamber>[2], key, referenceTime(now)));
    register('getManagedChamber', ({ path }, actor, now) => getManagedChamber(pool, actor, String(path.chamberId), referenceTime(now), config.admissionConnections));
    register('updateChamber', ({ path, body }, actor, now, key) =>
      updateChamber(pool, actor, String(path.chamberId), body as Parameters<typeof updateChamber>[3], key, referenceTime(now), config.admissionConnections));
    register('saveChamberAdmissionHolder', ({ path, body }, actor, _now, key) =>
      saveAdmissionHolder(pool, actor, String(path.chamberId), String(path.externalHolderId),
        body as Parameters<typeof saveAdmissionHolder>[4], key, config.admissionConnections));
    ctx.effect(() => ctx.teamseedOperations.register('recordChamberEligibility', ({ path, body, header }, actor, channel) => {
      if (!actor) throw unavailableRecord();
      return recordEligibility(pool, actor, String(path.chamberId), body as Parameters<typeof recordEligibility>[3],
        channel, String(header['Idempotency-Key']), config.admissionConnections);
    }));
    register('listInvitationChambers', ({ query }, actor) => listInvitationChambers(pool, actor, query));
    register('listInvitations', ({ query }, actor, now) => listInvitations(pool, actor, query, referenceTime(now), false));
    register('getInvitation', ({ path }, actor, now) => getInvitation(pool, actor, String(path.invitationId), referenceTime(now)));
    register('acceptInvitation', ({ path, body }, actor, now, key) =>
      acceptInvitation(pool, actor, String(path.invitationId), body as Parameters<typeof acceptInvitation>[3], key, referenceTime(now)));
    register('getMembershipOutcome', ({ path }, actor) => getMembershipOutcome(pool, actor, String(path.membershipId), String(path.outcomeId)));
    register('requestMembership', ({ body }, actor, now, key) => requestMembership(pool, actor, body as Parameters<typeof requestMembership>[2], key, now));
    register('listManagedInvitations', ({ query }, actor, now) => listInvitations(pool, actor, query, referenceTime(now), true));
    register('listInvitationOrganizationOptions', ({ query }, actor, now) => listInvitationOrganizationOptions(pool, actor, query, referenceTime(now)));
    register('createInvitation', ({ body }, actor, now, key) => createInvitation(pool, actor, body as Parameters<typeof createInvitation>[2], key, referenceTime(now)));
    register('revokeInvitation', ({ path, body }, actor, now, key) => revokeInvitation(pool, actor, String(path.invitationId), body as Parameters<typeof revokeInvitation>[3], key, referenceTime(now)));
    register('retryInvitationAccountSetup', ({ path, body }, actor, now, key) =>
      retryInvitationAccountSetup(pool, actor, String(path.invitationId), body as Parameters<typeof retryInvitationAccountSetup>[3], key, referenceTime(now)));
    register('listMembershipSubjects', ({ query }, actor, now) => listMembershipSubjects(pool, actor, query, referenceTime(now)));
    register('getMembershipSubject', ({ path }, actor, now) => getMembershipSubject(pool, actor, path as SubjectKey, referenceTime(now)));
    register('listDirectAdmissionOptions', ({ path }, actor, now) =>
      listDirectAdmissionOptions(pool, actor, path as SubjectKey, referenceTime(now), config.admissionConnections));
    register('recordDirectMembershipAdmission', ({ body }, actor, _now, key) =>
      recordDirectMembershipAdmission(pool, actor, body as Parameters<typeof recordDirectMembershipAdmission>[2], key,
        config.admissionConnections, visualReferenceTime()));
    register('listMemberships', ({ query }, actor) => listMemberships(pool, actor, query));
    register('createMembershipOrganization', ({ body }, actor, _now, key) =>
      createMembershipOrganization(pool, actor, body as Parameters<typeof createMembershipOrganization>[2], key));
    register('recordOrganizationAffiliation', ({ path, body }, actor, now, key) => recordOrganizationAffiliation(pool, actor,
      String(path.organizationId), body as Parameters<typeof recordOrganizationAffiliation>[3], key, referenceTime(now)));
    register('recordMembershipAdmissionEvidence', ({ path, body }, actor, now, key) => recordMembershipAdmissionEvidence(pool, actor,
      String(path.membershipId), body as Parameters<typeof recordMembershipAdmissionEvidence>[3], key, referenceTime(now)));
    register('getMembership', ({ path }, actor, now) => getMembershipReview(pool, actor, String(path.membershipId), referenceTime(now)));
    register('decideMembership', ({ path, body }, actor, _now, key) => decideMembership(pool, actor, String(path.membershipId), body as Parameters<typeof decideMembership>[3], key, visualReferenceTime()));
    register('listRepresentativeOptions', ({ query, path }, actor) => listRepresentativeOptions(pool, actor, String(path.membershipId), query));
    register('listRepresentations', ({ query }, actor) => listRepresentations(pool, actor, query));
    register('createRepresentation', ({ body }, actor, _now, key) => createRepresentation(pool, actor, body as Parameters<typeof createRepresentation>[2], key));
    register('revokeRepresentation', ({ path, body }, actor, _now, key) => revokeRepresentation(pool, actor, String(path.representationId), body as Parameters<typeof revokeRepresentation>[3], key));
    register('listAuthorityParticipantOptions', ({ query }, actor) => listAuthorityParticipantOptions(pool, actor,
      query as Parameters<typeof listAuthorityParticipantOptions>[2]));
    register('listAuthorityGrants', ({ query }, actor) => listAuthorityGrants(pool, actor, query));
    register('getAuthorityDelegationOptions', ({ query }, actor) => authorityDelegationOptions(actor, query.teamId as string | undefined ?? null));
    register('createAuthorityGrant', ({ body }, actor, _now, key) => createAuthorityGrant(pool, actor, body as Parameters<typeof createAuthorityGrant>[2], key));
    register('revokeAuthorityGrant', ({ path, body }, actor, _now, key) => revokeAuthorityGrant(pool, actor, String(path.grantId), body as Parameters<typeof revokeAuthorityGrant>[3], key));
    register('listIdentityConnections', ({ query }, actor) => listIdentityConnections(pool, actor, query));
    register('listIdentityConnectionOptions', ({ path }, actor) => listIdentityConnectionOptions(pool, actor, String(path.connectionId), config));
    const identityChanges = ['saveIdentityConnection', 'verifyIdentityConnection', 'disableIdentityConnection'] as const;
    for (const operation of identityChanges) register(operation, ({ path, body }, actor, _now, key) =>
      changeIdentityConnection(pool, actor, String(path.connectionId), { operation, settings: body } as Parameters<typeof changeIdentityConnection>[3], key, config));
    register('listAgentGrants', async ({ query }, actor, now) => {
      const at = referenceTime(now);
      const page = await listAgentGrants(pool, actor, query, at);
      const links = await retainedGrantReviews(pool, actor, page.items.filter(({ revokedAt }) => revokedAt).map(({ id }) => id), at);
      return { ...page, items: page.items.map((grant) => {
        const sponsorLabel = participantName(grant.sponsorId);
        const retainedProposalReviews = links.get(grant.id);
        return { ...grant, ...(sponsorLabel ? { sponsorLabel } : {}), ...(retainedProposalReviews ? { retainedProposalReviews } : {}) };
      }) };
    });
    register('createAgentGrant', ({ body }, actor, now, key) =>
      createAgentGrant(pool, actor, body as Parameters<typeof createAgentGrant>[2], key, referenceTime(now)));
    register('revokeAgentGrant', ({ path, body }, actor, now, key) =>
      revokeAgentGrant(pool, actor, String(path.grantId), body as Parameters<typeof revokeAgentGrant>[3], key, referenceTime(now)));
  },
};
