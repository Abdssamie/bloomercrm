import { BaseLayout } from "@/components/layouts/base-layout";
import { TasksView } from "@/components/tasks/tasks-view";

export default function TasksPage() {
  return (
    <BaseLayout
      title="Tasks"
      description="Campaign and deal follow-up tasks"
    >
      <TasksView />
    </BaseLayout>
  );
}
