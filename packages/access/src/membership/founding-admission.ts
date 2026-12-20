import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import type { Executor } from './records.ts';

export async function isRecordedFounder(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal) {
  const { rowCount } = await db.query(`SELECT 1 FROM installation_founding f
    JOIN ${publishing.readProjection('linkedIdentity')} i ON i.id = f.founder_identity_id
    WHERE f.workspace_id = $1 AND f.state = 'completed' AND i.participant_id = $2`, [actor.workspaceId, actor.id]);
  return Boolean(rowCount);
}

export async function hasEffectiveMembership(db: Executor, workspace: string, at: Date, chamber?: string) {
  const { rowCount } = await db.query(`SELECT 1 FROM memberships WHERE workspace_id = $1
    AND effective_at <= $2 AND ($3::text IS NULL OR class = $3) LIMIT 1`, [workspace, at, chamber ?? null]);
  return Boolean(rowCount);
}

export async function isFoundingChamber(db: Executor, workspace: string, chamberId: string) {
  const { rowCount } = await db.query(`SELECT 1 FROM installation_founding f
    WHERE f.workspace_id = $1 AND f.state = 'completed'
    AND (EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(f.receipt #> '{recordedInputs,chambers}', '[]')) c
      WHERE c->>'chamberId' = $2)
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(f.receipt->'chamberAdmissions', '[]')) c
      WHERE c->>'chamberId' = $2))`, [workspace, chamberId]);
  return Boolean(rowCount);
}

export async function firstMembershipPath(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, at: Date) {
  if (actor.kind === 'human' && scopedCapability(actor, 'membership:admin', null)
      && await isRecordedFounder(publishing, db, actor) && !await hasEffectiveMembership(db, actor.workspaceId, at)) {
    return sitePath('admin-memberships');
  }
}
