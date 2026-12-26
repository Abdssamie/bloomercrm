import { Suspense } from "react";
import { BrandPortalView } from "@/components/portal/brand-portal-view";
import { Skeleton } from "@/components/ui/skeleton";

function PortalLoadingFallback() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}

export default async function BrandPortalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<PortalLoadingFallback />}>
      <BrandPortalView slug={slug} />
    </Suspense>
  );
}
