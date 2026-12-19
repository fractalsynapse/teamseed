import { identityConnectionWorkflow, type IdentityConnectionChange } from '@fractalsynapse/treeseed/identity/connection-workflow';
import { identityConnections, matchesBroker } from '@fractalsynapse/treeseed/identity/connections';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { Principal } from './principal.ts';
import { conflict, invalid, membershipPageErrors, type Executor, type PageInput } from './membership/records.ts';

export async function provisionIdentityConnections(db: Executor, config: LocalConfig, workspaceId: string) {
  return identityConnections.provision(db, workspaceId, config.brokers);
}

function connections(providers: LocalConfig['brokers'] = {}) {
  return identityConnectionWorkflow({
    providers, credentialLabel: 'Provisioned broker credential', pageErrors: membershipPageErrors,
    unavailable: unavailableRecord, invalid, conflict, idempotencyConflict: message => new IdempotencyConflict(message),
  });
}

export async function brokerAvailable(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, config: LocalConfig, provider: string) {
  if (!Object.hasOwn(config.brokers, provider)) return false;
  const workspace = await publishing.workspaces.installedWorkspace(db);
  const row = workspace && await identityConnections.provider(db, workspace.id, provider);
  return Boolean(row?.enabled && row.state === 'verified' && matchesBroker(config.brokers[provider], row));
}

export function listIdentityConnections(db: Executor, actor: Principal, input: PageInput) {
  return connections().list(db, actor, input);
}

export function listIdentityConnectionOptions(db: Executor, actor: Principal, id: string, config: LocalConfig) {
  return connections(config.brokers).options(db, actor, id);
}

export function changeIdentityConnection(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, id: string,
  change: IdentityConnectionChange, key: string, config: LocalConfig) {
  return connections(config.brokers).change(publishing, pool, actor, id, change, key, (db, connection) =>
    appendWorkEvent(db, actor.workspaceId, actor.id, { event: 'identity_connection.changed',
      target: { kind: 'identity_connection', id: connection.id }, result: connection.state }));
}

export function beginConnectionCheck(db: Executor, actor: Principal, id: string, config: LocalConfig) {
  if (!actor.capabilities.includes('identity:admin')) throw unavailableRecord();
  return connections(config.brokers).beginCheck(db, actor, id);
}

export function reportConnectionCheck(pool: Pool, actor: Principal, id: string, revision: number, passed: boolean) {
  if (!actor.capabilities.includes('identity:admin')) throw unavailableRecord();
  return connections().reportCheck(pool, actor, id, revision, passed, visualReferenceTime(), db =>
    appendWorkEvent(db, actor.workspaceId, actor.id, { event: 'identity_connection.checked',
      target: { kind: 'identity_connection', id }, result: passed ? 'verified' : 'failed' }));
}
