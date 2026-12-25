import { CampaignsView } from "@/components/campaigns/campaigns-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default function CampaignsPage() {
  return (
    <BaseLayout
      title="Campaigns"
      description="Brand campaign briefs and budgets"
    >
      <CampaignsView />
    </BaseLayout>
  );
}
