"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Copy,
  ExternalLink,
  Globe,
  Handshake,
  Link2,
  Loader2,
  MessageSquare,
  PowerOff,
  RefreshCw,
  Signal,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { WorkspaceAuthGate } from "@/components/crm/empty-state";
import { StatusBadge } from "@/components/crm/status-badge";
import { Frame, FramePanel } from "@/components/reui/frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type {
  DealWorkflowStatus,
  ShortlistStatus,
  TaskPriority,
  TaskStatus,
} from "@/convex/lib/validators";
import {
  DEAL_WORKFLOW_STATUSES,
  formatDate,
  formatEnumLabel,
  formatMoney,
  formatNumber,
  getErrorMessage,
  safeExternalUrl,
  SHORTLIST_STATUSES,
  TASK_STATUSES,
} from "@/lib/format";

function PriorityIndicator({ priority }: { priority: TaskPriority }) {
  const Icon =
    priority === "urgent"
      ? Signal
      : priority === "high"
        ? SignalHigh
        : priority === "normal"
          ? SignalMedium
          : SignalLow;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
          <Icon className="size-3.5" />
          <span>{formatEnumLabel(priority)}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>Priority: {formatEnumLabel(priority)}</TooltipContent>
    </Tooltip>
  );
}

function subscribeOrigin() {
  return () => {};
}

function getClientOrigin(): string {
  return window.location.origin;
}

function getServerOrigin(): string {
  return "";
}

