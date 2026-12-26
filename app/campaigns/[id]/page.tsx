import { CampaignDetailView } from "@/components/campaigns/campaign-detail-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <BaseLayout
      title="Campaign detail"
      description="Budget and margin rollups, linked deals, tasks, and brand shortlist portal"
    >
      <CampaignDetailView campaignId={id} />
    </BaseLayout>
  );
}
