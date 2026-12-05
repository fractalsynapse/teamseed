import type { Pool } from 'pg';

export async function designatedPolicyId(db: Pick<Pool, 'query'>, workspaceId: string) {
  const { rows: [policy] } = await db.query<{ document_id: string }>(
    'SELECT document_id FROM cooperative_voting_policies WHERE workspace_id = $1', [workspaceId]);
  return policy?.document_id;
}
