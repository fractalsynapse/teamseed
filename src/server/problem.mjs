export class Problem extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "TeamseedProblem";
    this.status = status;
    this.body = { code, message, ...(details ? { details } : {}) };
  }
}
export const missing = () => new Problem(404, "not_found", "This record is unavailable.");
export const unauthorized = () => new Problem(401, "unauthenticated", "Sign in to continue.");
export const forbidden = () => new Problem(403, "not_authorized", "You do not have access to this action.");
export const invalid = (message = "Check the request and try again.") => new Problem(400, "invalid_request", message);
export const unavailable = () => new Problem(503, "unavailable", "This capability is unavailable.");
