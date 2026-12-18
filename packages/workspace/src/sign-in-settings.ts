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

export function saveSignInSettings(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces'>, pool: Pool, config: LocalConfig, actor: Principal, input: Input, key: string) {
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: actor.workspaceId,
    operationId: 'saveSignInSettings', idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) {
      requireIdentityAdministration(actor, (await requireInstallationWorkspace(publishing, transaction)).id);
    },
    async execute(transaction) {
      return publishing.workspaces.saveSignInPresentation(transaction, actor.workspaceId, actor.id, input, new Set(['teamseed', ...Object.keys(config.brokers)]), {
        invalid: message => new OperationProblem(422, 'invalid_input', message),
        conflict: revision => new OperationProblem(409, 'version_conflict', 'Sign-in options changed. Review the current settings.', { currentRevision: revision }),
      });
    },
  });
}
