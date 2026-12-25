import { Suspense } from "react";
import { BaseLayout } from "@/components/layouts/base-layout";
import { TemplatesView } from "@/components/templates/templates-view";
import { Skeleton } from "@/components/ui/skeleton";

function TemplatesFallback() {
  return (
    <div className="space-y-4 px-4 lg:px-6">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function TemplatesPage() {
  return (
    <BaseLayout
      title="Templates"
      description="Email templates, invoice and contract templates, and connected inboxes"
    >
      <Suspense fallback={<TemplatesFallback />}>
        <TemplatesView />
      </Suspense>
    </BaseLayout>
  );
}
