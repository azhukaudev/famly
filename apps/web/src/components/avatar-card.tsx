import { useMutation } from "@tanstack/react-query";
import { useMachine } from "@xstate/react";
import { Check } from "lucide-react";
import { useId } from "react";
import { fromPromise } from "xstate";

import { ColorPicker, IconPicker } from "#/components/appearance-pickers.tsx";
import { CategoryIconBadge } from "#/components/category-label.tsx";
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
  CATEGORY_COLORS,
  isCategoryColor,
  isCategoryIcon,
} from "#/lib/appearance.ts";
import type { CategoryIcon } from "#/lib/appearance.ts";

import { avatarCardMachine } from "./avatar-card.machine.ts";
import type { AvatarValues } from "./avatar-card.machine.ts";

interface SavedAvatar {
  name: string;
  color: string;
  icon: string;
}

/** Changes the name, color and icon of a person or a household. */
export const AvatarCard = ({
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
}) => {
  const nameId = useId();
  const lockedId = useId();

  const toValues = ({ name, color, icon }: SavedAvatar) => ({
    name,
    color: isCategoryColor(color) ? color : CATEGORY_COLORS[0],
    icon: isCategoryIcon(icon) ? icon : fallbackIcon,
  });

  const { mutateAsync } = useMutation({
    mutationFn: async (changes: Partial<AvatarValues>) => await onSave(changes),
  });

  const [state, send] = useMachine(
    avatarCardMachine.provide({
      actors: {
        save: fromPromise(
          async ({ input }) => await mutateAsync(input).then(toValues)
        ),
      },
    }),
    { input: toValues(saved) }
  );

  const { values, nameMissing, error } = state.context;
  const justSaved = state.matches({ ready: "saved" });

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
            send({ type: "submit" });
          }}
        >
          <div className="grid gap-2">
            <div className="flex items-end gap-4">
              <CategoryIconBadge
                icon={values.icon}
                color={values.color}
                size="lg"
              />
              <div className="grid flex-1 gap-2">
                <Label htmlFor={nameId}>Name</Label>
                <Input
                  id={nameId}
                  autoComplete={nameAutoComplete}
                  maxLength={60}
                  value={values.name}
                  onChange={(event) => {
                    send({
                      type: "change",
                      values: { name: event.target.value },
                    });
                  }}
                />
              </div>
            </div>
            <FieldError errors={[nameMissing && emptyNameError]} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor={lockedId}>{locked.label}</Label>
            <Input id={lockedId} value={locked.value} disabled />
          </div>

          <ColorPicker
            value={values.color}
            onChange={(color) => {
              send({ type: "change", values: { color } });
            }}
          />

          <IconPicker
            value={values.icon}
            onChange={(icon) => {
              send({ type: "change", values: { icon } });
            }}
          />

          <FieldError errors={[error]} />

          <div className="flex justify-end">
            <Button type="submit" disabled={state.matches("saving")}>
              {justSaved && <Check />}
              {justSaved ? "Saved" : "Save"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
