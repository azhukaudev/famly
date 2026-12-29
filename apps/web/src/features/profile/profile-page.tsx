import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";

import { AvatarCard } from "#/components/avatar-card.tsx";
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
import { authClient, authError } from "#/features/auth";
import { membersQuery } from "#/features/household";
import { refreshHouseholdData } from "#/lib/queries.ts";
import { useFlash } from "#/lib/use-flash.ts";

import { updateProfile } from "./api.ts";

const routeApi = getRouteApi("/_app/profile");

export const ProfilePage = () => {
  const { user } = routeApi.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();

  return (
    <section className="grid max-w-2xl gap-6">
      <h1 className="text-2xl font-semibold">Profile</h1>
      <AvatarCard
        saved={user}
        fallbackIcon="smile"
        emptyNameError="Enter your name"
        nameAutoComplete="name"
        locked={{ label: "Email", value: user.email }}
        onSave={async (data) => {
          const saved = await updateProfile({ data });
          await Promise.all([
            router.invalidate(),
            refreshHouseholdData(queryClient),
            queryClient.invalidateQueries(membersQuery),
          ]);

          return saved;
        }}
      />
      <PasswordCard />
    </section>
  );
};

const MIN_PASSWORD = 8;

const PasswordCard = () => {
  const changed = useFlash();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { currentPassword: "", newPassword: "" },
    onSubmit: async ({ value, formApi }) => {
      setError(null);

      const failed = await authError(
        authClient.changePassword({
          currentPassword: value.currentPassword,
          newPassword: value.newPassword,
          revokeOtherSessions: true,
        })
      );

      if (failed !== null) {
        setError(failed);

        return;
      }

      formApi.reset();
      changed.flash();
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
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
            name="currentPassword"
            validators={{
              onSubmit: ({ value }) =>
                value === "" ? "Enter your current password" : undefined,
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="current-password">Current password</Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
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

          <form.Field
            name="newPassword"
            validators={{
              onSubmit: ({ value }) =>
                value.length < MIN_PASSWORD
                  ? `Use at least ${MIN_PASSWORD} characters`
                  : undefined,
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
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

          <FieldError errors={[error]} />

          <div className="flex justify-end">
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button type="submit" variant="outline" disabled={isSubmitting}>
                  {changed.on && <Check />}
                  {changed.on ? "Password changed" : "Change password"}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
