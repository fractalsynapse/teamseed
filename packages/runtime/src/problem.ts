type ProblemCode = 'invalid_request' | 'invalid_input' | 'unauthenticated' | 'not_authorized' | 'not_found' |
  'version_conflict' | 'transition_conflict' | 'idempotency_conflict' | 'rate_limited' | 'unavailable';

export type PublicationReviewReason = 'projection_changed' | 'preview_expired' | 'review_required';
export type ChamberPolicyReference = { title: string; editionNumber: number; effectiveAt: string; path: string };
export type ChamberArchiveBlocker = {
  kind: 'active_holdings' | 'pending_invitations' | 'governing_policy' | 'future_policy';
  count: number; path?: string; policy?: ChamberPolicyReference;
};
export type AccountSignInChangeReason = 'code_incorrect' | 'code_expired' | 'provider_profile_changed' |
  'outcome_unconfirmed' | 'reauthentication_required' | 'delivery_unavailable';
type ProblemDetails = { nextPath?: string; currentVersionId?: string; currentRevision?: number; publicationReviewReason?: PublicationReviewReason;
  chamberArchiveBlockers?: ChamberArchiveBlocker[]; accountSignInChangeReason?: AccountSignInChangeReason };

export class OperationProblem extends Error {
  constructor(status: number, code: ProblemCode, message: string, details?: ProblemDetails, headers?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }

  readonly status: number;
  readonly code: ProblemCode;
  readonly details?: ProblemDetails;
  readonly headers?: Record<string, string>;

  toJSON() { return { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) }; }
}

export class ExpiredRecord extends OperationProblem {
  readonly recovery: object;

  constructor(recovery: object) {
    super(410, 'not_found', 'The record expired.', undefined, { 'Cache-Control': 'private, no-store' });
    this.recovery = recovery;
  }
}

export function unavailableRecord() {
  return new OperationProblem(404, 'not_found', 'The requested record is unavailable.');
}
