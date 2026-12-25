import { BaseLayout } from "@/components/layouts/base-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function TasksPage() {
  return (
    <BaseLayout
      title="Tasks"
      description="Campaign and deal follow-up tasks"
    >
      <div className="px-4 lg:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Tasks</CardTitle>
            <CardDescription>
              Backed by convex/tasks.ts with status, priority, assignee,
              campaign, and deal linkage.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No tasks yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
