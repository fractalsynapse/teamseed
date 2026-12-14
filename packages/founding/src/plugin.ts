import { createBrowserSessions } from '../../access/src/browser-sessions.ts';
import { knowledgeImports } from './template-import.ts';
import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { compareDrafts } from './draft-comparison.ts';
import { createDraftHandoff } from './draft-handoff.ts';
import { draftHistory, exactDraft, readDraftOwner } from './draft-history.ts';
import type { CompletionInput, DraftKind, FoundingGrantInput, Suggestions } from './draft-model.ts';
import type { SaveSetupInput } from './model.ts';
import { readFoundingProof, requireFoundingWrite } from './proof.ts';
import { claimInstallation, completeInstallation, installationSetupState, saveInstallationDraft } from './service.ts';
import { previewBook } from './book-records.ts';
import { evaluateFoundingRules, exactConfiguration } from './configuration-records.ts';
import { checkFoundingRevision } from './records.ts';
import type { ImportInput, SandboxInput } from './redesign-model.ts';

const historyOperations = ['listFoundingDocumentDrafts', 'getFoundingDocumentDraft', 'compareFoundingDocumentDrafts'] as const;
export const foundingOperations = new Set(['getInstallationSetup', 'claimInstallationSetup', 'saveInstallationSetup', 'completeInstallationSetup',
  'stageKnowledgeXmlImport', 'getKnowledgeXmlImport', 'commitKnowledgeXmlImport', 'getKnowledgeXmlImportReceipt',
  'getFoundingDraftHandoff', 'createFoundingDraftGrant', 'revokeFoundingDraftGrant', 'submitFoundingDraftSuggestion',
  'previewFoundingBylawsImport', 'evaluateFoundingVotingConfiguration', 'getFoundingVotingConfiguration', ...historyOperations]);

export const foundingPlugin = {
  inject: ['teamseedPool', 'teamseedInstallation', 'teamseedOperations'],
  apply(ctx: Context, config: LocalConfig) {
    const { workspaceId } = ctx.teamseedInstallation;
    const pool = ctx.teamseedPool;
    const handoff = createDraftHandoff(pool, workspaceId, config);
    const imports = knowledgeImports(pool, workspaceId, config);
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
    const key = (input: OperationInput) => String(input.header['Idempotency-Key']);

    register('getInstallationSetup', async (input, principal) => installationSetupState(pool, workspaceId,
      (await browser(input)).proof, principal?.kind === 'human' ? principal.id : undefined));
    register('claimInstallationSetup', async input => claimInstallation(pool, workspaceId, await write(input),
      (input.body as { credential: string }).credential, key(input)));
    register('saveInstallationSetup', async input => saveInstallationDraft(pool, workspaceId, await write(input), input.body as SaveSetupInput, key(input)));
    register('previewFoundingBylawsImport', async input => {
      const record = await readDraftOwner(pool, workspaceId, await write(input));
      const request = input.body as ImportInput;
      checkFoundingRevision(record, request.expectedRevision);
      const id = record.document_drafts.bylaws;
      return previewBook(request, id ? await exactDraft(pool, workspaceId, 'bylaws', id) : undefined, record.draft.organizationName);
    });
    register('evaluateFoundingVotingConfiguration', async input => {
      const record = await readDraftOwner(pool, workspaceId, await write(input));
      const request = input.body as SandboxInput;
      checkFoundingRevision(record, request.expectedRevision);
      return evaluateFoundingRules(record, request);
    });
    register('getFoundingVotingConfiguration', async (input, principal) => {
      const { proof } = await browser(input);
      await readDraftOwner(pool, workspaceId, proof, principal?.kind === 'human' ? principal.id : null);
      return exactConfiguration(pool, workspaceId, String(input.path.configurationId));
    });
    register('completeInstallationSetup', async (input, principal) => {
      const { receipt, session } = await completeInstallation(pool, workspaceId, await write(input), input.body as CompletionInput,
        key(input), principal?.kind === 'human' ? principal.id : undefined);
      if (session) input.setBrowserSession?.(session.identifier, session.expiresAt);
      return receipt;
    });
    for (const id of historyOperations) register(id, async (input, principal) => {
      const { proof } = await browser(input);
      const record = await readDraftOwner(pool, workspaceId, proof, principal?.kind === 'human' ? principal.id : null);
      const kind = input.path.documentKind as DraftKind;
      if (id === 'listFoundingDocumentDrafts') return draftHistory(pool, workspaceId, record, kind,
        Number(input.query.limit ?? 25), input.query.cursor as string | undefined);
      if (id === 'getFoundingDocumentDraft') return exactDraft(pool, workspaceId, kind, String(input.path.draftId));
      const [from, to] = await Promise.all([exactDraft(pool, workspaceId, kind, String(input.query.fromDraftId)),
        exactDraft(pool, workspaceId, kind, String(input.query.toDraftId))]);
      return compareDrafts(from, to);
    });
    register('stageKnowledgeXmlImport', async input => imports.stage(await write(input), Number(input.header['Teamseed-Setup-Revision']),
      key(input), input.body as ReadableStream<Uint8Array>));
    register('getKnowledgeXmlImport', async input => {
      const { proof } = await browser(input);
      if (!proof) throw unavailableRecord();
      return imports.read(proof, String(input.path.importId));
    });
    register('commitKnowledgeXmlImport', async (input, principal) => {
      const proof = await write(input);
      const { receipt, binding } = await imports.commit(proof, String(input.path.importId), key(input), input.body as Parameters<typeof imports.commit>[3]);
      if (binding && principal?.id !== binding.administratorId) {
        const session = await createBrowserSessions(pool).issue(binding.administratorId, new Date(Date.now() + 8 * 60 * 60 * 1000),
          { id: binding.identity, logoutHint: proof.logout_hint });
        input.setBrowserSession?.(session.identifier, session.expiresAt);
      }
      return receipt;
    });
    register('getKnowledgeXmlImportReceipt', async (input, principal) => {
      const { proof } = await browser(input);
      return imports.receipt(proof, String(input.path.importId), principal?.kind === 'human' ? principal.id : undefined);
    });
    register('getFoundingDraftHandoff', async input => handoff.read((await browser(input)).proof, input.query.suggestionId as string | undefined));
    register('createFoundingDraftGrant', async input => handoff.authorize(await write(input), input.body as FoundingGrantInput, key(input)));
    register('revokeFoundingDraftGrant', async input => handoff.revoke(await write(input), String(input.path.grantId), key(input)));
    register('submitFoundingDraftSuggestion', async (input, principal) => {
      if (!principal) throw unavailableRecord();
      return handoff.submit(principal, String(input.path.grantId), input.body as Suggestions, key(input));
    });
  },
};
