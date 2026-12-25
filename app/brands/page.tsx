import { BrandsView } from "@/components/brands/brands-view";
import { BaseLayout } from "@/components/layouts/base-layout";

export default function BrandsPage() {
  return (
    <BaseLayout title="Brands" description="Client accounts and prospects">
      <BrandsView />
    </BaseLayout>
  );
}
