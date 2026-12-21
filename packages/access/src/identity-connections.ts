import { workspaceBrokerAvailable } from '@fractalsynapse/treeseed/identity/sign-in-presentation';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { Executor } from './membership/records.ts';

export async function brokerAvailable(publishing: Pick<PublishingDataAccess, 'workspaces' | 'identityConnections'>,
  db: Executor, config: LocalConfig, provider: string) {
  return workspaceBrokerAvailable(publishing, db, config.brokers, provider);
}
