import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useId, useState } from "react";

import { ColorPicker, IconPicker } from "#/components/appearance-pickers.tsx";
import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { CATEGORY_COLORS, isCategoryColor, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";
import { useFlash } from "#/lib/use-flash.ts";

type AvatarValues = { name: string; color: CategoryColor; icon: CategoryIcon };
type SavedAvatar = { name: string; color: string; icon: string };

/** Changes the name, color and icon of a person or a family. */
export function AvatarCard({
  saved,
  fallbackIcon,
  emptyNameError,
  nameAutoComplete,
  locked,
  onSave,
}: {
  saved: SavedAvatar;
  fallbackIcon: CategoryIcon;
  emptyNameError: string;
  nameAutoComplete?: string;
  /** Something that is shown here, but can't be changed. */
  locked: { label: string; value: string };
  /** Gets only what was changed, as someone else may have changed the rest. Returns all of it. */
  onSave: (changes: Partial<AvatarValues>) => Promise<SavedAvatar>;
}) {
  const lockedId = useId();
  const { on: justSaved, flash } = useFlash();
  const mutation = useMutation({ mutationFn: onSave });

  const toValues = ({ name, color, icon }: SavedAvatar): AvatarValues => ({
    name,
    color: isCategoryColor(color) ? color : CATEGORY_COLORS[0],
    icon: isCategoryIcon(icon) ? icon : fallbackIcon,
  });
  const [initial] = useState(() => toValues(saved));
  // What is saved, so what differs from it was changed here. After a save that failed, its part is
  // unknown, as it may have been saved with only the answer lost.
  const [known, setKnown] = useState<Partial<AvatarValues>>(initial);

  const form = useForm({
    defaultValues: initial,
    onSubmit: async ({ value, formApi }) => {
      const name = value.name.trim();
      const changes = {
        ...(name !== known.name && { name }),
        ...(value.color !== known.color && { color: value.color }),
        ...(value.icon !== known.icon && { icon: value.icon }),
      };
      // Also without changes: someone else may have made some, and "Saved" has to be true.
      const fresh = await mutation.mutateAsync(changes).then(toValues, () => null);
      if (!fresh) {
        setKnown({
          name: changes.name === undefined ? known.name : undefined,
          color: changes.color === undefined ? known.color : undefined,
          icon: changes.icon === undefined ? known.icon : undefined,
        });
        return;
      }
      setKnown(fresh);
      // Not over something that was changed again during the save.
      const now = formApi.state.values;
      formApi.setFieldValue("name", now.name === value.name ? fresh.name : now.name);
      formApi.setFieldValue("color", now.color === value.color ? fresh.color : now.color);
      formApi.setFieldValue("icon", now.icon === value.icon ? fresh.icon : now.icon);
      flash();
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
              onSubmit: ({ value }) => (value.trim() === "" ? emptyNameError : undefined),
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
                    <Label htmlFor={field.name}>Name</Label>
                    <Input
                      id={field.name}
                      autoComplete={nameAutoComplete}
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
            <Label htmlFor={lockedId}>{locked.label}</Label>
            <Input id={lockedId} value={locked.value} disabled />
          </div>

          <form.Field name="color">
            {(field) => <ColorPicker value={field.state.value} onChange={field.handleChange} />}
          </form.Field>

          <form.Field name="icon">
            {(field) => <IconPicker value={field.state.value} onChange={field.handleChange} />}
          </form.Field>

          <FieldError errors={[mutation.error]} />

          <div className="flex justify-end">
            <Button type="submit" disabled={mutation.isPending}>
              {justSaved && <Check />}
              {justSaved ? "Saved" : "Save"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
