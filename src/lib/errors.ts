/** Typed application error that route handlers translate into JSON responses. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (msg: string, details?: Record<string, unknown>) =>
  new AppError(400, "bad_request", msg, details);
export const unauthorized = (msg = "Please sign in to continue.") => new AppError(401, "unauthorized", msg);
export const forbidden = (msg = "You don't have permission to do that.") => new AppError(403, "forbidden", msg);
// Deliberately identical for "doesn't exist" and "not shared with you" so ids can't be probed.
export const notFound = (msg = "Document not found or you don't have access.") => new AppError(404, "not_found", msg);
export const conflict = (msg: string, details?: Record<string, unknown>) => new AppError(409, "conflict", msg, details);
export const tooLarge = (msg: string) => new AppError(413, "too_large", msg);
export const unsupported = (msg: string) => new AppError(415, "unsupported_type", msg);
