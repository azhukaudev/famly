import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ChevronsUpDown,
  LogOut,
  Plus,
  Settings,
  UserRound,
} from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { SidebarTrigger } from "#/components/ui/sidebar.tsx";
import { authClient } from "#/features/auth";
import { ignoreError } from "#/lib/errors.ts";

import { openHousehold } from "./api.ts";
import { useOpening } from "./use-opening.ts";

interface Avatar {
  id: string;
  name: string;
  icon: string;
  color: string;
}

const openNextTime = async (id: string) =>
  await openHousehold({ data: { id } }).catch(ignoreError);

const HouseholdMenu = ({
  household,
  households,
}: {
  household: Avatar;
  households: Avatar[];
}) => {
  const mutation = useOpening(async (id: string) => {
    await openHousehold({ data: { id } });
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Household ${household.name}`}
          className="min-w-0 shrink"
        >
          <CategoryIconBadge
            icon={household.icon}
            color={household.color}
            size="sm"
          />
          <span className="truncate">{household.name}</span>
          <ChevronsUpDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-xs">
        <DropdownMenuRadioGroup value={household.id}>
          {households.map((item) => (
            <DropdownMenuRadioItem
              key={item.id}
              value={item.id}
              disabled={mutation.isPending || mutation.isSuccess}
              onSelect={(event) => {
                if (item.id === household.id) {
                  void openNextTime(item.id);

                  return;
                }

                event.preventDefault();
                mutation.mutate(item.id);
              }}
            >
              <CategoryIconBadge
                icon={item.icon}
                color={item.color}
                size="sm"
              />
              <span className="truncate">{item.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {mutation.error && (
          <div className="px-2 py-1.5">
            <FieldError errors={[mutation.error]} />
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/add-household">
            <Plus />
            Add household
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const UserMenu = ({ user }: { user: Avatar }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const signOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/sign-in" });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={user.name}
          className="focus-visible:ring-ring/50 ml-auto rounded-full outline-none focus-visible:ring-3"
        >
          <CategoryIconBadge icon={user.icon} color={user.color} size="nav" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to="/profile">
            <UserRound />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/household">
            <Settings />
            Household
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            void signOut();
          }}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** The top of every page: the household on the left, the user's menu on the right. */
export const AppHeader = ({
  household,
  households,
  user,
}: {
  household: Avatar;
  households: Avatar[];
  user: Avatar;
}) => (
  <header className="bg-background/70 sticky top-0 z-10 flex h-16 items-center gap-2 px-4 backdrop-blur-md">
    <SidebarTrigger className="-ml-1" />
    <HouseholdMenu household={household} households={households} />
    <UserMenu user={user} />
  </header>
);
