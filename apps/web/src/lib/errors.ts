/** A server error whose message is safe to show. Any other error is shown as a generic one. */
export class UserError extends Error {
  override name = "UserError";
}
