import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { localAccounts } from '../local-accounts.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import { namedChoice, namedChoices, type ChoiceQuery } from '../named-choices.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { pendingInvestor } from './memberships.ts';
import { pendingManagedHolding } from './managed-holdings.ts';
import { recordManagedAffiliation } from './managed-affiliations.ts';
import { verifiedInvitationAddress } from './invited-identity.ts';
import { lockChamberRegistry, registeredChamber, type AdmissionMode } from './chamber-registry.ts';
import { checkRevision, conflict, invalid, lockHolder, membershipPage, namedOrganization, type ChamberClass, type Executor,
  type PageInput, type Revision } from './records.ts';

type InvitationState = 'pending' | 'accepted' | 'expired' | 'revoked';
type AccountSetup = 'existing_account' | 'pending' | 'sent' | 'needs_review';
type InvitationRow = {
  id: string; email: string; class: ChamberClass; organization_id: string | null; organization_name: string | null;
  state: InvitationState; restore_detached: boolean; revision: number; expires_at: Date; recipient_display_name: string | null;
  chamber_name: string | null; admission_mode: AdmissionMode | null; account_setup: AccountSetup | null;
  affiliation_evidence: string | null; issued_by: string;
};

const joined = `SELECT i.*, o.name AS organization_name, COALESCE(h.admission_mode, c.admission_mode) AS admission_mode
  FROM membership_invitations i JOIN workspace_chambers c USING (workspace_id, class)
  LEFT JOIN membership_organizations o ON o.id = i.organization_id
  LEFT JOIN memberships h ON h.id = i.accepted_membership_id`;

const stateAt = (row: InvitationRow, now: Date) => row.state === 'pending' && (row.expires_at <= now || row.restore_detached) ? 'expired' : row.state;
function projectInvitation(row: InvitationRow, now: Date, managed = false) {
  return { id: row.id, class: row.class, organizationName: row.organization_name, state: stateAt(row, now),
    expiresAt: row.expires_at.toISOString(), revision: row.revision, path: sitePath('invitation', { invitationId: row.id }),
    ...(row.chamber_name && { chamberName: row.chamber_name }),
    ...(row.account_setup && row.admission_mode && { admissionMode: row.admission_mode }),
    ...(managed && row.account_setup && { accountSetup: row.account_setup }),
    ...(managed && row.recipient_display_name && { recipientDisplayName: row.recipient_display_name }) };
}

async function addresses(publishing: Pick<PublishingDataAccess, 'identities'>, db: Executor, actor: Principal) {
  const local = Object.hasOwn(localAccounts, actor.id) ? localAccounts[actor.id].email.toLowerCase() : null;
  const verified = await verifiedInvitationAddress(publishing.identities, db, actor);
  return { legacy: local, current: verified ?? null, identity: actor.sessionIdentityId ?? null };
}

const recipientMatches = (publishing: Pick<PublishingDataAccess, 'readProjection'>, offset: number) =>
  `((i.account_setup IS NULL AND i.email = $${offset}) OR (i.account_setup IS NOT NULL AND i.email = $${offset + 1}
    AND (i.enrollment_subject IS NULL OR i.enrollment_subject = (SELECT subject FROM ${publishing.readProjection('linkedIdentity')} AS identity WHERE id = $${offset + 2}))))`;

async function invitationById(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, workspace: string, id: string, recipient?: Awaited<ReturnType<typeof addresses>>, forUpdate = false) {
  const { rows: [row] } = await db.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.id = $2
    ${recipient ? 'AND ' + recipientMatches(publishing, 3) : ''} ${forUpdate ? 'FOR UPDATE OF i' : ''}`,
  [workspace, id, ...(recipient ? [recipient.legacy, recipient.current, recipient.identity] : [])]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function getInvitation(publishing: Pick<PublishingDataAccess, 'identities' | 'readProjection'>, db: Executor, actor: Principal, id: string, now: Date) {
  return projectInvitation(await invitationById(publishing, db, actor.workspaceId, id, await addresses(publishing, db, actor)), now);
}

export async function listInvitations(publishing: Pick<PublishingDataAccess, 'identities' | 'readProjection'>, db: Executor, actor: Principal, input: PageInput & { state?: InvitationState }, now: Date, managed: boolean) {
  const recipient = managed ? undefined : await addresses(publishing, db, actor);
  return membershipPage(db, actor, input, [managed ? 'managed-invitations' : 'received-invitations', input.state ?? null], async (after, limit) => {
    const { rows } = await db.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.id COLLATE "C" > $2
      AND ($3::text IS NULL OR (CASE WHEN i.state = 'pending' AND (i.expires_at <= $4 OR i.restore_detached) THEN 'expired' ELSE i.state END) = $3)
      ${recipient ? 'AND ' + recipientMatches(publishing, 6) : ''}
      ORDER BY i.id COLLATE "C" LIMIT $5`, [actor.workspaceId, after, input.state ?? null, now, limit,
      ...(recipient ? [recipient.legacy, recipient.current, recipient.identity] : [])]);
    return rows.map((row) => projectInvitation(row, now, managed));
  });
}

