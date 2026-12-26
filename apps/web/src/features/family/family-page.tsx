import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";

import { AvatarCard } from "#/components/avatar-card.tsx";
import { CategoryIconBadge } from "#/components/category-label.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";

import { InviteCode } from "./invite-code.tsx";
import { updateFamily } from "./api.ts";
import { membersQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/family");

export function FamilyPage() {
  const { family, user } = routeApi.useRouteContext();
  const router = useRouter();
  const { data: members } = useSuspenseQuery(membersQuery);

  return (
    <section className="grid max-w-2xl grid-cols-1 gap-6">
      <h1 className="text-2xl font-semibold">Family</h1>

      <AvatarCard
        saved={family}
        fallbackIcon="house"
        emptyNameError="Enter a family name"
        locked={{ label: "Currency", value: family.currency }}
        onSave={async (data) => {
          await updateFamily({ data });
          // Re-runs the layout's beforeLoad (header name and avatar).
          await router.invalidate();
        }}
      />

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
          <ul className="grid grid-cols-1 gap-3">
            {members.map((member) => (
              <li
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
              >
                <span className="inline-flex min-w-0 items-center gap-2 font-medium wrap-anywhere">
                  <CategoryIconBadge icon={member.icon} color={member.color} />
                  {member.name}
                  {member.id === user.id && (
                    <span className="shrink-0 font-normal text-muted-foreground"> (you)</span>
                  )}
                </span>
                <span className="min-w-0 truncate text-sm text-muted-foreground">
                  {member.email}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
