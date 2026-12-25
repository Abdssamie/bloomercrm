import { ContractsView } from "@/components/contracts/contracts-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default function ContractsPage() {
  return (
    <BaseLayout
      title="Contracts"
      description="Agreements and document storage"
    >
      <ContractsView />
    </BaseLayout>
  );
}
