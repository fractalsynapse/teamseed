import type { Pool } from 'pg';
import type { LocalConfig } from './local-config.ts';

export type SignInChoice = { provider: string; label: string; helpText?: string };
export type SignInSettings = { heading?: string; choices: SignInChoice[]; revision: number };
export const brandSlots = ['logo', 'wordmark', 'favicon'] as const;
export type BrandSlot = typeof brandSlots[number];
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

export async function readSignInSettings(db: Pick<Pool, 'query'>, workspaceId: string): Promise<SignInSettings> {
  const { rows: [saved] } = await db.query<{ heading: string | null; choices: SignInChoice[]; revision: number }>(
    'SELECT heading, choices, revision FROM organization_sign_in WHERE workspace_id = $1', [workspaceId]);
  return saved ? { choices: saved.choices, revision: saved.revision, ...(saved.heading ? { heading: saved.heading } : {}) }
    : { choices: [], revision: 1 };
}

export async function readPresentation(db: Pick<Pool, 'query'>, workspaceId: string, config: LocalConfig): Promise<PublicPresentation> {
  const [assets, settings, connections] = await Promise.all([
    db.query<{ asset: BrandSlot; digest: string }>('SELECT asset, digest FROM organization_brand_assets WHERE workspace_id = $1 AND digest IS NOT NULL', [workspaceId]),
    readSignInSettings(db, workspaceId),
    db.query<{ provider: string; issuer: string; client_id: string; credential_ref: string; state: string }>(
      'SELECT provider, issuer, client_id, credential_ref, state FROM identity_connections WHERE workspace_id = $1 AND enabled', [workspaceId]),
  ]);
  const defaults = new Map<string, SignInChoice>([['teamseed', { provider: 'teamseed', label: 'Use your cooperative account' }]]);
  for (const row of connections.rows) {
    const registered = config.brokers[row.provider];
    if (registered && row.state === 'verified' && row.issuer === registered.issuer &&
        row.client_id === registered.clientId && row.credential_ref === registered.credentialRef) {
      defaults.set(row.provider, { provider: row.provider, label: `Continue with ${registered.label}` });
    }
  }
  const configured = settings.choices.filter(({ provider }) => defaults.has(provider));
  for (const { provider } of configured) defaults.delete(provider);
  const branding = Object.fromEntries(assets.rows.map(({ asset, digest }) => [`${asset}Path`, brandAssetPath(asset, digest)]));
  return {
    ...(assets.rowCount ? { branding } : {}),
    ...(settings.heading ? { signInHeading: settings.heading } : {}),
    signInOptions: [...configured, ...[...defaults.values()].sort((a, b) => a.provider === 'teamseed' ? -1
      : b.provider === 'teamseed' ? 1 : a.provider.localeCompare(b.provider))],
  };
}
