import { BaseLayout } from "@/components/layouts/base-layout";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const METRIC_CARDS = [
  {
    label: "Active Campaigns",
    value: "--",
    status: "Pending",
    footer: "Backed by convex/campaigns.ts",
  },
  {
    label: "Open Deals",
    value: "--",
    status: "Pending",
    footer: "Backed by convex/deals.ts",
  },
  {
    label: "Agency Margin",
    value: "--",
    status: "Pending",
    footer: "Computed server-side on deals",
  },
  {
    label: "Overdue Invoices",
    value: "--",
    status: "Pending",
    footer: "Audited daily via convex/crons.ts",
  },
];

export default function HomePage() {
  return (
    <BaseLayout
      title="Overview"
      description="Influencer agency revenue operations workspace"
    >
      <div className="@container/main space-y-6 px-4 lg:px-6">
        <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid gap-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4">
          {METRIC_CARDS.map((metric) => (
            <Card key={metric.label} className="@container/card">
              <CardHeader>
                <CardDescription>{metric.label}</CardDescription>
                <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                  {metric.value}
                </CardTitle>
                <CardAction>
                  <Badge variant="outline">{metric.status}</Badge>
                </CardAction>
              </CardHeader>
              <CardFooter className="flex-col items-start gap-1.5 text-sm">
                <div className="text-muted-foreground">{metric.footer}</div>
              </CardFooter>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Pipeline</CardTitle>
            <CardDescription>
              Connect your Convex deployment and WorkOS AuthKit environment
              variables to begin Phase 2.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            No records yet.
          </CardContent>
        </Card>
      </div>
    </BaseLayout>
  );
}
