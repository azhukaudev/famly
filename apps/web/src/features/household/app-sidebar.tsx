import { Link, useMatchRoute } from "@tanstack/react-router";
import {
  CalendarRange,
  ChartLine,
  LayoutDashboard,
  Receipt,
  ReceiptText,
  Tags,
  Wallet,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "#/components/ui/sidebar.tsx";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/analytics", label: "Analytics", icon: ChartLine },
  { to: "/spends", label: "Spends", icon: Receipt },
  { to: "/incomes", label: "Incomes", icon: Wallet },
  { to: "/bills", label: "Bills", icon: ReceiptText },
  { to: "/categories", label: "Categories", icon: Tags },
  { to: "/periods", label: "Periods", icon: CalendarRange },
] as const;

/** The app's name on top, page links below. */
export const AppSidebar = () => {
  const { setOpenMobile } = useSidebar();
  const matchRoute = useMatchRoute();

  const closeOnMobile = () => {
    setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Famly" asChild>
              <Link to="/" onClick={closeOnMobile}>
                <img src="/favicon.svg" alt="" className="size-8" />
                <span className="text-base font-semibold">Famly</span>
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
                    <span className="text-base">{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
};