async function invitationOrganizations(db: Executor, actor: Principal, at: Date, organizationId?: string, managed = false) {
  const { rows } = await db.query<{ id: string; name: string }>(`
    SELECT o.id, o.name FROM membership_organizations o
    WHERE o.workspace_id = $1 AND ($2::text IS NULL OR o.id = $2)
      AND ($4 OR EXISTS (SELECT 1 FROM verified_organization_roles proof WHERE proof.organization_id = o.id
        AND proof.verified_source IS NOT NULL AND proof.verified_at <= $3 AND proof.revoked_at IS NULL))`,
  [actor.workspaceId, organizationId ?? null, at, managed]);
  return rows;
}

export async function listInvitationOrganizationOptions(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, actor: Principal, input: ChoiceQuery & { organizationId?: string; class?: ChamberClass }, at: Date) {
  const chamber = input.class ? await registeredChamber(db, actor.workspaceId, input.class) : undefined;
  if (input.class && (!chamber?.admission_mode || !scopedCapability(actor, 'membership:admin', null))) throw unavailableRecord();
  return namedChoices(publishing.workspaces, db, actor, input, ['invitation-organizations', input.class ?? null], input.organizationId, async () =>
    (await invitationOrganizations(db, actor, at, input.organizationId, chamber?.source === 'teamseed_invitation'))
      .map(organization => namedChoice(organization.id, organization.name, organization)), { emptyExact: true });
}

type InvitationInput = { class: ChamberClass; organizationId?: string; email: string; recipientDisplayName?: string; affiliationEvidence?: string };