export function CampaignDetailView({ campaignId }: { campaignId: string }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { activeWorkspaceId, isLoading: isWorkspaceLoading } = useWorkspace();
  const origin = useSyncExternalStore(
    subscribeOrigin,
    getClientOrigin,
    getServerOrigin,
  );

  const enablePortal = useMutation(api.campaigns.enablePortal);
  const disablePortal = useMutation(api.campaigns.disablePortal);
  const rotatePortalToken = useMutation(api.campaigns.rotatePortalToken);
  const updateDeal = useMutation(api.deals.update);
  const updateWorkflowStatus = useMutation(api.deals.updateWorkflowStatus);
  const updateTask = useMutation(api.tasks.update);

  const [portalBusy, setPortalBusy] = useState<
    "enable" | "disable" | "rotate" | null
  >(null);
  const [updatingDealId, setUpdatingDealId] = useState<Id<"deals"> | null>(
    null,
  );
  const [updatingTaskId, setUpdatingTaskId] = useState<Id<"tasks"> | null>(
    null,
  );

  const typedCampaignId = campaignId as Id<"campaigns">;

  const detail = useQuery(
    api.campaigns.getDetail,
    isAuthenticated && activeWorkspaceId
      ? {
          workspaceId: activeWorkspaceId,
          campaignId: typedCampaignId,
        }
      : "skip",
  );

  if (!isAuthLoading && !isAuthenticated) {
    return <WorkspaceAuthGate returnTo={`/campaigns/${campaignId}`} />;
  }

  if (
    isAuthLoading ||
    isWorkspaceLoading ||
    !activeWorkspaceId ||
    detail === undefined
  ) {
    return (
      <div className="space-y-4 px-4 pb-8 lg:px-6">
        <Skeleton className="h-8 w-44" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const { campaign, brand, deals, tasks, rollups, truncated } = detail;
  const currency = campaign.currencyCode;
  const briefUrl = safeExternalUrl(campaign.briefUrl);
  const portalEnabled = Boolean(
    campaign.portalEnabled && campaign.portalSlug && campaign.portalToken,
  );
  const portalRelativeUrl =
    campaign.portalSlug && campaign.portalToken
      ? `/portal/${encodeURIComponent(campaign.portalSlug)}?token=${encodeURIComponent(campaign.portalToken)}`
      : null;
  const portalDisplayUrl = portalRelativeUrl
    ? origin
      ? `${origin}${portalRelativeUrl}`
      : portalRelativeUrl
    : null;

  const utilizationBarWidth = Math.min(Math.max(rollups.budgetUtilizationPct, 0), 100);
  const isOverBudget =
    rollups.remainingBudget !== undefined && rollups.remainingBudget < 0;

  const handleEnablePortal = async () => {
    setPortalBusy("enable");
    try {
      await enablePortal({
        workspaceId: activeWorkspaceId,
        campaignId: campaign._id,
      });
      toast.success("Brand shortlist portal enabled.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not enable shortlist portal."));
    } finally {
      setPortalBusy(null);
    }
  };

  const handleDisablePortal = async () => {
    setPortalBusy("disable");
    try {
      await disablePortal({
        workspaceId: activeWorkspaceId,
        campaignId: campaign._id,
      });
      toast.success("Brand shortlist portal disabled. Existing links are now revoked.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not disable shortlist portal."));
    } finally {
      setPortalBusy(null);
    }
  };

  const handleRotatePortal = async () => {
    setPortalBusy("rotate");
    try {
      await rotatePortalToken({
        workspaceId: activeWorkspaceId,
        campaignId: campaign._id,
      });
      toast.success("Portal link rotated. Previous link is no longer valid.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not rotate portal link."));
    } finally {
      setPortalBusy(null);
    }
  };

  const handleCopyPortalUrl = async () => {
    if (!portalRelativeUrl) {
      return;
    }
    const absoluteUrl = `${window.location.origin}${portalRelativeUrl}`;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      toast.success("Portal link copied to clipboard.");
    } catch {
      toast.error("Could not copy portal link.");
    }
  };

  const handleShortlistChange = async (
    dealId: Id<"deals">,
    shortlistStatus: ShortlistStatus,
  ) => {
    setUpdatingDealId(dealId);
    try {
      await updateDeal({
        workspaceId: activeWorkspaceId,
        dealId,
        shortlistStatus,
      });
      toast.success(`Shortlist updated to ${formatEnumLabel(shortlistStatus)}.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update shortlist status."));
    } finally {
      setUpdatingDealId(null);
    }
  };

  const handleWorkflowChange = async (
    dealId: Id<"deals">,
    workflowStatus: DealWorkflowStatus,
  ) => {
    setUpdatingDealId(dealId);
    try {
      await updateWorkflowStatus({
        workspaceId: activeWorkspaceId,
        dealId,
        workflowStatus,
      });
      toast.success(`Workflow updated to ${formatEnumLabel(workflowStatus)}.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update workflow status."));
    } finally {
      setUpdatingDealId(null);
    }
  };

  const handleTaskStatusChange = async (
    taskId: Id<"tasks">,
    status: TaskStatus,
  ) => {
    setUpdatingTaskId(taskId);
    try {
      await updateTask({
        workspaceId: activeWorkspaceId,
        taskId,
        status,
      });
      toast.success(`Task marked ${formatEnumLabel(status).toLowerCase()}.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update task status."));
    } finally {
      setUpdatingTaskId(null);
    }
  };

  return (
    <TooltipProvider>
      <div className="space-y-6 px-4 pb-10 lg:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="-ml-2 h-7 px-2 text-xs text-muted-foreground"
            >
              <Link href="/campaigns">
                <ArrowLeft className="size-3.5" />
                Back to campaigns
              </Link>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight">
                {campaign.title}
              </h2>
              <StatusBadge value={campaign.status} />
              {portalEnabled ? (
                <Badge variant="outline" className="gap-1 font-normal">
                  <Globe className="size-3 text-primary" />
                  Portal live
                </Badge>
              ) : null}
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {brand ? (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="size-3.5" />
                  <Link
                    href="/brands"
                    className="hover:text-foreground underline-offset-4 hover:underline"
                  >
                    {brand.name}
                  </Link>
                </span>
              ) : null}
              {campaign.startDate || campaign.endDate ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" />
                  {formatDate(campaign.startDate)} – {formatDate(campaign.endDate)}
                </span>
              ) : null}
              {briefUrl ? (
                <a
                  href={briefUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                >
                  Open campaign brief
                  <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
            {campaign.objective ? (
              <p className="text-muted-foreground max-w-3xl pt-1 text-sm">
                {campaign.objective}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/deals">
                <Handshake className="size-4" />
                Manage deals
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/tasks">
                <CheckSquare className="size-4" />
                Manage tasks
              </Link>
            </Button>
          </div>
        </div>

        {truncated ? (
          <div className="bg-muted/50 text-muted-foreground flex items-center gap-2 rounded-lg border px-3 py-2 text-xs">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Rollups are calculated from the most recent 200 deals and 100
              tasks linked to this campaign.
            </span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Frame spacing="sm">
            <FramePanel className="space-y-2">
              <div className="text-muted-foreground text-xs font-medium">
                Budget vs. Committed
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums">
                {formatMoney(rollups.committedBrandPrice, currency)}
              </div>
              <div className="text-muted-foreground flex items-center justify-between text-xs tabular-nums">
                <span>
                  Budget: {formatMoney(rollups.totalBudget, currency)}
                </span>
                <span>{rollups.budgetUtilizationPct}%</span>
              </div>
              <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
                <div
                  className={
                    isOverBudget
                      ? "bg-destructive h-full transition-all"
                      : "bg-primary h-full transition-all"
                  }
                  style={{ width: `${utilizationBarWidth}%` }}
                />
              </div>
              <div className="text-xs tabular-nums">
                <span className="text-muted-foreground">Remaining: </span>
                <span
                  className={
                    isOverBudget
                      ? "text-destructive font-mono font-medium"
                      : "font-mono font-medium"
                  }
                >
                  {formatMoney(rollups.remainingBudget, currency)}
                </span>
              </div>
            </FramePanel>
          </Frame>

          <Frame spacing="sm">
            <FramePanel className="space-y-2">
              <div className="text-muted-foreground text-xs font-medium">
                Projected Agency Margin
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums">
                {formatMoney(rollups.projectedAgencyMargin, currency)}
              </div>
              <div className="text-muted-foreground text-xs tabular-nums">
                Paid margin:{" "}
                <span className="text-foreground font-mono font-medium">
                  {formatMoney(rollups.paidAgencyMargin, currency)}
                </span>
              </div>
              <div className="text-muted-foreground text-[11px]">
                Excludes rejected shortlist proposals.
              </div>
            </FramePanel>
          </Frame>

          <Frame spacing="sm">
            <FramePanel className="space-y-2">
              <div className="text-muted-foreground text-xs font-medium">
                Overdue Invoices
              </div>
              <div
                className={
                  rollups.overdueInvoiceTotal > 0
                    ? "text-destructive font-mono text-xl font-semibold tabular-nums"
                    : "font-mono text-xl font-semibold tabular-nums"
                }
              >
                {formatMoney(rollups.overdueInvoiceTotal, currency)}
              </div>
              <div className="text-muted-foreground text-xs">
                {rollups.totalDeals} linked{" "}
                {rollups.totalDeals === 1 ? "deal" : "deals"} ·{" "}
                {rollups.openTasks} open{" "}
                {rollups.openTasks === 1 ? "task" : "tasks"}
              </div>
            </FramePanel>
          </Frame>

          <Frame spacing="sm">
            <FramePanel className="space-y-2">
              <div className="text-muted-foreground text-xs font-medium">
                Shortlist Status
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="bg-muted/50 rounded-md p-1.5">
                  <div className="font-mono text-base font-semibold tabular-nums">
                    {rollups.shortlistCounts.proposed}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    Proposed
                  </div>
                </div>
                <div className="bg-muted/50 rounded-md p-1.5">
                  <div className="font-mono text-base font-semibold tabular-nums">
                    {rollups.shortlistCounts.brand_approved}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    Approved
                  </div>
                </div>
                <div className="bg-muted/50 rounded-md p-1.5">
                  <div className="font-mono text-base font-semibold tabular-nums">
                    {rollups.shortlistCounts.rejected}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    Rejected
                  </div>
                </div>
              </div>
            </FramePanel>
          </Frame>
        </div>

        <Frame spacing="sm" data-tour="campaign-portal-card">
          <FramePanel className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Link2 className="text-muted-foreground size-4" />
                  <h3 className="text-sm font-semibold">
                    Brand Shortlist Portal
                  </h3>
                  <Badge variant={portalEnabled ? "default" : "secondary"}>
                    {portalEnabled ? "Enabled" : "Disabled"}
                  </Badge>
                </div>
                <p className="text-muted-foreground text-xs">
                  Share a token-protected shortlist link with the brand team.
                  Creator payouts, agency margin, and internal notes are
                  strictly excluded from the public view.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!portalEnabled ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={portalBusy !== null}
                    onClick={() => void handleEnablePortal()}
                  >
                    {portalBusy === "enable" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Globe className="size-4" />
                    )}
                    Enable portal link
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyPortalUrl()}
                    >
                      <Copy className="size-3.5" />
                      Copy link
                    </Button>
                    {portalRelativeUrl ? (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={portalRelativeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open portal
                          <ExternalLink className="size-3.5" />
                        </Link>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={portalBusy !== null}
                      onClick={() => void handleRotatePortal()}
                    >
                      {portalBusy === "rotate" ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="size-3.5" />
                      )}
                      Rotate link
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={portalBusy !== null}
                      onClick={() => void handleDisablePortal()}
                    >
                      {portalBusy === "disable" ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <PowerOff className="size-3.5" />
                      )}
                      Disable
                    </Button>
                  </>
                )}
              </div>
            </div>

            {portalEnabled && portalDisplayUrl ? (
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={portalDisplayUrl}
                  aria-label="Shareable brand shortlist portal URL"
                  className="font-mono text-xs"
                />
              </div>
            ) : null}
          </FramePanel>
        </Frame>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Linked Deals</h3>
              <p className="text-muted-foreground text-xs">
                Update shortlist decisions and workflow stages inline. Brand
                portal updates appear here in real time.
              </p>
            </div>
            <Badge variant="outline" className="font-mono tabular-nums">
              {deals.length}
            </Badge>
          </div>

          {deals.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
              No deals linked to this campaign yet.{" "}
              <Link
                href="/deals"
                className="text-foreground underline underline-offset-4"
              >
                Create a deal
              </Link>{" "}
              to build the creator shortlist.
            </div>
          ) : (
            <div className="rounded-lg border bg-card">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Deal</TableHead>
                      <TableHead>Creator</TableHead>
                      <TableHead>Shortlist</TableHead>
                      <TableHead>Workflow</TableHead>
                      <TableHead className="text-right">
                        Brand / Margin
                      </TableHead>
                      <TableHead>Invoice</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deals.map((deal) => (
                      <TableRow key={deal._id}>
                        <TableCell className="min-w-[190px] align-top">
                          <Link
                            href="/deals"
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {deal.name}
                          </Link>
                          {deal.deliverablesSummary ? (
                            <div className="text-muted-foreground line-clamp-1 max-w-[240px] text-xs">
                              {deal.deliverablesSummary}
                            </div>
                          ) : null}
                          {deal.brandFeedback ? (
                            <div className="bg-muted/60 mt-1.5 flex items-start gap-1.5 rounded border px-2 py-1 text-xs">
                              <MessageSquare className="text-muted-foreground mt-0.5 size-3 shrink-0" />
                              <span className="line-clamp-2">
                                {deal.brandFeedback}
                              </span>
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="min-w-[150px] align-top">
                          <div className="text-sm font-medium">
                            {deal.creator?.displayName ?? "—"}
                          </div>
                          {deal.creator ? (
                            <div className="text-muted-foreground text-xs">
                              {formatEnumLabel(deal.creator.platform)} ·{" "}
                              {formatNumber(deal.creator.followers)} followers
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="min-w-[155px] align-top">
                          <Select
                            value={deal.shortlistStatus}
                            disabled={updatingDealId === deal._id}
                            onValueChange={(value) =>
                              void handleShortlistChange(
                                deal._id,
                                value as ShortlistStatus,
                              )
                            }
                          >
                            <SelectTrigger
                              className="h-8 w-[145px] text-xs"
                              aria-label={`Shortlist status for ${deal.name}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {SHORTLIST_STATUSES.map((status) => (
                                <SelectItem key={status} value={status}>
                                  {formatEnumLabel(status)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="min-w-[165px] align-top">
                          <Select
                            value={deal.workflowStatus}
                            disabled={updatingDealId === deal._id}
                            onValueChange={(value) =>
                              void handleWorkflowChange(
                                deal._id,
                                value as DealWorkflowStatus,
                              )
                            }
                          >
                            <SelectTrigger
                              className="h-8 w-[155px] text-xs"
                              aria-label={`Workflow status for ${deal.name}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {DEAL_WORKFLOW_STATUSES.map((status) => (
                                <SelectItem key={status} value={status}>
                                  {formatEnumLabel(status)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="min-w-[140px] text-right align-top font-mono text-xs tabular-nums">
                          <div className="text-sm font-medium">
                            {formatMoney(deal.brandPrice, currency)}
                          </div>
                          <div className="text-muted-foreground">
                            Margin: {formatMoney(deal.agencyMargin, currency)}
                          </div>
                        </TableCell>
                        <TableCell className="align-top">
                          <StatusBadge value={deal.invoiceStatus} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Linked Tasks</h3>
              <p className="text-muted-foreground text-xs">
                Operational action items associated with this campaign.
              </p>
            </div>
            <Badge variant="outline" className="font-mono tabular-nums">
              {tasks.length}
            </Badge>
          </div>

          {tasks.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
              No tasks linked to this campaign yet.
            </div>
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Assignee</TableHead>
                    <TableHead>Due date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((task) => (
                    <TableRow key={task._id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {task.status === "done" ? (
                            <CheckCircle2 className="text-primary size-4 shrink-0" />
                          ) : null}
                          <span
                            className={
                              task.status === "done"
                                ? "text-muted-foreground line-through"
                                : undefined
                            }
                          >
                            {task.title}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="w-[155px]">
                        <Select
                          value={task.status}
                          disabled={updatingTaskId === task._id}
                          onValueChange={(value) =>
                            void handleTaskStatusChange(
                              task._id,
                              value as TaskStatus,
                            )
                          }
                        >
                          <SelectTrigger
                            className="h-8 w-[140px] text-xs"
                            aria-label={`Status for ${task.title}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TASK_STATUSES.map((status) => (
                              <SelectItem key={status} value={status}>
                                {formatEnumLabel(status)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <PriorityIndicator priority={task.priority} />
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {task.assignee?.name ?? "Unassigned"}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {formatDate(task.dueDate)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>
    </TooltipProvider>
  );
}
