import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarRange,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Receipt,
  Settings,
  Tags,
  UserRound,
  Wallet,
} from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { authClient } from "#/features/auth";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/spends", label: "Spends", icon: Receipt },
  { to: "/incomes", label: "Incomes", icon: Wallet },
  { to: "/categories", label: "Categories", icon: Tags },
  { to: "/periods", label: "Periods", icon: CalendarRange },
] as const;

export function AppHeader({
  family,
  user,
}: {
  family: { name: string; icon: string; color: string };
  user: { name: string; icon: string; color: string };
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-6">
        <Link
          to="/"
          className="-ml-2 flex items-center gap-2 rounded-md px-2 py-1 font-semibold hover:bg-accent"
        >
          <CategoryIconBadge icon={family.icon} color={family.color} />
          {family.name}
        </Link>
        <nav className="flex gap-1">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground data-[status=active]:bg-accent data-[status=active]:text-foreground"
            >
              <item.icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          ))}
        </nav>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="ml-auto">
              <CategoryIconBadge icon={user.icon} color={user.color} size="sm" />
              {user.name}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild>
              <Link to="/profile">
                <UserRound />
                Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/family">
                <Settings />
                Family
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                void authClient.signOut().then(async () => {
                  queryClient.clear();
                  await navigate({ to: "/sign-in" });
                });
              }}
            >
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
