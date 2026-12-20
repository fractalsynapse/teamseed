import { matchesBroker } from '@fractalsynapse/treeseed/identity/connections';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { Executor } from './membership/records.ts';

export async function brokerAvailable(publishing: Pick<PublishingDataAccess, 'workspaces' | 'identityConnections'>,
  db: Executor, config: LocalConfig, provider: string) {
  if (!Object.hasOwn(config.brokers, provider)) return false;
  const workspace = await publishing.workspaces.installedWorkspace(db);
  const row = workspace && await publishing.identityConnections.provider(db, workspace.id, provider);
  return Boolean(row?.enabled && row.state === 'verified' && matchesBroker(config.brokers[provider], row));
}
