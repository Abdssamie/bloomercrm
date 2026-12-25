import { DealsView } from "@/components/deals/deals-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default function DealsPage() {
  return (
    <BaseLayout
      title="Deals"
      description="Pricing, margins, workflow, and invoicing"
    >
      <DealsView />
    </BaseLayout>
  );
}
