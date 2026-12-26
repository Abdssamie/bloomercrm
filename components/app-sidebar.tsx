"use client";

import {
  Building2,
  CheckSquare,
  FileText,
  Handshake,
  LayoutDashboard,
  Mail,
  Megaphone,
  Send,
  Settings,
  Users,
} from "lucide-react";
import type * as React from "react";
import { NavMain, type NavMainItem } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";

const NAV_GROUPS: { label: string; items: NavMainItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { title: "Overview", url: "/", icon: LayoutDashboard },
      { title: "Brands", url: "/brands", icon: Building2 },
      { title: "Campaigns", url: "/campaigns", icon: Megaphone },
      { title: "Creators", url: "/creators", icon: Users },
    ],
  },
  {
    label: "Operations",
    items: [
      { title: "Deals", url: "/deals", icon: Handshake },
      { title: "Contracts", url: "/contracts", icon: FileText },
      { title: "Tasks", url: "/tasks", icon: CheckSquare },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Templates", url: "/templates", icon: Mail },
      { title: "Email Drafts", url: "/templates?tab=drafts", icon: Send },
      { title: "Settings", url: "/settings", icon: Settings },
    ],
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <WorkspaceSwitcher />
      </SidebarHeader>
      <SidebarContent>
        {NAV_GROUPS.map((group) => (
          <NavMain key={group.label} label={group.label} items={group.items} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
