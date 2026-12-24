import type { ComponentProps } from "react";

import { FieldError } from "#/components/field-error.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import { cleanAmountInput, toAmountInput } from "#/lib/money.ts";

/** The parts of a TanStack Form field with text in it that an input needs. */
type StringField = {
  name: string;
  state: { value: string; meta: { errors: ReadonlyArray<unknown> } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
};

type TextFieldProps = {
  field: StringField;
  label: string;
  /** Changes what is typed before it's kept. */
  clean?: (value: string) => string;
} & Omit<ComponentProps<typeof Input>, "id" | "value" | "onBlur" | "onChange">;

/** A labeled input with its error. */
export function TextField({
  field,
  label,
  clean = (value) => value,
  ...inputProps
}: TextFieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={field.name}>{label}</Label>
      <Input
        {...inputProps}
        id={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(clean(event.target.value))}
      />
      <FieldError errors={field.state.meta.errors} />
    </div>
  );
}

export function AmountField({ field, currency }: { field: StringField; currency: string }) {
  return (
    <TextField
      field={field}
      label={`Amount (${currency})`}
      inputMode="decimal"
      autoComplete="off"
      placeholder={toAmountInput(0, currency)}
      clean={(value) => cleanAmountInput(value, currency)}
    />
  );
}

export function NoteField({ field }: { field: StringField }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={field.name}>Note</Label>
      <Textarea
        id={field.name}
        maxLength={200}
        rows={3}
        className="max-h-40"
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
      />
    </div>
  );
}
