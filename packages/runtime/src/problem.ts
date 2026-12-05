type ProblemCode = 'invalid_request' | 'invalid_input' | 'unauthenticated' | 'not_authorized' | 'not_found' |
  'version_conflict' | 'transition_conflict' | 'idempotency_conflict' | 'rate_limited' | 'unavailable';

export class OperationProblem extends Error {
  constructor(readonlyStatus: number, problemCode: ProblemCode, message: string) {
    super(message);
    this.status = readonlyStatus;
    this.code = problemCode;
  }

  readonly status: number;
  readonly code: ProblemCode;

  toJSON() { return { code: this.code, message: this.message }; }
}

export function unavailableRecord() {
  return new OperationProblem(404, 'not_found', 'The requested record is unavailable.');
}
