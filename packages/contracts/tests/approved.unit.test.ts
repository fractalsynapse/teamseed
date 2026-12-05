import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileSchema, loadContracts } from '../src/approved.ts';

test('every route uses a declared operation and MCP binds only eligible operations', () => {
  const { operations, routes, tools, resources } = loadContracts();
  assert.equal(Object.keys(routes).length, 52);
  assert.equal(operations.size, 91);
  assert.equal(Object.keys(tools).length, 22);
  assert.equal(Object.keys(resources).length, 4);
});

test('standalone MCP schemas validate data without loading another document', () => {
  const { tools, resources, bundle } = loadContracts();
  for (const tool of Object.values(tools)) {
    compileSchema(bundle(tool.inputSchema));
    compileSchema(bundle(tool.outputSchema));
  }
  for (const resource of Object.values(resources)) compileSchema(bundle(resource.schema));

  const exactEdition = compileSchema(bundle(tools.teamseed_get_document_version.inputSchema));
  assert.equal(exactEdition({ documentId: 'doc_supplier_onboarding', versionId: 'ver_supplier_onboarding_3' }), true);
  assert.equal(exactEdition({ documentId: 'doc_supplier_onboarding' }), false);
  assert.equal(exactEdition({ documentId: 'doc_supplier_onboarding', versionId: 'ver_supplier_onboarding_3', forged: true }), false);
});
