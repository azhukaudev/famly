import type { ComponentProps, ReactNode } from "react";

import { FieldError } from "#/components/field-error.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import { cleanAmountInput, toAmountInput } from "#/lib/money.ts";

/** The parts of a TanStack Form field with text in it that an input needs. */
interface StringField {
  name: string;
  state: { value: string; meta: { errors: readonly unknown[] } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
}

type TextFieldProps = {
  field: StringField;
  label: string;
  /** Changes what is typed before it's kept. */
  clean?: (value: string) => string;
} & Omit<ComponentProps<typeof Input>, "id" | "value" | "onBlur" | "onChange">;

/** A labeled input with its error. */
export const TextField = ({
  field,
  label,
  clean,
  ...inputProps
}: TextFieldProps) => (
  <div className="grid gap-2">
    <Label htmlFor={field.name}>{label}</Label>
    <Input
      {...inputProps}
      id={field.name}
      value={field.state.value}
      onBlur={field.handleBlur}
      onChange={(event) => {
        field.handleChange(clean?.(event.target.value) ?? event.target.value);
      }}
    />
    <FieldError errors={field.state.meta.errors} />
  </div>
);

export const AmountField = ({
  field,
  currency,
}: {
  field: StringField;
  currency: string;
}) => (
  <TextField
    field={field}
    label={`Amount (${currency})`}
    inputMode="decimal"
    autoComplete="off"
    placeholder={toAmountInput(0, currency)}
    clean={cleanAmountInput}
  />
);

export const NoteField = ({ field }: { field: StringField }) => (
  <div className="grid gap-2">
    <Label htmlFor={field.name}>Note</Label>
    <Textarea
      id={field.name}
      maxLength={200}
      rows={3}
      className="max-h-40"
      value={field.state.value}
      onBlur={field.handleBlur}
      onChange={(event) => {
        field.handleChange(event.target.value);
      }}
    />
  </div>
);

const NOTHING = "nothing";

/** A labeled select that starts with `nothing`, which is null outside of it. */
export const OptionalSelectField = ({
  field,
  label,
  nothing,
  options,
}: {
  field: {
    name: string;
    state: { value: string | null };
    handleChange: (value: string | null) => void;
  };
  label: string;
  nothing: ReactNode;
  options: { id: string; content: ReactNode }[];
}) => (
  <div className="grid gap-2">
    <Label htmlFor={field.name}>{label}</Label>
    <Select
      value={field.state.value ?? NOTHING}
      onValueChange={(value) => {
        field.handleChange(value === NOTHING ? null : value);
      }}
    >
      <SelectTrigger id={field.name} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NOTHING}>{nothing}</SelectItem>
        {options.map(({ id, content }) => (
          <SelectItem key={id} value={id}>
            {content}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);
