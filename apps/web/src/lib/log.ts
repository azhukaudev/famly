/**
 * Writes to Cloudflare's logs as JSON, so the fields can be searched. Never what people typed:
 * Drizzle puts the values of a failed query into its error.
 */
export function log(level: "warn" | "error", message: string, error?: unknown) {
  console[level](JSON.stringify({ message: withoutValues(message), error: describe(error) }));
}

type Described = { name: string; message: string; stack?: string; cause?: unknown };

function describe(error: unknown): Described | string | undefined {
  if (error === undefined) {
    return undefined;
  }
  if (!(error instanceof Error)) {
    return `Not an error: ${typeof error}`;
  }
  const message = withoutValues(error.message);
  return {
    name: error.name,
    message,
    // The stack repeats the message.
    stack: error.stack?.replace(error.message, () => message),
    cause: describe(error.cause),
  };
}

/** Drizzle's message is "Failed query: …", and then the values on a line that starts so. */
function withoutValues(text: string) {
  const start = text.indexOf("\nparams: ");
  return start === -1 ? text : text.slice(0, start);
}
