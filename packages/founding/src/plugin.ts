import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { issueSetupCredential } from './proof.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { knowledgeImports } from './template-import.ts';
import type { Principal } from '../../access/src/principal.ts';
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

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const config = ctx.teamseedConfig;
    const { workspaceId } = ctx.teamseedInstallation;
    const pool = ctx.teamseedPool;
    const handoff = createDraftHandoff(ctx.publishingDataAccess, pool, workspaceId, config);
    const imports = knowledgeImports(ctx.publishingDataAccess, pool, workspaceId, config, ctx.publishingExportStorage.archive);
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
    const key = (input: OperationInput) => String(input.header['Idempotency-Key']);

    async function documentDraft(input: OperationInput, principal: Principal | null) {
      const { proof } = await browser(input);
      const record = await readDraftOwner(pool, workspaceId, proof, principal?.kind === 'human' ? principal.id : null);
      return { record, kind: input.path.documentKind as DraftKind };
    }
    return {
      getInstallationSetup: async (input, principal) => installationSetupState(pool, workspaceId,
          (await browser(input)).proof, principal?.kind === 'human' ? principal.id : undefined),
      claimInstallationSetup: async input => claimInstallation(ctx.publishingDataAccess, pool, workspaceId, await write(input),
          (input.body as { credential: string }).credential, key(input)),
      saveInstallationSetup: async input => saveInstallationDraft(ctx.publishingDataAccess, pool, workspaceId, await write(input), input.body as SaveSetupInput, key(input)),
      previewFoundingBylawsImport: async input => {
          const record = await readDraftOwner(pool, workspaceId, await write(input));
          const request = input.body as ImportInput;
          checkFoundingRevision(record, request.expectedRevision);
          const id = record.document_drafts.bylaws;
          return previewBook(request, id ? await exactDraft(pool, workspaceId, 'bylaws', id) : undefined, record.draft.organizationName);
      },
      evaluateFoundingVotingConfiguration: async input => {
          const record = await readDraftOwner(pool, workspaceId, await write(input));
          const request = input.body as SandboxInput;
          checkFoundingRevision(record, request.expectedRevision);
          return evaluateFoundingRules(record, request);
      },
      getFoundingVotingConfiguration: async (input, principal) => {
          const { proof } = await browser(input);
          await readDraftOwner(pool, workspaceId, proof, principal?.kind === 'human' ? principal.id : null);
          return exactConfiguration(pool, workspaceId, String(input.path.configurationId));
      },
      completeInstallationSetup: async (input, principal) => {
          const { receipt, session } = await completeInstallation(ctx.publishingDataAccess, ctx.teamseedBrowserSessions, pool, workspaceId, await write(input), input.body as CompletionInput,
            key(input), principal?.kind === 'human' ? principal.id : undefined);
          if (session) input.setBrowserSession?.(session.identifier, session.expiresAt);
          return receipt;
      },
      stageKnowledgeXmlImport: async input => imports.stage(await write(input), Number(input.header['Teamseed-Setup-Revision']),
          key(input), input.body as ReadableStream<Uint8Array>),
      getKnowledgeXmlImport: async input => {
          const { proof } = await browser(input);
          if (!proof) throw unavailableRecord();
          return imports.read(proof, String(input.path.importId));
      },
      commitKnowledgeXmlImport: async (input, principal) => {
          const proof = await write(input);
          const { receipt, binding } = await imports.commit(proof, String(input.path.importId), key(input), input.body as Parameters<typeof imports.commit>[3]);
          if (binding && principal?.id !== binding.administratorId) {
            const session = await ctx.teamseedBrowserSessions.issue(binding.administratorId, new Date(Date.now() + 8 * 60 * 60 * 1000),
              { id: binding.identity, logoutHint: proof.logout_hint });
            input.setBrowserSession?.(session.identifier, session.expiresAt);
          }
          return receipt;
      },
      getKnowledgeXmlImportReceipt: async (input, principal) => {
          const { proof } = await browser(input);
          return imports.receipt(proof, String(input.path.importId), principal?.kind === 'human' ? principal.id : undefined);
      },
      getFoundingDraftHandoff: async input => handoff.read((await browser(input)).proof, input.query.suggestionId as string | undefined),
      createFoundingDraftGrant: async input => handoff.authorize(await write(input), input.body as FoundingGrantInput, key(input)),
      revokeFoundingDraftGrant: async input => handoff.revoke(await write(input), String(input.path.grantId), key(input)),
      submitFoundingDraftSuggestion: async (input, principal) => {
          if (!principal) throw unavailableRecord();
          return handoff.submit(principal, String(input.path.grantId), input.body as Suggestions, key(input));
      },
      async listFoundingDocumentDrafts(input, principal) {
        const { record, kind } = await documentDraft(input, principal);
        return draftHistory(pool, workspaceId, record, kind, Number(input.query.limit ?? 25), input.query.cursor as string | undefined);
      },
      async getFoundingDocumentDraft(input, principal) {
        const { kind } = await documentDraft(input, principal);
        return exactDraft(pool, workspaceId, kind, String(input.path.draftId));
      },
      async compareFoundingDocumentDrafts(input, principal) {
        const { kind } = await documentDraft(input, principal);
        const [from, to] = await Promise.all([exactDraft(pool, workspaceId, kind, String(input.query.fromDraftId)),
          exactDraft(pool, workspaceId, kind, String(input.query.toDraftId))]);
        return compareDrafts(from, to);
      },
    };
  },
  commands(ctx) {
    return {
      async 'setup credential'(args) {
        if (args.length) throw new Error('The setup credential command takes no arguments.');
        process.stdout.write(`${await issueSetupCredential(ctx.get('teamseedPool')!)}\n`);
      },
    };
  },
});
