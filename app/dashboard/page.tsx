import { OverviewView } from "@/components/dashboard/overview-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default function DashboardPage() {
  return (
    <BaseLayout
      title="Overview"
      description="Influencer agency revenue operations workspace"
    >
      <OverviewView />
    </BaseLayout>
  );
}
