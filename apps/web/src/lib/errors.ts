/** A server error whose message is safe to show. Any other error is shown as a generic one. */
export class UserError extends Error {
  override name = "UserError";
}

/** True when a database write broke a foreign key, e.g. its row was deleted a moment before. */
export function isForeignKeyViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if (current.message.includes("FOREIGN KEY constraint failed")) {
      return true;
    }
    current = current.cause;
  }
  return false;
}
