"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckSquare,
  Compass,
  Database,
  FileWarning,
  FlaskConical,
  Handshake,
  Megaphone,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { WorkspaceAuthGate } from "@/components/crm/empty-state";
import { StatusBadge } from "@/components/crm/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { useProductTour } from "@/components/onboarding/product-tour";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import {
  formatDate,
  formatEnumLabel,
  formatMoney,
  formatNumber,
  getErrorMessage,
} from "@/lib/format";

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

interface DistributionEntry {
  key: string;
  count: number;
}

interface ChartDatum {
  key: string;
  label: string;
  count: number;
  fill: string;
}

function buildChartSeries(entries: DistributionEntry[]): {
  data: ChartDatum[];
  config: ChartConfig;
  total: number;
} {
  const data: ChartDatum[] = [];
  const config: ChartConfig = {
    count: {
      label: "Count",
    },
  };
  let total = 0;

  entries.forEach((entry, index) => {
    const color = CHART_COLORS[index % CHART_COLORS.length];
    const label = formatEnumLabel(entry.key);
    data.push({
      key: entry.key,
      label,
      count: entry.count,
      fill: color,
    });
    config[entry.key] = {
      label,
      color,
    };
    total += entry.count;
  });

  return { data, config, total };
}

function DonutDistributionCard({
  title,
  description,
  entries,
  totalLabel,
  emptyMessage,
}: {
  title: string;
  description: string;
  entries: DistributionEntry[];
  totalLabel: string;
  emptyMessage: string;
}) {
  const { data, config, total } = buildChartSeries(entries);

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="@container/donut flex flex-1 flex-col justify-center">
        {total === 0 ? (
          <div className="text-muted-foreground flex h-[220px] items-center justify-center rounded-md border border-dashed text-sm">
            {emptyMessage}
          </div>
        ) : (
          <div className="grid items-center gap-4 @sm/donut:grid-cols-[minmax(0,1fr)_160px]">
            <ChartContainer
              config={config}
              className="mx-auto aspect-square h-[196px] w-full max-w-[196px] min-w-0"
            >
              <PieChart>
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent hideLabel nameKey="key" />}
                />
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="key"
                  innerRadius="58%"
                  outerRadius="88%"
                  strokeWidth={2}
                >
                  {data.map((item) => (
                    <Cell key={item.key} fill={item.fill} />
                  ))}
                  <Label
                    content={({ viewBox }) => {
                      if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                        const cx = viewBox.cx ?? 0;
                        const cy = viewBox.cy ?? 0;
                        return (
                          <text
                            x={cx}
                            y={cy}
                            textAnchor="middle"
                            dominantBaseline="middle"
                          >
                            <tspan
                              x={cx}
                              y={cy - 4}
                              className="fill-foreground font-mono text-2xl font-semibold tabular-nums"
                            >
                              {total.toLocaleString()}
                            </tspan>
                            <tspan
                              x={cx}
                              y={cy + 16}
                              className="fill-muted-foreground text-xs"
                            >
                              {totalLabel}
                            </tspan>
                          </text>
                        );
                      }
                      return null;
                    }}
                  />
                </Pie>
              </PieChart>
            </ChartContainer>
            <ul className="space-y-2 text-xs">
              {data.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: item.fill }}
                    />
                    <span className="text-muted-foreground truncate">
                      {item.label}
                    </span>
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {item.count.toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BarDistributionCard({
  title,
  description,
  entries,
  emptyMessage,
}: {
  title: string;
  description: string;
  entries: DistributionEntry[];
  emptyMessage: string;
}) {
  const { data, config, total } = buildChartSeries(entries);

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-center">
        {total === 0 ? (
          <div className="text-muted-foreground flex h-[220px] items-center justify-center rounded-md border border-dashed text-sm">
            {emptyMessage}
          </div>
        ) : (
          <ChartContainer config={config} className="h-[220px] w-full aspect-auto">
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                interval={0}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={28}
              />
              <ChartTooltip
                cursor={false}
                content={<ChartTooltipContent hideLabel nameKey="key" />}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                {data.map((item) => (
                  <Cell key={item.key} fill={item.fill} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6 px-4 lg:px-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-36" />
            </CardHeader>
            <CardFooter>
              <Skeleton className="h-4 w-40" />
            </CardFooter>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 @lg/main:grid-cols-3 @4xl/main:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-16 w-full rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[300px] w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export function OverviewView() {
  const { isAuthenticated } = useConvexAuth();
  const {
    activeWorkspace,
    activeWorkspaceId,
    role,
    isLoading,
    setActiveWorkspaceId,
  } = useWorkspace();
  const { startTour } = useProductTour();
  const summary = useQuery(
    api.dashboard.getSummary,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );
  const createDemoWorkspace = useMutation(api.demoSandbox.createDemoWorkspace);
  const seedCurrentWorkspace = useMutation(api.demoSandbox.seedCurrentWorkspace);
  const [seeding, setSeeding] = useState(false);
  const [creatingDemo, setCreatingDemo] = useState(false);

  if (!isLoading && !isAuthenticated) {
    return <WorkspaceAuthGate returnTo="/" />;
  }

  if (isLoading || !activeWorkspaceId || summary === undefined) {
    return <OverviewSkeleton />;
  }

  const { kpis, distributions, currencyCode, recentDeals, upcomingTasks } =
    summary;

  const isWorkspaceEmpty =
    kpis.totalBrands === 0 &&
    kpis.totalCreators === 0 &&
    kpis.activeCampaigns === 0 &&
    kpis.totalDeals === 0 &&
    kpis.openTasks === 0;
  const canSeedCurrent = role === "owner" || role === "admin";

  const handleLoadSampleData = async () => {
    setSeeding(true);
    try {
      const result = await seedCurrentWorkspace({
        workspaceId: activeWorkspaceId,
      });
      toast.success("Sample agency data loaded", {
        action: {
          label: "Open shortlist portal",
          onClick: () => {
            window.open(result.portalPath, "_blank", "noopener,noreferrer");
          },
        },
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not load sample data"));
    } finally {
      setSeeding(false);
    }
  };

  const handleLaunchDemoSandbox = async () => {
    setCreatingDemo(true);
    try {
      const result = await createDemoWorkspace({});
      setActiveWorkspaceId(result.workspaceId);
      toast.success("Demo sandbox ready", {
        description: "Switched to Bloomshine Demo Agency with sample records.",
        action: {
          label: "Open shortlist portal",
          onClick: () => {
            window.open(result.portalPath, "_blank", "noopener,noreferrer");
          },
        },
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not launch demo sandbox"));
    } finally {
      setCreatingDemo(false);
    }
  };

  const secondaryStats = [
    {
      label: "Active Campaigns",
      value: kpis.activeCampaigns,
      href: "/campaigns",
      icon: Megaphone,
    },
    {
      label: "Brands",
      value: kpis.totalBrands,
      href: "/brands",
      icon: Building2,
    },
    {
      label: "Creators",
      value: kpis.totalCreators,
      href: "/creators",
      icon: Users,
    },
    {
      label: "Open Tasks",
      value: kpis.openTasks,
      href: "/tasks",
      icon: CheckSquare,
    },
    {
      label: "Overdue Invoices",
      value: kpis.overdueInvoices,
      href: "/deals",
      icon: FileWarning,
      highlightDestructive: kpis.overdueInvoices > 0,
    },
  ];

  return (
    <div className="@container/main space-y-6 px-4 pb-8 lg:px-6">
      {isWorkspaceEmpty ? (
        <Card data-tour="demo-banner" className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <FlaskConical
                className="text-primary size-4 shrink-0"
                aria-hidden="true"
              />
              <CardTitle className="text-base">Quick Start</CardTitle>
              <Badge variant="outline" className="text-[11px]">
                Empty workspace
              </Badge>
            </div>
            <CardDescription>
              Explore the full pipeline, live shortlist portal, and email
              templates with sample fictional records, or take a guided tour.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-wrap gap-2">
            {canSeedCurrent ? (
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={seeding || creatingDemo}
                onClick={() => void handleLoadSampleData()}
              >
                <Database className="size-4" aria-hidden="true" />
                {seeding ? "Loading sample data..." : "Load sample data"}
              </Button>
            ) : null}
            <Button
              type="button"
              variant={canSeedCurrent ? "outline" : "default"}
              size="sm"
              disabled={creatingDemo || seeding}
              onClick={() => void handleLaunchDemoSandbox()}
            >
              <FlaskConical className="size-4" aria-hidden="true" />
              {creatingDemo ? "Launching sandbox..." : "Launch demo sandbox"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={startTour}
            >
              <Compass className="size-4" aria-hidden="true" />
              Start product tour
            </Button>
          </CardFooter>
        </Card>
      ) : activeWorkspace?.isDemo ? (
        <div
          data-tour="demo-banner"
          className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Badge variant="secondary">Demo</Badge>
            <span className="text-muted-foreground truncate">
              You are viewing a sandbox workspace populated with sample agency
              data.
            </span>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/settings?tab=workspace">Manage or reset</Link>
          </Button>
        </div>
      ) : null}

      <div
        data-tour="overview-kpis"
        className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs @lg/main:grid-cols-2 @4xl/main:grid-cols-4"
      >
        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Pipeline Value</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {formatMoney(kpis.pipelineValue, currencyCode)}
            </CardTitle>
            <CardAction>
              <TrendingUp className="text-muted-foreground size-4" />
            </CardAction>
          </CardHeader>
          <CardFooter className="text-muted-foreground text-sm">
            Gross brand deal value
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Expected Margin</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {formatMoney(kpis.expectedMargin, currencyCode)}
            </CardTitle>
            <CardAction>
              <Wallet className="text-muted-foreground size-4" />
            </CardAction>
          </CardHeader>
          <CardFooter className="text-muted-foreground text-sm">
            Net agency margin across deals
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Overdue Revenue</CardDescription>
            <CardTitle
              className={`font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl ${
                kpis.overdueRevenue > 0 ? "text-destructive" : ""
              }`}
            >
              {formatMoney(kpis.overdueRevenue, currencyCode)}
            </CardTitle>
            <CardAction>
              <AlertCircle
                className={`size-4 ${
                  kpis.overdueRevenue > 0
                    ? "text-destructive"
                    : "text-muted-foreground"
                }`}
              />
            </CardAction>
          </CardHeader>
          <CardFooter className="text-muted-foreground text-sm">
            {kpis.overdueInvoices === 0
              ? "No overdue invoices"
              : `${kpis.overdueInvoices} overdue ${
                  kpis.overdueInvoices === 1 ? "invoice" : "invoices"
                }`}
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Total Deals</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {formatNumber(kpis.totalDeals)}
            </CardTitle>
            <CardAction>
              <Handshake className="text-muted-foreground size-4" />
            </CardAction>
          </CardHeader>
          <CardFooter className="text-muted-foreground text-sm">
            {kpis.openDeals.toLocaleString()} open{" "}
            {kpis.openDeals === 1 ? "deal" : "deals"}
          </CardFooter>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 @lg/main:grid-cols-3 @4xl/main:grid-cols-5">
        {secondaryStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="bg-card hover:bg-accent/50 flex items-center justify-between rounded-lg border px-4 py-3 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-muted-foreground truncate text-xs">
                  {stat.label}
                </p>
                <p
                  className={`font-mono text-xl font-semibold tabular-nums ${
                    stat.highlightDestructive ? "text-destructive" : ""
                  }`}
                >
                  {stat.value.toLocaleString()}
                </p>
              </div>
              <Icon
                className={`size-4 shrink-0 ${
                  stat.highlightDestructive
                    ? "text-destructive"
                    : "text-muted-foreground"
                }`}
              />
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 @3xl/main:grid-cols-2">
        <DonutDistributionCard
          title="Deal Workflow"
          description="Deals grouped by execution stage"
          entries={distributions.dealWorkflow}
          totalLabel="Deals"
          emptyMessage="No deal data yet."
        />
        <DonutDistributionCard
          title="Shortlist Approval"
          description="Creator shortlist approval states"
          entries={distributions.shortlistStatus}
          totalLabel="Shortlisted"
          emptyMessage="No shortlist data yet."
        />
        <BarDistributionCard
          title="Invoice Status"
          description="Deal billing lifecycle breakdown"
          entries={distributions.invoiceStatus}
          emptyMessage="No invoice data yet."
        />
        <BarDistributionCard
          title="Contract Status"
          description="Signature status across contracts"
          entries={distributions.contractStatus}
          emptyMessage="No contract data yet."
        />
      </div>

      <div className="grid grid-cols-1 gap-4 @3xl/main:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-base">Recent Deals</CardTitle>
              <CardDescription>
                Latest brand-creator deals in this workspace
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/deals">
                View all
                <ArrowUpRight className="ml-1 size-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentDeals.length === 0 ? (
              <div className="text-muted-foreground rounded-md border border-dashed px-4 py-8 text-center text-sm">
                No deals created yet.
              </div>
            ) : (
              <div className="divide-y">
                {recentDeals.map((deal) => (
                  <div
                    key={deal._id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium">{deal.name}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {deal.brandName} · {deal.campaignTitle} ·{" "}
                        {deal.creatorName}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-mono text-sm font-medium tabular-nums">
                        {formatMoney(deal.brandPrice, deal.currencyCode)}
                      </span>
                      <StatusBadge value={deal.workflowStatus} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-base">Upcoming Tasks</CardTitle>
              <CardDescription>
                Open follow-ups ordered by due date
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/tasks">
                View all
                <ArrowUpRight className="ml-1 size-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <div className="text-muted-foreground rounded-md border border-dashed px-4 py-8 text-center text-sm">
                No open tasks.
              </div>
            ) : (
              <div className="divide-y">
                {upcomingTasks.map((task) => (
                  <div
                    key={task._id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium">
                        {task.title}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {task.campaignTitle ? `${task.campaignTitle} · ` : ""}
                        Due {formatDate(task.dueDate)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline" className="font-normal">
                        {formatEnumLabel(task.priority)}
                      </Badge>
                      <StatusBadge value={task.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {summary.truncated ? (
        <p className="text-muted-foreground text-xs">
          Metrics reflect the latest 500 records per table.
        </p>
      ) : null}
    </div>
  );
}
