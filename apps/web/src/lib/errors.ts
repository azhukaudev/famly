/** A server error whose message is safe to show. Any other error is shown as a generic one. */
export class UserError extends Error {
  override name = "UserError";
}

/** What the browser gets of a server error. The real one stays behind, as it can hold SQL. */
export const shownError = (cause: unknown) =>
  new Error(
    cause instanceof UserError
      ? cause.message
      : "Something went wrong. Try again."
  );

/** True when a database write broke a foreign key, e.g. its row was deleted a moment before. */
export const isForeignKeyViolation = (cause: unknown) =>
  says(cause, "FOREIGN KEY constraint failed");

/** True when the database refused a period that shares a day with another one of the household. */
export const isPeriodOverlap = (cause: unknown) =>
  says(cause, "periods overlap");

const says = (cause: unknown, text: string) => {
  let current: unknown = cause;

  while (current instanceof Error) {
    if (current.message.includes(text)) {
      return true;
    }

    current = current.cause;
  }

  return false;
};

/** A machine's actor until its component provides the real one. */
export const notProvided = async () =>
  await Promise.reject(new Error("Not provided"));

/** For a failure that is shown or handled somewhere else. */
export const ignoreError = () => null;
