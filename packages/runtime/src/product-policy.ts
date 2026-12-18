import { definePlugin, defineTransportPolicy, type NativeHandler } from '@fractalsynapse/treeseed/sdk';
import { teamSeedPageContext } from './request-context.ts';
import { teamSeedTransport } from './transport-policy.ts';

import { cooperativeSignIn, cooperativeSignInRoutes } from '../../access/src/cooperative-sign-in.ts';
import { cooperativeXmlOperations } from '../../knowledge/src/xml/cooperative-xml-catalog.ts';
import { cooperativeMarkdownOperations } from '../../knowledge/src/cooperative-markdown.ts';
import { cooperativePublicationOperations } from '../../publication/src/cooperative-operations.ts';
import { bundledKeycloakAdmin } from '../../access/src/bundled-keycloak-admin.ts';
import { requireInstallationWorkspace } from './installation.ts';
import { cooperativeAccountOperations } from '../../access/src/cooperative-account.ts';

import { cooperativeDocumentOperations } from '../../knowledge/src/cooperative-documents.ts';
import { cooperativeVersionOperations } from '../../knowledge/src/cooperative-versions.ts';
import { cooperativePublicOperations, prepareCooperativePublicCatalog } from '../../publication/src/cooperative-public-catalog.ts';

const operationBindings = [cooperativeAccountOperations, cooperativePublicationOperations, cooperativeMarkdownOperations,
  cooperativeDocumentOperations, cooperativeVersionOperations, cooperativePublicOperations, cooperativeXmlOperations];
const operationIds = operationBindings.flatMap(binding => binding.ids);
if (new Set(operationIds).size !== operationIds.length) throw new Error('Cooperative operation bindings must be unique.');
const signInBindings = new WeakMap<object, Readonly<Record<string, NativeHandler>>>();

export default definePlugin({
  inputs: ['./../../access/src', './../../founding/src', './../../governance/src', './../../knowledge/src', './../../progress/src', './../../publication/src', './', './../../ui/src', './../../workspace/src'],
  catalogs: { sitemap: '../../ui/specs/sitemap.yaml', openapi: '../specs/openapi.yaml', mcp: '../specs/mcp.yaml' },
  inject: ['teamseedConfig','teamseedInstallation','teamseedPool','teamseedPrincipals','publishingDataAccess',
    'browserSessionStorage','oidcHandoffs','browserIdentity','browserSignIn','accountWorkflows','teamseedBrowserSessions','identityAccounts','identityRealmPresentation','teamseedContracts','publishingExportStorage','publishingReleaseService','publishingWorkflows','publishingDocumentVersions','teamseedAuthorizeDraftReview','teamseedReadDraftProposalHandoff','teamseedKnowledgeBackups'],
  native: cooperativeSignInRoutes,
  operations: {
    ids: operationIds,
    bind(ctx, config) { return Object.assign({}, ...operationBindings.map(binding => binding.bind(ctx, config))); },
  },
  async apply(ctx) {
    const admin = bundledKeycloakAdmin(ctx.teamseedConfig);
    const brand = admin && ctx.identityRealmPresentation(register => ctx.effect(register), admin, async () =>
      (await requireInstallationWorkspace(ctx.publishingDataAccess, ctx.teamseedPool)).name);
    const [handlers] = await Promise.all([cooperativeSignIn(ctx, ctx.teamseedConfig), prepareCooperativePublicCatalog(ctx), brand]);
    signInBindings.set(ctx, handlers);
  },
  nativeHandlers(ctx) { return signInBindings.get(ctx)!; },
  transport(ctx) { return defineTransportPolicy(teamSeedTransport(ctx, ctx.teamseedConfig)); },
  requestContext(ctx) { return teamSeedPageContext(ctx, ctx.teamseedConfig); },
});
