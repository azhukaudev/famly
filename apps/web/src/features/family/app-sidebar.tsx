import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useMatchRoute, useNavigate } from "@tanstack/react-router";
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
import { useEffect } from "react";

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

type Avatar = { name: string; icon: string; color: string };

/** Family name on top, page links in the middle, the user's menu at the bottom. */
export function AppSidebar({ family, user }: { family: Avatar; user: Avatar }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const matchRoute = useMatchRoute();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // On phones the sidebar is a sheet over the page; close it once a page is picked.
  const closeOnMobile = () => setOpenMobile(false);
  // Going back leaves the page too, or only changes its filter.
  const page = useLocation({ select: (location) => location.href });
  useEffect(() => setOpenMobile(false), [page, setOpenMobile]);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip={family.name} asChild>
              <Link to="/" onClick={closeOnMobile}>
                <CategoryIconBadge icon={family.icon} color={family.color} size="nav" />
                <span className="font-semibold">{family.name}</span>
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
                  isActive={Boolean(matchRoute({ to: item.to, fuzzy: item.to !== "/" }))}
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
                  <CategoryIconBadge icon={user.icon} color={user.color} size="nav" />
                  <span className="truncate font-medium">{user.name}</span>
                  <ChevronsUpDown className="ml-auto" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? "bottom" : "right"} align="end">
                <DropdownMenuItem asChild>
                  <Link to="/profile" onClick={closeOnMobile}>
                    <UserRound />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/family" onClick={closeOnMobile}>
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
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
