type ProblemCode = 'invalid_request' | 'invalid_input' | 'unauthenticated' | 'not_authorized' | 'not_found' |
  'version_conflict' | 'transition_conflict' | 'idempotency_conflict' | 'rate_limited' | 'unavailable';

export class OperationProblem extends Error {
  constructor(status: number, code: ProblemCode, message: string, details?: { currentVersionId: string }, headers?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }

  readonly status: number;
  readonly code: ProblemCode;
  readonly details?: { currentVersionId: string };
  readonly headers?: Record<string, string>;

  toJSON() { return { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) }; }
}

export function unavailableRecord() {
  return new OperationProblem(404, 'not_found', 'The requested record is unavailable.');
}
