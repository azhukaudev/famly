import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";

import { ColorPicker, IconPicker } from "#/components/appearance-pickers.tsx";
import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { authClient } from "#/features/auth";
import { CATEGORY_COLORS, isCategoryColor, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import { membersQuery } from "#/features/family";

import { updateProfile } from "./api.ts";

const routeApi = getRouteApi("/_app/profile");

export function ProfilePage() {
  return (
    <section className="grid max-w-2xl gap-6">
      <h1 className="text-2xl font-semibold">Profile</h1>
      <ProfileCard />
      <PasswordCard />
    </section>
  );
}

/** Shows a check and "done" text on a button for a moment after success. */
function useFlash() {
  const [on, setOn] = useState(false);
  return {
    on,
    flash: () => {
      setOn(true);
      setTimeout(() => setOn(false), 1500);
    },
  };
}

type ProfileValues = { name: string; color: CategoryColor; icon: CategoryIcon };

function ProfileCard() {
  const { user } = routeApi.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const saved = useFlash();

  const mutation = useMutation({
    mutationFn: (data: ProfileValues) => updateProfile({ data }),
    onSuccess: async () => {
      // The header reads the user from the layout; spends and members show the avatar too.
      await Promise.all([
        router.invalidate(),
        refreshFamilyData(queryClient),
        queryClient.invalidateQueries(membersQuery),
      ]);
      saved.flash();
    },
  });

  const defaultValues: ProfileValues = {
    name: user.name,
    color: isCategoryColor(user.color) ? user.color : CATEGORY_COLORS[0],
    icon: isCategoryIcon(user.icon) ? user.icon : "smile",
  };

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync({ ...value, name: value.name.trim() }).catch(() => {});
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="name"
            validators={{
              onSubmit: ({ value }) => (value.trim() === "" ? "Enter your name" : undefined),
            }}
          >
            {(field) => (
              <div className="grid gap-2">
                <div className="flex items-end gap-4">
                  <form.Subscribe selector={(state) => state.values}>
                    {(values) => (
                      <CategoryIconBadge icon={values.icon} color={values.color} size="lg" />
                    )}
                  </form.Subscribe>
                  <div className="grid flex-1 gap-2">
                    <Label htmlFor="profile-name">Name</Label>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      maxLength={60}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </div>
                </div>
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <div className="grid gap-2">
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" value={user.email} disabled />
          </div>

          <form.Field name="color">
            {(field) => <ColorPicker value={field.state.value} onChange={field.handleChange} />}
          </form.Field>

          <form.Field name="icon">
            {(field) => <IconPicker value={field.state.value} onChange={field.handleChange} />}
          </form.Field>

          <FieldError errors={[mutation.error]} />

          <div className="flex justify-end">
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button type="submit" disabled={isSubmitting}>
                  {saved.on && <Check />}
                  {saved.on ? "Saved" : "Save"}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const MIN_PASSWORD = 8;

function PasswordCard() {
  const changed = useFlash();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { currentPassword: "", newPassword: "" },
    onSubmit: async ({ value, formApi }) => {
      setError(null);
      const result = await authClient.changePassword({
        currentPassword: value.currentPassword,
        newPassword: value.newPassword,
        revokeOtherSessions: true,
      });
      if (result.error) {
        setError(result.error.message ?? "Something went wrong. Try again.");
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
              onSubmit: ({ value }) => (value === "" ? "Enter your current password" : undefined),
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
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <form.Field
            name="newPassword"
            validators={{
              onSubmit: ({ value }) =>
                value.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters` : undefined,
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
                  onChange={(event) => field.handleChange(event.target.value)}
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
}
