import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function TemplatesPage() {
  return (
    <BaseLayout
      title="Templates"
      description="Outreach email templates"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Templates</CardTitle>
            <CardDescription>
              Backed by convex/emailTemplates.ts scoped by workspace and
              audience.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No templates yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
