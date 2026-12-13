import type { Principal } from '../../access/src/principal.ts';
import { validCsrf } from '../../access/src/browser-sessions.ts';
import type { ApprovedContracts } from '../../contracts/src/approved.ts';
import { operationMethod } from '../../contracts/src/method.ts';
import { OperationProblem } from './problem.ts';

export type OperationInput = {
  path: Record<string, unknown>;
  query: Record<string, unknown>;
  header: Record<string, unknown>;
  body?: unknown;
  browserCookie?: string;
  browserOrigin?: string;
  browserRequest?: Request;
  setBrowserSession?: (identifier: string, expiresAt: Date) => void;
};

export type OperationChannel = 'api' | 'mcp';

type Handler = (input: OperationInput, principal: Principal | null, channel: OperationChannel) => unknown | Promise<unknown>;

export function createOperations(contracts: ApprovedContracts) {
  const handlers = new Map<string, { method: ReturnType<typeof operationMethod>; handle: Handler }>();

  return {
    register(id: string, handle: Handler) {
      if (handlers.has(id)) throw new Error(`Operation ${id} is already mounted.`);
      handlers.set(id, { method: operationMethod(contracts, id), handle });
      return () => { handlers.delete(id); };
    },
    entries() { return handlers.entries(); },
    has(id: string) { return handlers.has(id); },
    contracts,
    async invoke(id: string, { readBody, ...input }: OperationInput & { readBody?: () => Promise<unknown> }, principal: Principal | null, channel: OperationChannel) {
      const entry = handlers.get(id);
      if (!entry) throw new OperationProblem(503, 'unavailable', 'This capability is unavailable.');
      const { method, handle } = entry;
      const policy = method.operation['x-policy'];
      if (!['public', 'browser_context'].includes(policy.actor)) {
        if (!principal) throw new OperationProblem(401, 'unauthenticated', 'Sign in or use an authorized grant.');
        if (!principal.capabilities.includes(policy.capability) ||
          (principal.kind === 'agent' && policy.actor !== 'human_or_scoped_agent') ||
          ((policy.actor === 'integration') !== (principal.kind === 'integration'))) {
          throw new OperationProblem(403, 'not_authorized', 'This capability is unavailable to the current participant.');
        }
      }
      for (const { location, validate } of method.parameterChecks) {
        if (!validate(input[location])) throw new OperationProblem(400, 'invalid_request', `Invalid ${location} parameters.`);
      }
      if (principal?.kind === 'human' && policy.actor !== 'browser_context' && policy.effect !== 'read' &&
        method.parameters.some((parameter) => parameter.in === 'header' && parameter.name.toLowerCase() === 'x-csrf-token')) {
        const csrf = input.header['X-CSRF-Token'];
        if (!principal.csrfToken || !validCsrf(principal.csrfToken, typeof csrf === 'string' ? csrf : null)) {
          throw new OperationProblem(403, 'not_authorized', 'The browser proof is invalid.');
        }
      }
      const body = readBody ? await readBody() : input.body;
      if ((method.requiredBody && body === undefined) ||
        (body !== undefined && method.validateBody && !method.validateBody(body))) {
        throw new OperationProblem(422, 'invalid_input', 'The submitted values are invalid.');
      }
      const scoped = principal?.grants ? { ...principal, operationCapability: policy.capability } : principal;
      const result = await handle({ ...input, body }, scoped, channel);
      if (method.validateResult && !method.validateResult(result)) {
        console.error('An operation returned a result outside its approved contract.', id, method.validateResult.errors);
        throw new OperationProblem(503, 'unavailable', 'This capability is unavailable.');
      }
      return { status: method.status, result };
    },
  };
}

export type Operations = ReturnType<typeof createOperations>;
