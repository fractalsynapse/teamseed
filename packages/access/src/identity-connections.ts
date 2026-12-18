import { identityConnections, matchesBroker, projectIdentityConnection as project } from '@fractalsynapse/treeseed/identity/connections';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { Principal } from './principal.ts';
import { checkRevision, conflict, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision, type Revision } from './membership/records.ts';

export async function provisionIdentityConnections(db: Executor, config: LocalConfig, workspaceId: string) {
  return identityConnections.provision(db, workspaceId, config.brokers);
}

async function connectionById(db: Executor, workspace: string, id: string, lock = false) {
  const row = await identityConnections.read(db, workspace, id, lock);
  if (!row) throw unavailableRecord();
  return row;
}

export async function brokerAvailable(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, config: LocalConfig, provider: string) {
  if (!Object.hasOwn(config.brokers, provider)) return false;
  const workspace = await publishing.workspaces.installedWorkspace(db);
  const row = workspace && await identityConnections.provider(db, workspace.id, provider);
  return Boolean(row?.enabled && row.state === 'verified' && matchesBroker(config.brokers[provider], row));
}

export async function listIdentityConnections(db: Executor, actor: Principal, input: PageInput) {
  return membershipPage(db, actor, input, ['identity-connections'], async (after, limit) => {
    const rows = await identityConnections.list(db, actor.workspaceId, after, limit);
    return rows.map(project);
  });
}

export async function listIdentityConnectionOptions(db: Executor, actor: Principal, id: string, config: LocalConfig) {
  const row = await connectionById(db, actor.workspaceId, id);
  const broker = config.brokers[row.provider];
  const items = broker?.issuer.startsWith('https://') ? [{
    issuer: broker.issuer, clientId: broker.clientId, credentialRef: broker.credentialRef,
    issuerLabel: broker.label, credentialLabel: 'Provisioned broker credential',
  }] : [];
  return { items };
}

type Settings = Revision & { issuer: string; clientId: string; credentialRef: string };
type Change = { operation: 'saveIdentityConnection'; settings: Settings } | { operation: 'verifyIdentityConnection'; settings: Revision }
  | { operation: 'disableIdentityConnection'; settings: ReasonedRevision };

export async function changeIdentityConnection(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, id: string, change: Change, key: string, config: LocalConfig) {
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: change.operation, targetId: id, idempotencyKey: key, normalizedInput: change.settings,
  }, {
    async authorize(transaction) {
      const row = await connectionById(transaction, actor.workspaceId, id, true);
      if (change.operation !== 'saveIdentityConnection') return;
      const issuer = new URL(change.settings.issuer);
      if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.hash || issuer.search) {
        throw new OperationProblem(422, 'invalid_input', 'Enter a canonical HTTPS issuer URL.');
      }
      if (!matchesBroker(config.brokers[row.provider], { issuer: issuer.href, client_id: change.settings.clientId,
        credential_ref: change.settings.credentialRef })) {
        throw new OperationProblem(422, 'invalid_input', 'Use the issuer, client ID, and credential reference provisioned for this broker.');
      }
    },
    async execute(transaction) {
      const row = await connectionById(transaction, actor.workspaceId, id, true);
      checkRevision(row.revision, change.settings.expectedRevision);
      if (change.operation === 'saveIdentityConnection') {
        const settings = change.settings;
        return project(await identityConnections.configure(transaction, actor.workspaceId, id, actor.id,
          { issuer: new URL(settings.issuer).href, clientId: settings.clientId, credentialRef: settings.credentialRef }));
      }
      if (change.operation === 'disableIdentityConnection') {
        return project(await identityConnections.disable(transaction, actor.workspaceId, id, actor.id, requireReason(change.settings.reason)));
      }
      if (!matchesBroker(config.brokers[row.provider], row) || row.check_revision !== row.revision || row.check_succeeded !== true) throw conflict('Complete a successful broker test for this exact configuration first.');
      return project(await identityConnections.verify(transaction, actor.workspaceId, id, actor.id));
    },
    workEvent: (connection) => ({ event: 'identity_connection.changed', target: { kind: 'identity_connection', id: connection.id },
      result: connection.state }),
  });
}

export async function beginConnectionCheck(db: Executor, actor: Principal, id: string, config: LocalConfig) {
  if (!actor.capabilities.includes('identity:admin')) throw unavailableRecord();
  const row = await connectionById(db, actor.workspaceId, id);
  if (row.state === 'unconfigured' || !matchesBroker(config.brokers[row.provider], row)) {
    throw conflict('Save the provisioned broker settings before testing the connection.');
  }
  return { provider: row.provider, connectionCheckId: row.id, connectionCheckRevision: row.revision };
}

export async function reportConnectionCheck(pool: Pool, actor: Principal, id: string, revision: number, passed: boolean) {
  if (!actor.capabilities.includes('identity:admin')) throw unavailableRecord();
  return inTransaction(pool, async (transaction) => {
    if (!await identityConnections.recordCheck(transaction, actor.workspaceId, id, revision, passed, visualReferenceTime())) return false;
    await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'identity_connection.checked',
      target: { kind: 'identity_connection', id }, result: passed ? 'verified' : 'failed' });
    return true;
  });
}
