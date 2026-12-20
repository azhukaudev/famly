/** Shows the first validation or server error, if any. */
export function FieldError({ errors }: { errors: ReadonlyArray<unknown> }) {
  const first = errors.find(Boolean);
  if (!first) {
    return null;
  }
  const message =
    typeof first === "string"
      ? first
      : first instanceof Error
        ? first.message
        : typeof first === "object" && "message" in first && typeof first.message === "string"
          ? first.message
          : "Something went wrong.";
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
