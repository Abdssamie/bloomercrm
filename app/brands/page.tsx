import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function BrandsPage() {
  return (
    <BaseLayout title="Brands" description="Client accounts and prospects">
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Brands</CardTitle>
            <CardDescription>
              Backed by convex/brands.ts with paginated listing, status filters,
              and full-text search.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No brands yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
