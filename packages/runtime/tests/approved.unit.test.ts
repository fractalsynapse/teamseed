import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileSchema, loadContracts } from '../src/product-catalog.ts';
import { operationMethod } from '@fractalsynapse/treeseed/operations';

test('every route uses a declared operation and MCP binds only eligible operations', () => {
  const { operations, routes, tools, resources } = loadContracts();
  assert.equal(Object.keys(routes).length, 56);
  assert.equal(operations.size, 185);
  assert.equal(Object.keys(tools).length, 33);
  assert.equal(Object.keys(resources).length, 8);
  const humanOnly = ['listMembershipSubjects', 'getMembershipSubject', 'listDirectAdmissionOptions', 'recordDirectMembershipAdmission',
    'stageKnowledgeXmlImport', 'commitKnowledgeXmlImport', 'startKnowledgeXmlBackup', 'setKnowledgeXmlTemplatePublication'];
  for (const id of humanOnly) {
    assert.ok(operations.has(id));
    assert.ok(!Object.values(tools).some(tool => tool.operationId === id));
  }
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

test('the HTTP adapter applies constant response headers declared inline and by reference', () => {
  const contracts = loadContracts();
  assert.equal(operationMethod(contracts, 'downloadKnowledgeExport').responseHeaders['Cache-Control'], 'no-store');
  const publicPreview = operationMethod(contracts, 'previewPublicKnowledgeExport');
  assert.equal(publicPreview.responseHeaders['Cache-Control'], 'no-store');
  assert.equal(publicPreview.responseHeaders['Content-Disposition'], undefined);
  const publicExport = operationMethod(contracts, 'downloadPublicKnowledgeExport');
  assert.equal(publicExport.responseHeaders['Cache-Control'], 'no-store');
  assert.equal(publicExport.responseHeaders['Content-Disposition'], 'attachment; filename="teamseed-public-knowledge.md"');
  assert.equal(operationMethod(contracts, 'listIdentityConnectionOptions').responseHeaders['Cache-Control'], 'private, no-store');
});
