import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ContractsPage() {
  return (
    <BaseLayout
      title="Contracts"
      description="Agreements and document storage"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Contracts</CardTitle>
            <CardDescription>
              Backed by convex/contracts.ts and convex/files.ts using Convex
              file storage.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No contracts yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
