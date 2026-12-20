import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';

export async function integrationsPaused(publishing: Pick<PublishingDataAccess, 'xmlRestorations'>, db: Pick<Pool, 'query'>, workspace?: string) {
  if (process.env.TEAMSEED_RESTORE_RESUME_INTEGRATIONS === '1') return false;
  return publishing.xmlRestorations.paused(db, workspace);
}
