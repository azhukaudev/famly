import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";

import { AvatarCard } from "#/components/avatar-card.tsx";
import { CategoryIconBadge } from "#/components/category-label.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";

import { updateHousehold } from "./api.ts";
import { InviteCode } from "./invite-code.tsx";
import { membersQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/household");

export const HouseholdPage = () => {
  const { household, user } = routeApi.useRouteContext();
  const router = useRouter();
  const { data: members } = useSuspenseQuery(membersQuery);

  return (
    <section className="grid max-w-2xl gap-6">
      <h1 className="text-2xl font-semibold">Household</h1>

      <AvatarCard
        saved={household}
        fallbackIcon="house"
        emptyNameError="Enter a household name"
        locked={{ label: "Currency", value: household.currency }}
        onSave={async (data) => {
          const saved = await updateHousehold({ data });
          await router.invalidate();

          return saved;
        }}
      />

      <Card>
        <CardHeader>
          <CardTitle>Invite code</CardTitle>
        </CardHeader>
        <CardContent>
          <InviteCode code={household.inviteCode} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3">
            {members.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between gap-4"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <CategoryIconBadge icon={member.icon} color={member.color} />
                  {member.name}
                  {member.id === user.id && (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      (you)
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground truncate text-sm">
                  {member.email}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
};
