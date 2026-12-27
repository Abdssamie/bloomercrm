import { Suspense } from "react";
import { BaseLayout } from "@/components/layouts/base-layout";
import { SettingsView } from "@/components/settings/settings-view";
import { Skeleton } from "@/components/ui/skeleton";

function SettingsFallback() {
  return (
    <div className="space-y-4 px-4 lg:px-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-56 w-full" />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <BaseLayout
      title="Settings"
      description="Account, workspace, team access, and connected inboxes"
    >
      <Suspense fallback={<SettingsFallback />}>
        <SettingsView />
      </Suspense>
    </BaseLayout>
  );
}
