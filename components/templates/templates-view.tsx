"use client";

import { useConvexAuth } from "convex/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { WorkspaceAuthGate } from "@/components/crm/empty-state";
import { AiDraftsTab } from "@/components/templates/ai-drafts-tab";
import { ConnectedInboxesTab } from "@/components/templates/connected-inboxes-tab";
import { EmailTemplatesTab } from "@/components/templates/email-templates-tab";
import { PdfTemplatesTab } from "@/components/templates/pdf-templates-tab";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace } from "@/components/workspace-context";

type TemplatesTab = "email" | "drafts" | "documents" | "inboxes";

function parseTemplatesTab(value: string | null): TemplatesTab {
  if (value === "drafts" || value === "documents" || value === "inboxes") {
    return value;
  }
  return "email";
}

export function TemplatesView() {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { activeWorkspaceId, isLoading: isWorkspaceLoading } = useWorkspace();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = parseTemplatesTab(searchParams.get("tab"));

  const handleTabChange = (value: string) => {
    const nextTab = parseTemplatesTab(value);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", nextTab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (isAuthLoading || isWorkspaceLoading) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <WorkspaceAuthGate
        returnTo={`/templates?tab=${activeTab}`}
        description="Sign in with WorkOS AuthKit to manage email templates, document templates, and connected inboxes."
      />
    );
  }

  if (!activeWorkspaceId) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="px-4 lg:px-6">
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="email">Email templates</TabsTrigger>
          <TabsTrigger value="drafts">Drafts</TabsTrigger>
          <TabsTrigger value="documents">Document templates</TabsTrigger>
          <TabsTrigger value="inboxes">Connected inboxes</TabsTrigger>
        </TabsList>

        <TabsContent value="email">
          <EmailTemplatesTab workspaceId={activeWorkspaceId} />
        </TabsContent>

        <TabsContent value="drafts">
          <AiDraftsTab workspaceId={activeWorkspaceId} />
        </TabsContent>

        <TabsContent value="documents">
          <PdfTemplatesTab workspaceId={activeWorkspaceId} />
        </TabsContent>

        <TabsContent value="inboxes">
          <ConnectedInboxesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
