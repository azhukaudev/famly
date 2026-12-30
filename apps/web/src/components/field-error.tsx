import { errorText } from "#/lib/errors.ts";

const isText = (value: unknown): value is string => typeof value === "string";

const hasMessage = (value: unknown): value is { message: unknown } =>
  typeof value === "object" && value !== null && "message" in value;

const messageOf = (error: { message: unknown }) =>
  error instanceof Error ? errorText(error) : error.message;

/** Shows the first validation or server error, if any. */
export const FieldError = ({ errors }: { errors: readonly unknown[] }) => {
  const first = errors.find(Boolean);

  if (first === undefined || first === null) {
    return null;
  }

  const message = hasMessage(first) ? messageOf(first) : first;

  return (
    <p role="alert" className="text-destructive text-sm">
      {isText(message) ? message : "Something went wrong."}
    </p>
  );
};
