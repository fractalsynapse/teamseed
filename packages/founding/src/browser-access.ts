import type { Pool } from 'pg';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { readFoundingProof, requireFoundingWrite } from './proof.ts';

export function foundingBrowserAccess(pool: Pool, workspaceId: string, origin: string) {
  async function browser(input: OperationInput) {
    const request = input.browserRequest;
    if (!request || request.headers.has('authorization')) {
      throw new OperationProblem(403, 'not_authorized', 'Setup requires the bundled browser sign-in.');
    }
    return { request, proof: await readFoundingProof(pool, workspaceId, request) };
  }
  async function write(input: OperationInput) {
    const { request, proof } = await browser(input);
    return requireFoundingWrite(proof, request, origin);
  }
  return { browser, write };
}
