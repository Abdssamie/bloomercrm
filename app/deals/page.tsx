import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DealsPage() {
  return (
    <BaseLayout
      title="Deals"
      description="Pricing, margins, workflow, and invoicing"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Deals</CardTitle>
            <CardDescription>
              Backed by convex/deals.ts with server-computed margins, workflow
              status, and invoice tracking.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No deals yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
