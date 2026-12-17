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

type ConnectionRow = {
  id: string; provider: string; issuer: string; client_id: string; credential_ref: string; revision: number;
  state: 'unconfigured' | 'configured' | 'verified' | 'failed' | 'disabled'; checked_at: Date | null; check_revision: number | null;
  check_succeeded: boolean | null; enabled: boolean;
};
const project = (row: ConnectionRow) => ({ id: row.id, provider: row.provider, issuer: row.issuer, clientId: row.client_id,
  revision: row.revision, state: row.state, checkedAt: row.checked_at?.toISOString() ?? null });

export async function provisionIdentityConnections(db: Executor, config: LocalConfig, workspaceId: string) {
  for (const [provider, broker] of Object.entries(config.brokers)) {
    await db.query(`INSERT INTO identity_connections (id, workspace_id, provider, issuer, client_id, credential_ref, state)
      VALUES ($1,$2,$3,$4,$5,$6,'unconfigured') ON CONFLICT DO NOTHING`,
    [`connection_${provider}`, workspaceId, provider, broker.issuer, broker.clientId, broker.credentialRef]);
  }
}

async function connectionById(db: Executor, workspace: string, id: string, lock = false) {
  const { rows: [row] } = await db.query<ConnectionRow>(`SELECT * FROM identity_connections WHERE workspace_id = $1 AND id = $2 ${lock ? 'FOR UPDATE' : ''}`, [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

function matchesDeployedBroker(config: LocalConfig, row: Pick<ConnectionRow, 'provider' | 'issuer' | 'client_id' | 'credential_ref'>) {
  const broker = config.brokers[row.provider];
  return Boolean(broker && row.issuer === broker.issuer && row.client_id === broker.clientId && row.credential_ref === broker.credentialRef);
}

export async function brokerAvailable(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, config: LocalConfig, provider: string) {
  if (!Object.hasOwn(config.brokers, provider)) return false;
  const { rows: [row] } = await db.query<ConnectionRow>(`SELECT c.* FROM identity_connections c
    JOIN ${publishing.readProjection('installation')} i ON i.workspace_id = c.workspace_id WHERE c.provider = $1`, [provider]);
  return Boolean(row?.enabled && row.state === 'verified' && matchesDeployedBroker(config, row));
}

export async function listIdentityConnections(db: Executor, actor: Principal, input: PageInput) {
  return membershipPage(db, actor, input, ['identity-connections'], async (after, limit) => {
    const { rows } = await db.query<ConnectionRow>(`SELECT * FROM identity_connections WHERE workspace_id = $1 AND id COLLATE "C" > $2
      ORDER BY id COLLATE "C" LIMIT $3`, [actor.workspaceId, after, limit]);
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
      if (!matchesDeployedBroker(config, { provider: row.provider, issuer: issuer.href, client_id: change.settings.clientId,
        credential_ref: change.settings.credentialRef })) {
        throw new OperationProblem(422, 'invalid_input', 'Use the issuer, client ID, and credential reference provisioned for this broker.');
      }
    },
    async execute(transaction) {
      const row = await connectionById(transaction, actor.workspaceId, id, true);
      checkRevision(row.revision, change.settings.expectedRevision);
      if (change.operation === 'saveIdentityConnection') {
        const settings = change.settings;
        const { rows: [saved] } = await transaction.query<ConnectionRow>(`UPDATE identity_connections SET issuer = $2, client_id = $3, credential_ref = $4,
          state = 'configured', revision = revision + 1, checked_at = NULL, check_revision = NULL, check_succeeded = NULL, enabled = FALSE, changed_by = $5
          WHERE id = $1 RETURNING *`, [id, new URL(settings.issuer).href, settings.clientId, settings.credentialRef, actor.id]);
        return project(saved);
      }
      if (change.operation === 'disableIdentityConnection') {
        const { rows: [disabled] } = await transaction.query<ConnectionRow>(`UPDATE identity_connections SET state = 'disabled', enabled = FALSE,
          revision = revision + 1, reason = $2, changed_by = $3 WHERE id = $1 RETURNING *`, [id, requireReason(change.settings.reason), actor.id]);
        return project(disabled);
      }
      if (!matchesDeployedBroker(config, row) || row.check_revision !== row.revision || row.check_succeeded !== true) throw conflict('Complete a successful broker test for this exact configuration first.');
      const { rows: [verified] } = await transaction.query<ConnectionRow>(`UPDATE identity_connections SET state = 'verified', enabled = TRUE,
        revision = revision + 1, changed_by = $2 WHERE id = $1 RETURNING *`, [id, actor.id]);
      return project(verified);
    },
    workEvent: (connection) => ({ event: 'identity_connection.changed', target: { kind: 'identity_connection', id: connection.id },
      result: connection.state }),
  });
}

export async function beginConnectionCheck(db: Executor, actor: Principal, id: string, config: LocalConfig) {
  if (!actor.capabilities.includes('identity:admin')) throw unavailableRecord();
  const row = await connectionById(db, actor.workspaceId, id);
  if (row.state === 'unconfigured' || !matchesDeployedBroker(config, row)) {
    throw conflict('Save the provisioned broker settings before testing the connection.');
  }
  return { provider: row.provider, connectionCheckId: row.id, connectionCheckRevision: row.revision };
}

export async function reportConnectionCheck(pool: Pool, actor: Principal, id: string, revision: number, passed: boolean) {
  if (!actor.capabilities.includes('identity:admin')) throw unavailableRecord();
  return inTransaction(pool, async (transaction) => {
    const { rowCount } = await transaction.query(`UPDATE identity_connections SET checked_at = COALESCE($5, now()), check_revision = $3, check_succeeded = $4,
      state = CASE WHEN NOT $4 AND state <> 'disabled' THEN 'failed' ELSE state END
      WHERE id = $1 AND workspace_id = $2 AND revision = $3`, [id, actor.workspaceId, revision, passed, visualReferenceTime() ?? null]);
    if (!rowCount) return false;
    await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'identity_connection.checked',
      target: { kind: 'identity_connection', id }, result: passed ? 'verified' : 'failed' });
    return true;
  });
}
