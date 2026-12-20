import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import type {} from '@fractalsynapse/treeseed/publishing/workflows';
import type { Context } from 'cordis';
import type { XmlImportPolicy } from '@fractalsynapse/treeseed/xml/import-operations';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { foundingBrowserAccess } from './browser-access.ts';
import type { FoundingProof } from './proof.ts';
import { knowledgeImports } from './template-import.ts';

export function foundingXmlImportPolicy(ctx: Context): XmlImportPolicy<FoundingProof, Principal> {
  const { teamseedConfig: config, teamseedInstallation: { workspaceId }, publishingDatabase: pool,
    publishingDataAccess: data, publishingExportStorage: storage, teamseedBrowserSessions: sessions } = ctx;
  const { browser, write } = foundingBrowserAccess(pool, workspaceId, config.origin.origin);
  const imports = knowledgeImports(data, pool, workspaceId, config, storage.archive, ctx.publishingWorkflows.workspaceXmlImports);
  return {
    revisionHeader: 'Teamseed-Setup-Revision',
    unavailable: unavailableRecord,
    readProof: async input => (await browser(input)).proof,
    writeProof: write,
    stage: imports.stage,
    read: imports.read,
    async commit(proof, id, key, body, input, principal) {
      const { receipt, binding } = await imports.commit(proof, id, key, body as Parameters<typeof imports.commit>[3]);
      if (binding && principal?.id !== binding.administratorId) {
        const session = await sessions.issue(binding.administratorId, new Date(Date.now() + 8 * 60 * 60 * 1000),
          { id: binding.identity, logoutHint: proof.logout_hint });
        input.setBrowserSession?.(session.identifier, session.expiresAt);
      }
      return receipt;
    },
    receipt: (proof, id, principal) => imports.receipt(proof, id, principal?.kind === 'human' ? principal.id : undefined),
  };
}
