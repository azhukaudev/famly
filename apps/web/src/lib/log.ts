/**
 * Writes to Cloudflare's logs as JSON, so the fields can be searched. Never what people typed:
 * Drizzle puts the values of a failed query into its error.
 */
export const log = (
  level: "warn" | "error",
  message: string,
  cause?: unknown
) => {
  console[level](
    JSON.stringify({ message: withoutValues(message), error: describe(cause) })
  );
};

interface Described {
  name: string;
  message: string;
  stack?: string;
  cause?: unknown;
}

const describe = (cause: unknown): Described | string | undefined => {
  if (cause === undefined) {
    return undefined;
  }

  if (!(cause instanceof Error)) {
    return `Not an error: ${Object.prototype.toString.call(cause)}`;
  }

  const message = withoutValues(cause.message);

  return {
    message,
    name: cause.name,
    stack: cause.stack?.replace(cause.message, () => message),
    cause: describe(cause.cause),
  };
};

const withoutValues = (text: string) => {
  const start = text.indexOf("\nparams: ");

  return start === -1 ? text : text.slice(0, start);
};
