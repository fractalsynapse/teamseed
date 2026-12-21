import { readWorkspacePresentation, type WorkspacePresentation } from '@fractalsynapse/treeseed/workspace/presentation';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import type { LocalConfig } from './local-config.ts';

export { readSignInSettings, type SignInChoice, type SignInSettings } from '@fractalsynapse/treeseed/identity/sign-in-presentation';
export { brandSlots, type BrandSlot } from '@fractalsynapse/treeseed/workspace/branding';
export type PublicPresentation = Partial<WorkspacePresentation>;

export function readPresentation(data: Pick<PublishingDataAccess, 'workspaces' | 'identityConnections'>,
  db: Pick<Pool, 'query'>, workspace: string, config: LocalConfig,
) {
  return readWorkspacePresentation(data, db, workspace, {
    brandPath: (asset, digest) => `/api/v1/public/workspace/brand/${asset}/${digest}`,
    primary: { provider: 'teamseed', label: 'Use your cooperative account' },
    brokers: config.brokers,
  });
}
