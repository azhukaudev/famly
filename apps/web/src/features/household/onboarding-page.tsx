import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { ignoreError } from "#/lib/errors.ts";
import { currencyOptions } from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import { createHousehold, joinHousehold } from "./api.ts";

export const OnboardingPage = () => (
  <main className="flex min-h-dvh items-center justify-center p-6">
    <div className="grid w-full max-w-3xl gap-6 md:grid-cols-2">
      <CreateHouseholdCard />
      <JoinHouseholdCard />
    </div>
  </main>
);

const CURRENCIES = currencyOptions();

const CreateHouseholdCard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: { name: string; currency: string }) => {
      await createHousehold({ data });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
      await navigate({ to: "/" });
    },
  });

  const form = useForm({
    defaultValues: { name: "", currency: "EUR" },
    onSubmit: async ({ value }) => {
      await mutation
        .mutateAsync({ name: value.name.trim(), currency: value.currency })
        .catch(ignoreError);
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create a household</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="name"
            validators={{
              onSubmit: ({ value }) =>
                value.trim() === "" ? "Enter a household name" : undefined,
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="household-name">Household name</Label>
                <Input
                  id="household-name"
                  maxLength={60}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <form.Field name="currency">
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="household-currency">Currency</Label>
                <Select
                  value={field.state.value}
                  onValueChange={field.handleChange}
                >
                  <SelectTrigger id="household-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((option) => (
                      <SelectItem key={option.code} value={option.code}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </form.Field>

          <FieldError errors={[mutation.error]} />

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" disabled={isSubmitting}>
                Create household
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
};

const JoinHouseholdCard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (code: string) => {
      await joinHousehold({ data: { code } });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
      await navigate({ to: "/" });
    },
  });

  const form = useForm({
    defaultValues: { code: "" },
    onSubmit: async ({ value }) => {
      await mutation
        .mutateAsync(value.code.trim().toUpperCase())
        .catch(ignoreError);
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Join a household</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="code"
            validators={{
              onSubmit: ({ value }) =>
                /^[A-Za-z0-9]{8}$/u.test(value.trim())
                  ? undefined
                  : "Enter the 8-character code",
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="invite-code">Invite code</Label>
                <div className="font-mono [&_input]:uppercase">
                  <Input
                    id="invite-code"
                    autoComplete="off"
                    maxLength={8}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                  />
                </div>
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <FieldError errors={[mutation.error]} />

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" variant="outline" disabled={isSubmitting}>
                Join household
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
};
