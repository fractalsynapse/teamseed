import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { readSignInSettings, type SignInChoice } from '../../runtime/src/presentation.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

type Input = { heading?: string; choices: SignInChoice[]; expectedRevision: number };

export async function getSignInSettings(publishing: Pick<PublishingDataAccess, 'workspaces'>, pool: Pool, actor: Principal) {
  requireIdentityAdministration(actor, (await requireInstallationWorkspace(publishing, pool)).id);
  return readSignInSettings(pool, actor.workspaceId);
}

function requireIdentityAdministration(actor: Principal, workspaceId: string) {
  if (actor.kind !== 'human' || actor.workspaceId !== workspaceId || !scopedCapability(actor, 'identity:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Sign-in settings require identity administration.');
  }
}

function cleanText(value: string) {
  const cleaned = value.normalize('NFC').trim();
  if (!cleaned || /[\u0000-\u001f\u007f]/.test(cleaned)) {
    throw new OperationProblem(422, 'invalid_input', 'Enter sign-in labels and help text on one line.');
  }
  return cleaned;
}

export function saveSignInSettings(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces'>, pool: Pool, config: LocalConfig, actor: Principal, input: Input, key: string) {
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: actor.workspaceId,
    operationId: 'saveSignInSettings', idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) {
      requireIdentityAdministration(actor, (await requireInstallationWorkspace(publishing, transaction)).id);
    },
    async execute(transaction) {
      const keys = new Set(input.choices.map(({ provider }) => provider));
      if (keys.size !== input.choices.length || [...keys].some(key => key !== 'teamseed' && !Object.hasOwn(config.brokers, key))) {
        throw new OperationProblem(422, 'invalid_input', 'Use one choice for each provisioned provider.');
      }
      const heading = input.heading === undefined ? undefined : cleanText(input.heading);
      const choices = input.choices.map(({ provider, label, helpText }) => ({
        provider, label: cleanText(label), ...(helpText === undefined ? {} : { helpText: cleanText(helpText) }),
      }));
      await publishing.workspaces.readWorkspace(transaction, actor.workspaceId, true);
      const current = await readSignInSettings(transaction, actor.workspaceId);
      if (current.revision !== input.expectedRevision) {
        throw new OperationProblem(409, 'version_conflict', 'Sign-in options changed. Review the current settings.', { currentRevision: current.revision });
      }
      const revision = current.revision + 1;
      await transaction.query(`INSERT INTO organization_sign_in (workspace_id, heading, choices, revision) VALUES ($1,$2,$3,$4)
        ON CONFLICT (workspace_id) DO UPDATE SET heading = EXCLUDED.heading, choices = EXCLUDED.choices, revision = EXCLUDED.revision`,
      [actor.workspaceId, heading ?? null, JSON.stringify(choices), revision]);
      await transaction.query(`INSERT INTO organization_presentation_events (workspace_id, actor_id, section, revision)
        VALUES ($1,$2,'sign_in',$3)`, [actor.workspaceId, actor.id, revision]);
      return { choices, revision, ...(heading ? { heading } : {}) };
    },
  });
}
