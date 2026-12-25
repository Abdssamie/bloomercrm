import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function CampaignsPage() {
  return (
    <BaseLayout
      title="Campaigns"
      description="Brand campaign briefs and budgets"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Campaigns</CardTitle>
            <CardDescription>
              Backed by convex/campaigns.ts with brand linkage, status indexes,
              and full-text search.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No campaigns yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
