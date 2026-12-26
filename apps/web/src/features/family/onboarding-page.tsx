import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { currencyOptions } from "#/lib/money.ts";

import { createFamily, joinFamily } from "./api.ts";

export function OnboardingPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="grid w-full max-w-3xl gap-6 md:grid-cols-2">
        <CreateFamilyCard />
        <JoinFamilyCard />
      </div>
    </main>
  );
}

const CURRENCIES = currencyOptions();

function CreateFamilyCard() {
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: (data: { name: string; currency: string }) => createFamily({ data }),
    onSuccess: () => navigate({ to: "/" }),
  });

  const form = useForm({
    defaultValues: { name: "", currency: "EUR" },
    onSubmit: async ({ value }) => {
      await mutation
        .mutateAsync({ name: value.name.trim(), currency: value.currency })
        .catch(() => {});
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create a family</CardTitle>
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
              onSubmit: ({ value }) => (value.trim() === "" ? "Enter a family name" : undefined),
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="family-name">Family name</Label>
                <Input
                  id="family-name"
                  maxLength={60}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <form.Field name="currency">
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="family-currency">Currency</Label>
                <Select value={field.state.value} onValueChange={field.handleChange}>
                  <SelectTrigger id="family-currency" className="w-full">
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
                Create family
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}

function JoinFamilyCard() {
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: (code: string) => joinFamily({ data: { code } }),
    onSuccess: () => navigate({ to: "/" }),
  });

  const form = useForm({
    defaultValues: { code: "" },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value.code.trim().toUpperCase()).catch(() => {});
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Join a family</CardTitle>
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
                /^[A-Za-z0-9]{8}$/.test(value.trim()) ? undefined : "Enter the 8-character code",
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="invite-code">Invite code</Label>
                <Input
                  id="invite-code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={8}
                  className="font-mono uppercase"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <FieldError errors={[mutation.error]} />

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" variant="outline" disabled={isSubmitting}>
                Join family
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}
