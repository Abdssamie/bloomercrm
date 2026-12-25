import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function SettingsPage() {
  return (
    <BaseLayout
      title="Settings"
      description="Workspace members and authentication"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Settings</CardTitle>
            <CardDescription>
              Backed by convex/workspaces.ts and WorkOS AuthKit webhooks in
              convex/auth.ts.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No settings configured yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
