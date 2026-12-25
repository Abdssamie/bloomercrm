import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function CreatorsPage() {
  return (
    <BaseLayout
      title="Creators"
      description="Creator roster and performance metrics"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Creators</CardTitle>
            <CardDescription>
              Backed by convex/creators.ts with platform/status indexes and
              full-text search.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No creators yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
