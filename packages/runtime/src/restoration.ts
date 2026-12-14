import type { Pool } from 'pg';

export async function integrationsPaused(db: Pick<Pool, 'query'>, workspace?: string) {
  if (process.env.TEAMSEED_RESTORE_RESUME_INTEGRATIONS === '1') return false;
  const { rowCount } = await db.query(`SELECT 1 FROM knowledge_xml_restoration
    WHERE integration_delivery_paused AND ($1::text IS NULL OR workspace_id=$1)`, [workspace ?? null]);
  return Boolean(rowCount);
}
