"use client";

import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { usePathname } from "next/navigation";
import type * as React from "react";
import { CopilotPanel } from "@/components/ai/copilot-drawer";
import { AppSidebar } from "@/components/app-sidebar";
import { WorkspaceAuthGate } from "@/components/crm/empty-state";
import { JudgeTourProvider } from "@/components/onboarding/judge-tour";
import { ProductTourProvider } from "@/components/onboarding/product-tour";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

interface BaseLayoutProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
}

export function BaseLayout({ children, title, description }: BaseLayoutProps) {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  if (!loading && !user) {
    return (
      <main className="bg-background flex min-h-svh items-center justify-center p-6">
        <WorkspaceAuthGate returnTo={pathname || "/dashboard"} />
      </main>
    );
  }

  return (
    <ProductTourProvider>
      <JudgeTourProvider>
        <SidebarProvider
          style={
            {
              "--sidebar-width": "16rem",
              "--sidebar-width-icon": "3rem",
              "--header-height": "calc(var(--spacing) * 14)",
            } as React.CSSProperties
          }
        >
          <AppSidebar variant="inset" collapsible="icon" side="left" />
          <SidebarInset className="min-w-0 overflow-x-clip transition-[margin,border-radius] duration-200 ease-linear group-has-data-[copilot=open]/sidebar-wrapper:md:my-0 group-has-data-[copilot=open]/sidebar-wrapper:md:mr-0 group-has-data-[copilot=open]/sidebar-wrapper:md:rounded-r-none">
            <SiteHeader />
            <div className="flex flex-1 flex-col">
              <div className="@container/main flex flex-1 flex-col gap-2">
                <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
                  {title ? (
                    <div className="px-4 lg:px-6">
                      <div className="flex flex-col gap-1">
                        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
                        {description ? (
                          <p className="text-muted-foreground text-sm">
                            {description}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  <div data-tour="page-content">{children}</div>
                </div>
              </div>
            </div>
          </SidebarInset>
          <CopilotPanel />
        </SidebarProvider>
      </JudgeTourProvider>
    </ProductTourProvider>
  );
}
