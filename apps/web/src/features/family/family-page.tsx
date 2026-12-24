import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";

import { ColorPicker, IconPicker } from "#/components/appearance-pickers.tsx";
import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { CATEGORY_COLORS, isCategoryColor, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";

import { InviteCode } from "./invite-code.tsx";
import { updateFamily } from "./api.ts";
import { membersQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/family");

export function FamilyPage() {
  const { family, user } = routeApi.useRouteContext();
  const { data: members } = useSuspenseQuery(membersQuery);

  return (
    <section className="grid max-w-2xl gap-6">
      <h1 className="text-2xl font-semibold">Family</h1>

      <ProfileCard />

      <Card>
        <CardHeader>
          <CardTitle>Invite code</CardTitle>
        </CardHeader>
        <CardContent>
          <InviteCode code={family.inviteCode} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3">
            {members.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 font-medium">
                  <CategoryIconBadge icon={member.icon} color={member.color} />
                  {member.name}
                  {member.id === user.id && (
                    <span className="font-normal text-muted-foreground"> (you)</span>
                  )}
                </span>
                <span className="truncate text-sm text-muted-foreground">{member.email}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}

type ProfileValues = { name: string; color: CategoryColor; icon: CategoryIcon };

function ProfileCard() {
  const { family } = routeApi.useRouteContext();
  const router = useRouter();
  const [saved, setSaved] = useState(false);

  const mutation = useMutation({
    mutationFn: (data: ProfileValues) => updateFamily({ data }),
    onSuccess: async () => {
      // Re-runs the layout's beforeLoad (header name and avatar).
      await router.invalidate();
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    },
  });

  const defaultValues: ProfileValues = {
    name: family.name,
    color: isCategoryColor(family.color) ? family.color : CATEGORY_COLORS[0],
    icon: isCategoryIcon(family.icon) ? family.icon : "house",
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
              onSubmit: ({ value }) => (value.trim() === "" ? "Enter a family name" : undefined),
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
                    <Label htmlFor="family-name">Name</Label>
                    <Input
                      id="family-name"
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
            <Label htmlFor="family-currency">Currency</Label>
            <Input id="family-currency" value={family.currency} disabled />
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
                  {saved && <Check />}
                  {saved ? "Saved" : "Save"}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
