import type { Context } from 'cordis';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';

export const bundledIdentityBrand = {
  inject: ['teamseedPool'],
  async apply(ctx: Context, config: LocalConfig) {
    const password = process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD;
    if (!password) return;
    const tokenUrl = new URL('/realms/master/protocol/openid-connect/token', config.identityOrigin);
    const realm = config.issuer.pathname.split('/').at(-1);
    const realmUrl = new URL(`/admin/realms/${encodeURIComponent(realm ?? '')}`, config.identityOrigin);
    let lastName: string | undefined;

    const sync = async () => {
      const { name } = await requireInstallationWorkspace(ctx.teamseedPool);
      if (name === lastName) return;
      const token = await fetch(tokenUrl, { method: 'POST', body: new URLSearchParams({
        grant_type: 'password', client_id: 'admin-cli', username: 'local-admin', password,
      }), signal: AbortSignal.timeout(5_000) });
      if (!token.ok) throw new Error('Bundled identity administration is unavailable.');
      const { access_token } = await token.json() as { access_token: string };
      const headers = { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' };
      const current = await fetch(realmUrl, { headers, signal: AbortSignal.timeout(5_000) });
      if (!current.ok) throw new Error('The bundled identity realm is unavailable.');
      if ((await current.json()).displayName !== name) {
        const updated = await fetch(realmUrl, { method: 'PUT', headers, body: JSON.stringify({ displayName: name }), signal: AbortSignal.timeout(5_000) });
        if (!updated.ok) throw new Error('The bundled identity realm name could not be updated.');
      }
      lastName = name;
    };

    await sync();
    ctx.effect(() => pollTask(sync, () => console.error('The bundled identity profile could not be synchronized.'), 2_000));
  },
};