export async function createInvitation(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, input: InvitationInput, key: string, now: Date) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Issuing an invitation requires workspace-wide membership authority.');
  }
  const email = input.email.trim().toLowerCase();
  const organization = input.organizationId ?? null;
  const recipientDisplayName = input.recipientDisplayName?.trim() || null;
  const affiliationEvidence = input.affiliationEvidence?.trim() || null;
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createInvitation', targetId: organization ?? actor.workspaceId,
    idempotencyKey: key, normalizedInput: { class: input.class, email, organization, ...(recipientDisplayName && { recipientDisplayName }),
      ...(affiliationEvidence && { affiliationEvidence }) },
  }, {
    async authorize(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      if (organization) await namedOrganization(transaction, actor.workspaceId, organization);
    },
    async execute(transaction) {
      const chamber = await registeredChamber(transaction, actor.workspaceId, input.class);
      if (!chamber?.admission_mode) throw new OperationProblem(403, 'not_authorized', 'This chamber uses its designated membership source.');
      const managed = chamber.source === 'teamseed_invitation';
      const scope = [actor.workspaceId, email, organization, input.class];
      await lockHolder(transaction, ...scope);
      if (organization && !(await invitationOrganizations(transaction, actor, now, organization, managed)).length) throw unavailableRecord();
      const { rows: proofs } = managed ? await transaction.query<{ subject: string; affiliated: boolean }>(`
        SELECT identity.subject, EXISTS (SELECT 1 FROM managed_organization_affiliations affiliation
          WHERE affiliation.organization_id = $3 AND affiliation.participant_id = identity.participant_id
            AND affiliation.verified_at <= $4 AND affiliation.revoked_at IS NULL) AS affiliated
        FROM ${publishing.readProjection('verifiedIdentityAddress')} address JOIN ${publishing.readProjection('linkedIdentity')} identity ON identity.id = address.identity_id
        WHERE address.workspace_id = $1 AND address.email = $2 AND identity.revoked_at IS NULL AND NOT identity.restore_detached LIMIT 2`, [actor.workspaceId, email, organization, now])
        : { rows: [] };
      if (proofs.length > 1) throw conflict('The intended verified account could not be uniquely identified.');
      const [proof] = proofs;
      if (managed && organization && !affiliationEvidence && !proof?.affiliated) throw invalid('Enter the checked organization affiliation reference.');
      await transaction.query(`UPDATE membership_invitations SET state = 'expired', revision = revision + 1
        WHERE workspace_id = $1 AND email = $2 AND organization_id IS NOT DISTINCT FROM $3 AND class = $4 AND state = 'pending' AND NOT restore_detached AND expires_at <= $5`, [...scope, now]);
      const { rows: [existing] } = await transaction.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.email = $2
        AND i.organization_id IS NOT DISTINCT FROM $3 AND i.class = $4 AND i.state = 'pending' AND NOT i.restore_detached`, scope);
      if (existing) return projectInvitation(existing, now, true);
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const accountSetup: AccountSetup | null = managed ? proof ? 'existing_account' : 'pending' : null;
      const id = `inv_${randomUUID()}`;
      await transaction.query(`INSERT INTO membership_invitations
        (id, workspace_id, email, class, organization_id, issued_by, expires_at, state, recipient_display_name,
          chamber_name, affiliation_evidence, account_setup, enrollment_subject)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'pending',$8,$9,$10,$11,$12)`,
      [id, actor.workspaceId, email, input.class, organization, actor.id, expires, recipientDisplayName, chamber.name, affiliationEvidence, accountSetup, proof?.subject ?? null]);
      if (accountSetup === 'pending') await transaction.query("INSERT INTO invitation_account_deliveries VALUES ($1,1,'queued',clock_timestamp())", [id]);
      return projectInvitation(await invitationById(publishing, transaction, actor.workspaceId, id), now, true);
    },
  });
}

export async function acceptInvitation(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'identities'>, pool: Pool, actor: Principal, id: string, input: Revision, key: string, now: Date) {
  const recipient = await addresses(publishing, pool, actor);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'acceptInvitation', targetId: id, idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      await invitationById(publishing, transaction, actor.workspaceId, id, recipient, true);
    },
    async execute(transaction) {
      const row = await invitationById(publishing, transaction, actor.workspaceId, id, recipient, true);
      checkRevision(row.revision, input.expectedRevision);
      if (stateAt(row, now) !== 'pending') throw conflict('This invitation is no longer available. Contact the inviter for a new link.');
      const chamber = await registeredChamber(transaction, actor.workspaceId, row.class);
      if (!chamber?.admission_mode) throw unavailableRecord();
      const managed = chamber.source === 'teamseed_invitation';
      if (row.organization_id) {
        if (managed && row.affiliation_evidence) await recordManagedAffiliation(transaction, row.organization_id, actor.id, row.affiliation_evidence, row.issued_by, now);
        const { rowCount } = await transaction.query(`SELECT 1 FROM organization_affiliation_evidence WHERE organization_id = $1
          AND participant_id = $2 AND revoked_at IS NULL AND (CASE WHEN $3 THEN verified_source = 'teamseed_invitation'
            ELSE verified_source IS DISTINCT FROM 'teamseed_invitation' AND evidence_ref <> 'managed-affiliation-key' END)`,
        [row.organization_id, actor.id, managed]);
        if (!rowCount) throw conflict('Verify your organization role before accepting this invitation.');
      }
      const member = managed ? await pendingManagedHolding(transaction, { workspaceId: actor.workspaceId, class: row.class, participantId: actor.id,
        organizationId: row.organization_id, name: chamber.name, admissionMode: chamber.admission_mode,
        admissionBylaw: chamber.admission?.state === 'human_review' ? chamber.admission.bylaw : undefined, at: now })
        : await pendingInvestor(transaction, actor.workspaceId, actor.id, row.organization_id);
      await transaction.query(`UPDATE membership_invitations SET state = 'accepted', revision = revision + 1, accepted_membership_id = $2 WHERE id = $1`, [id, member.id]);
      return member;
    },
  });
}

export async function revokeInvitation(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, id: string, input: Revision, key: string, now: Date) {
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeInvitation', targetId: id, idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      await invitationById(publishing, transaction, actor.workspaceId, id, undefined, true);
    },
    async execute(transaction) {
      const row = await invitationById(publishing, transaction, actor.workspaceId, id, undefined, true);
      checkRevision(row.revision, input.expectedRevision);
      if (stateAt(row, now) !== 'pending') throw conflict('Only a pending invitation can be revoked.');
      await transaction.query(`UPDATE membership_invitations SET state = 'revoked', revision = revision + 1 WHERE id = $1`, [id]);
      return projectInvitation({ ...row, state: 'revoked', revision: row.revision + 1 }, now, true);
    },
  });
}

export function retryInvitationAccountSetup(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, id: string, input: Revision, key: string, now: Date) {
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'retryInvitationAccountSetup', targetId: id, idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) {
      if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) throw unavailableRecord();
      await lockChamberRegistry(transaction, actor.workspaceId);
      await invitationById(publishing, transaction, actor.workspaceId, id, undefined, true);
    },
    async execute(transaction) {
      const row = await invitationById(publishing, transaction, actor.workspaceId, id, undefined, true);
      checkRevision(row.revision, input.expectedRevision);
      if (stateAt(row, now) !== 'pending' || row.account_setup !== 'needs_review') throw conflict('This invitation does not need account setup review.');
      await transaction.query("UPDATE invitation_account_deliveries SET status = 'queued', revision = revision + 1, updated_at = clock_timestamp() WHERE invitation_id = $1", [id]);
      await transaction.query("UPDATE membership_invitations SET account_setup = 'pending', revision = revision + 1 WHERE id = $1", [id]);
      return projectInvitation({ ...row, account_setup: 'pending', revision: row.revision + 1 }, now, true);
    },
  });
}
