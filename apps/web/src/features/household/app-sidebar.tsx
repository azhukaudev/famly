import { useQueryClient } from "@tanstack/react-query";
import { Link, useMatchRoute, useNavigate } from "@tanstack/react-router";
import {
  CalendarRange,
  ChartLine,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Receipt,
  ReceiptText,
  Settings,
  Tags,
  UserRound,
  Wallet,
} from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "#/components/ui/sidebar.tsx";
import { authClient } from "#/features/auth";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/analytics", label: "Analytics", icon: ChartLine },
  { to: "/spends", label: "Spends", icon: Receipt },
  { to: "/incomes", label: "Incomes", icon: Wallet },
  { to: "/bills", label: "Bills", icon: ReceiptText },
  { to: "/categories", label: "Categories", icon: Tags },
  { to: "/periods", label: "Periods", icon: CalendarRange },
] as const;

interface Avatar {
  name: string;
  icon: string;
  color: string;
}

/** Household name on top, page links in the middle, the user's menu at the bottom. */
export const AppSidebar = ({
  household,
  user,
}: {
  household: Avatar;
  user: Avatar;
}) => {
  const { isMobile, setOpenMobile } = useSidebar();
  const matchRoute = useMatchRoute();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const closeOnMobile = () => {
    setOpenMobile(false);
  };

  const signOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/sign-in" });
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip={household.name} asChild>
              <Link to="/" onClick={closeOnMobile}>
                <CategoryIconBadge
                  icon={household.icon}
                  color={household.color}
                  size="nav"
                />
                <span className="font-semibold">{household.name}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {NAV.map((item) => (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton
                  tooltip={item.label}
                  isActive={Boolean(
                    matchRoute({ to: item.to, fuzzy: item.to !== "/" })
                  )}
                  asChild
                >
                  <Link to={item.to} onClick={closeOnMobile}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg">
                  <CategoryIconBadge
                    icon={user.icon}
                    color={user.color}
                    size="nav"
                  />
                  <span className="truncate font-medium">{user.name}</span>
                  <ChevronsUpDown className="ml-auto" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side={isMobile ? "bottom" : "right"}
                align="end"
              >
                <DropdownMenuItem asChild>
                  <Link to="/profile" onClick={closeOnMobile}>
                    <UserRound />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/household" onClick={closeOnMobile}>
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
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
