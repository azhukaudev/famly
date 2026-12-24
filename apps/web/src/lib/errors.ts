/** A server error whose message is safe to show. Any other error is shown as a generic one. */
export class UserError extends Error {
  override name = "UserError";
}

/** True when a database write broke a foreign key, e.g. its row was deleted a moment before. */
export function isForeignKeyViolation(error: unknown): boolean {
  return says(error, "FOREIGN KEY constraint failed");
}

/** True when the database refused a period that shares a day with another one of the family. */
export function isPeriodOverlap(error: unknown): boolean {
  // The message of the triggers on the period table.
  return says(error, "periods overlap");
}

/** Drizzle wraps D1 errors, so look through the whole cause chain. */
function says(error: unknown, text: string): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if (current.message.includes(text)) {
      return true;
    }
    current = current.cause;
  }
  return false;
}
