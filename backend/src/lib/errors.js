export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
export const badRequest = (message, extra) => new HttpError(400, message, extra);
export const forbidden = (message = 'You do not have access to this.') => new HttpError(403, message);
export const notFound = (what = 'Record') => new HttpError(404, `${what} not found.`);
export const conflict = (message, extra) => new HttpError(409, message, extra);
