import { matchesBroker } from '@fractalsynapse/treeseed/identity/connections';
import type { Pool } from 'pg';
import type { LocalConfig } from './local-config.ts';

import { orderSignInChoices, readSignInSettings, type SignInChoice } from '@fractalsynapse/treeseed/identity/sign-in-presentation';
export { readSignInSettings, type SignInChoice, type SignInSettings } from '@fractalsynapse/treeseed/identity/sign-in-presentation';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
export { brandSlots, type BrandSlot } from '@fractalsynapse/treeseed/workspace/branding';
import type { BrandSlot } from '@fractalsynapse/treeseed/workspace/branding';
type Branding = Partial<Record<`${BrandSlot}Path`, string>>;
export type PublicPresentation = {
  branding?: Branding;
  websiteLinks?: Record<string, string>;
  signInHeading?: string;
  signInOptions?: SignInChoice[];
};

export function brandAssetPath(asset: BrandSlot, digest: string) {
  return `/api/v1/public/workspace/brand/${asset}/${digest}`;
}

export async function readPresentation(publishing: Pick<PublishingDataAccess, 'workspaces' | 'identityConnections'>, db: Pick<Pool, 'query'>, workspaceId: string, config: LocalConfig): Promise<PublicPresentation> {
  const [assets, settings, connections] = await Promise.all([
    publishing.workspaces.brandAssets.list(db, workspaceId, brandAssetPath),
    readSignInSettings(db, workspaceId),
    publishing.identityConnections.enabled(db, workspaceId),
  ]);
  const defaults = new Map<string, SignInChoice>([['teamseed', { provider: 'teamseed', label: 'Use your cooperative account' }]]);
  for (const row of connections) {
    const registered = config.brokers[row.provider];
    if (registered && row.state === 'verified' && matchesBroker(registered, row)) {
      defaults.set(row.provider, { provider: row.provider, label: `Continue with ${registered.label}` });
    }
  }
  return {
    ...(Object.keys(assets).length ? { branding: assets } : {}),
    ...(settings.heading ? { signInHeading: settings.heading } : {}),
    signInOptions: orderSignInChoices(settings.choices, [...defaults.values()], 'teamseed'),
  };
}
