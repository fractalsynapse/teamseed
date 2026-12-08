import { McpServer, ResourceNotFoundError, ResourceTemplate } from '@modelcontextprotocol/server';
import type { AnySchema } from 'ajv';
import type { Principal } from '../../../packages/access/src/principal.ts';
import { compileSchema } from '../../../packages/contracts/src/approved.ts';
import { OperationProblem } from '../../../packages/runtime/src/problem.ts';
import type { OperationInput, Operations } from '../../../packages/runtime/src/operations.ts';

function standardSchema(schema: AnySchema) {
  if (typeof schema === 'boolean') throw new Error('An advertised MCP schema must be an object.');
  const check = compileSchema(schema);
  return { '~standard': {
    vendor: 'teamseed', version: 1 as const,
    validate(value: unknown) {
      if (check(value)) return { value: value as Record<string, unknown> };
      return { issues: [{ message: 'The supplied values do not match the approved schema.' }] };
    },
    jsonSchema: { input: () => schema, output: () => schema },
  } };
}

function bindArguments(selectors: Record<string, string>, args: Record<string, unknown>): OperationInput {
  const bag = { path: {}, query: {}, header: {}, body: {} } as Record<'path' | 'query' | 'header' | 'body', Record<string, unknown>>;
  for (const [name, selector] of Object.entries(selectors)) {
    const [location, field] = selector.split(':') as [keyof typeof bag, string];
    if (args[name] !== undefined) bag[location][field] = args[name];
  }
  return bag;
}

export function createMcpOperations(operations: Operations) {
  const { tools, resources, bundle } = operations.contracts;
  const registeredTools = Object.entries(tools).flatMap(([name, definition]) => {
    if (!operations.has(definition.operationId)) return [];
    const schemas = { inputSchema: standardSchema(bundle(definition.inputSchema)), outputSchema: standardSchema(bundle(definition.outputSchema)) };
    return [{ name, definition, schemas }];
  });

  return (principal: Principal) => {
    const server = new McpServer({ name: 'teamseed', version: '0.1.0' });
    for (const { name, definition, schemas } of registeredTools) {
      if (!principal.capabilities.includes(definition.policy.capability)) continue;
      const { description, annotations } = definition;
      server.registerTool(name, { description, annotations, ...schemas }, async (args) => {
        try {
          const { result } = await operations.invoke(definition.operationId, bindArguments(definition.argumentBindings, args as Record<string, unknown>), principal, 'mcp');
          const output = { ok: true, result };
          return { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
        } catch (error) {
          if (!(error instanceof OperationProblem)) console.error('The MCP operation failed.', error);
          const problem = error instanceof OperationProblem ? error.toJSON() : { code: 'unavailable', message: 'This capability is unavailable.' };
          const output = { ok: false, problem };
          return { isError: true, content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
        }
      });
    }
    for (const resource of Object.values(resources)) {
      const policy = operations.contracts.operations.get(resource.operationId)?.operation['x-policy'];
      if (!policy || !operations.has(resource.operationId) || !principal.capabilities.includes(policy.capability)) continue;
      server.registerResource(resource.name, new ResourceTemplate(resource.uriTemplate, { list: undefined }), { mimeType: resource.mimeType }, async (uri, args) => {
        try {
          const { result } = await operations.invoke(resource.operationId, bindArguments(resource.argumentBindings, args), principal, 'mcp');
          return { contents: [{ uri: uri.href, mimeType: resource.mimeType, text: JSON.stringify(result) }] };
        } catch (error) {
          if (!(error instanceof OperationProblem)) console.error('The MCP resource read failed.', error);
          throw new ResourceNotFoundError(uri.href, 'The requested resource is unavailable.');
        }
      });
    }
    return server;
  };
}
