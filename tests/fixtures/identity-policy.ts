import { readFileSync } from 'node:fs';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { readLocalConfig } from '../../packages/runtime/src/local-config.ts';
import { participantName } from '../../packages/access/src/local-accounts.ts';
import { accountMemberships } from '../../packages/access/src/membership/memberships.ts';
import type { ParticipantSource, Principal } from '../../packages/access/src/principal.ts';

type Account = { username: string; email: string; displayName: string; provider: string; chamber: string;
  capabilities: string[]; teamIds: string[]; requireHolding?: boolean };

export default definePlugin({
  provides: ['cooperativeParticipantSource'],
  inject: ['publishingDatabase', 'teamseedInstallation'],
  prepareRequires: ['publishingDataAccess'],
  async prepare(db, ctx) {
    if (process.env.TEAMSEED_PREPARED_SANDBOX !== '1' || readLocalConfig().hosted) return;
    const workspace = await ctx.publishingDataAccess.workspaces.installedWorkspace(db);
    if (!workspace) throw new Error('Install the workspace before preparing the Riverbend fixture.');
    await db.query("UPDATE installation_founding SET state = 'legacy' WHERE workspace_id = $1 AND state = 'unclaimed'", [workspace.id]);
  },
  apply(ctx) {
    if (readLocalConfig().hosted) throw new Error('The acceptance identity source requires a local origin.');
    const path = process.env.TEAMSEED_DEMO_ACCOUNTS_FILE;
    const { workspaceId } = ctx.teamseedInstallation;
    const workspace = workspaceId === process.env.TEAMSEED_DEMO_WORKSPACE_ID ? workspaceId : undefined;
    const accounts: Record<string, Account> = path ? JSON.parse(readFileSync(path, 'utf8')) : {};
    const namesFile = process.env.TEAMSEED_SANDBOX_PROFILE_NAMES;
    function human(id: string, scope: string): Principal | undefined {
      const account = scope === workspace && Object.hasOwn(accounts, id) ? accounts[id] : undefined;
      if (!account) return;
      const names = namesFile ? JSON.parse(readFileSync(namesFile, 'utf8')) : {};
      const assigned: unknown = names[account.username]?.teamIds;
      const teamIds = Array.isArray(assigned) ? account.teamIds.filter(team => assigned.includes(team)) : account.teamIds;
      return { id, kind: 'human', workspaceId: scope, teamIds, capabilities: [...account.capabilities], provisionedEmail: account.email };
    }
    const byAddress = (provider: string, email: unknown) => Object.values(accounts)
      .find(account => account.provider === provider && account.email === email);
    const policy: ParticipantSource = {
      directory: scope => new Map(scope === workspace
        ? Object.entries(accounts).map(([id, account]) => [id, participantName(id) ?? account.displayName]) : []),
      async participant(id, scope) {
        const principal = human(id, scope);
        if (!principal) return;
        if (!accounts[id].requireHolding) return { actor: principal };
        const memberships = await accountMemberships(ctx.publishingDatabase, principal);
        if (memberships.some(row => row.class === accounts[id].chamber && row.state === 'active')) return { actor: principal };
        const former = memberships.some(row => row.class === accounts[id].chamber && row.effectiveAt);
        return { actor: { ...principal, capabilities: ['account:read', 'account:write', ...(former ? ['ballots:cast'] : [])] }, applyGrants: false };
      },
      async automation(token, gateway, scope) {
        if (token.client !== `teamseed-sandbox-${gateway}`) return;
        const actor = human('employee-author', scope);
        if (!actor) return;
        return { ...actor, capabilities: actor.capabilities.filter(value => !value.startsWith('proposals:') && !value.startsWith('arguments:')),
          kind: 'agent', id: 'sandbox-drafter', legacyAuthorId: token.subject };
      },
      link: (provider, claims, scope) => scope === workspace ? byAddress(provider, claims.email)?.username : undefined,
      mayLink(provider, claims, participant) {
        const existing = byAddress(provider, claims.email);
        return !existing || existing.username === participant;
      },
    };
    ctx.provide('cooperativeParticipantSource', policy);
  },
});
