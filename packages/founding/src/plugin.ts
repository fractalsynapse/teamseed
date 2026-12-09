import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import type { FoundingDraft } from './model.ts';
import { readFoundingProof, requireFoundingWrite } from './proof.ts';
import { claimInstallation, completeInstallation, installationSetupState, saveInstallationDraft } from './service.ts';

export const foundingOperations = new Set(['getInstallationSetup', 'claimInstallationSetup', 'saveInstallationSetup', 'completeInstallationSetup']);

export const foundingPlugin = {
  inject: ['teamseedPool', 'teamseedInstallation', 'teamseedOperations'],
  apply(ctx: Context, config: LocalConfig) {
    const { workspaceId } = ctx.teamseedInstallation;
    const pool = ctx.teamseedPool;
    async function browser(input: OperationInput) {
      const request = input.browserRequest;
      if (!request || request.headers.has('authorization')) {
        throw new OperationProblem(403, 'not_authorized', 'Setup requires the bundled browser sign-in.');
      }
      return { request, proof: await readFoundingProof(pool, workspaceId, request) };
    }
    async function write(input: OperationInput) {
      const { request, proof } = await browser(input);
      return requireFoundingWrite(proof, request, config.origin.origin);
    }
    const register = (id: string, handle: (input: OperationInput, principal: Principal | null) => Promise<unknown>) =>
      ctx.effect(() => ctx.teamseedOperations.register(id, handle));

    register('getInstallationSetup', async (input, principal) => installationSetupState(pool, workspaceId,
      (await browser(input)).proof, principal?.kind === 'human' ? principal.id : undefined));
    register('claimInstallationSetup', async input => claimInstallation(pool, workspaceId, await write(input),
      (input.body as { credential: string }).credential, String(input.header['Idempotency-Key'])));
    register('saveInstallationSetup', async input => {
      const { draft, expectedRevision } = input.body as { draft: FoundingDraft; expectedRevision: number };
      return saveInstallationDraft(pool, workspaceId, await write(input), draft, expectedRevision, String(input.header['Idempotency-Key']));
    });
    register('completeInstallationSetup', async (input, principal) => {
      const revision = (input.body as { expectedRevision: number }).expectedRevision;
      const { receipt, session } = await completeInstallation(pool, workspaceId, await write(input), revision,
        String(input.header['Idempotency-Key']), principal?.kind === 'human' ? principal.id : undefined);
      if (session) input.setBrowserSession?.(session.identifier, session.expiresAt);
      return receipt;
    });
  },
};
