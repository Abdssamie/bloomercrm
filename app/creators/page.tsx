import { CreatorsView } from "@/components/creators/creators-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default function CreatorsPage() {
  return (
    <BaseLayout
      title="Creators"
      description="Creator roster and performance metrics"
    >
      <CreatorsView />
    </BaseLayout>
  );
}
