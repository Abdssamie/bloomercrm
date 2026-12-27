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
import { Fragment } from "react";
import { NavMain, type NavMainItem } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";

const NAV_GROUPS: { label: string; items: NavMainItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { title: "Overview", url: "/dashboard", icon: LayoutDashboard },
      {
        title: "Brands",
        url: "/brands",
        icon: Building2,
        dataTour: "nav-brands",
      },
      {
        title: "Campaigns",
        url: "/campaigns",
        icon: Megaphone,
        dataTour: "nav-campaigns",
      },
      {
        title: "Creators",
        url: "/creators",
        icon: Users,
        dataTour: "nav-creators",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      { title: "Deals", url: "/deals", icon: Handshake, dataTour: "nav-deals" },
      {
        title: "Contracts",
        url: "/contracts",
        icon: FileText,
        dataTour: "nav-contracts",
      },
      {
        title: "Tasks",
        url: "/tasks",
        icon: CheckSquare,
        dataTour: "nav-tasks",
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        title: "Templates",
        url: "/templates",
        icon: Mail,
        dataTour: "nav-templates",
      },
      {
        title: "Email Drafts",
        url: "/templates?tab=drafts",
        icon: Send,
        dataTour: "nav-drafts",
      },
      {
        title: "Settings",
        url: "/settings",
        icon: Settings,
        dataTour: "nav-settings",
      },
    ],
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <WorkspaceSwitcher />
      </SidebarHeader>
      <SidebarContent data-tour="sidebar-nav">
        {NAV_GROUPS.map((group, index) => (
          <Fragment key={group.label}>
            {index > 0 ? (
              <SidebarSeparator className="hidden group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:my-1 group-data-[collapsible=icon]:block group-data-[collapsible=icon]:w-5" />
            ) : null}
            <NavMain label={group.label} items={group.items} />
          </Fragment>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
