import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Context } from 'cordis';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import { bundledKeycloakAdmin } from './bundled-keycloak-admin.ts';

export const bundledIdentityBrand = {
  async apply(ctx: Context, config: LocalConfig) {
    const admin = bundledKeycloakAdmin(config);
    if (!admin) return;
    let lastName: string | undefined;

    const sync = async () => {
      const { name } = await requireInstallationWorkspace(ctx.publishingDataAccess, ctx.teamseedPool);
      if (name === lastName) return;
      const realm = await admin();
      const current = await realm();
      if (!current.ok) throw new Error('The bundled identity realm is unavailable.');
      const settings = await current.json() as { displayName?: string; editUsernameAllowed?: boolean };
      if (settings.displayName !== name || !settings.editUsernameAllowed) {
        const updated = await realm('', { method: 'PUT', body: { displayName: name, editUsernameAllowed: true } });
        if (!updated.ok) throw new Error('The bundled identity realm settings could not be updated.');
      }
      lastName = name;
    };

    await sync();
    ctx.effect(() => pollTask(sync, () => console.error('The bundled identity profile could not be synchronized.'), 2_000));
  },
};

export default definePlugin({
  inject: ['teamseedConfig','teamseedPool','publishingDataAccess'],
  apply(ctx) {
    return bundledIdentityBrand.apply(ctx, ctx.teamseedConfig);
  },
});
