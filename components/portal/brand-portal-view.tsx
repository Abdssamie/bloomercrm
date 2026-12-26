"use client";

import { useMutation, useQuery } from "convex/react";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  MessageSquare,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/crm/status-badge";
import { Frame, FramePanel } from "@/components/reui/frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  formatDate,
  formatEnumLabel,
  formatMoney,
  formatNumber,
  formatPercent,
  getErrorMessage,
  safeExternalUrl,
} from "@/lib/format";

interface DecisionDraft {
  dealId: Id<"deals">;
  dealName: string;
  creatorName: string;
  decision: "brand_approved" | "rejected";
  feedback: string;
}

export function BrandPortalView({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const submitDecision = useMutation(api.portal.submitDecision);

  const [decisionDraft, setDecisionDraft] = useState<DecisionDraft | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  const portalData = useQuery(
    api.portal.getBySlug,
    slug && token ? { slug, token } : "skip",
  );

  const handleConfirmDecision = async () => {
    if (!decisionDraft || !token) {
      return;
    }
    setSubmitting(true);
    try {
      await submitDecision({
        slug,
        token,
        dealId: decisionDraft.dealId,
        decision: decisionDraft.decision,
        feedback: decisionDraft.feedback.trim() || undefined,
      });
      toast.success(
        decisionDraft.decision === "brand_approved"
          ? `Approved ${decisionDraft.creatorName}.`
          : `Marked ${decisionDraft.creatorName} as rejected.`,
      );
      setDecisionDraft(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not submit your decision."));
    } finally {
      setSubmitting(false);
    }
  };

  if (!token || (portalData !== undefined && !portalData.ok)) {
    return (
      <div className="bg-background text-foreground flex min-h-screen items-center justify-center px-4 py-12">
        <Frame className="w-full max-w-md">
          <FramePanel className="space-y-4 p-6 text-center">
            <div className="bg-muted mx-auto flex size-12 items-center justify-center rounded-full">
              <Lock className="text-muted-foreground size-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold">
                Shortlist portal unavailable
              </h1>
              <p className="text-muted-foreground text-sm">
                This shareable link is invalid, has been disabled, or was
                rotated by your agency team. Request an updated portal URL to
                review the shortlist.
              </p>
            </div>
          </FramePanel>
        </Frame>
      </div>
    );
  }

  if (portalData === undefined) {
    return (
      <div className="bg-background text-foreground min-h-screen">
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
          <Skeleton className="h-32 w-full rounded-xl" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  const { agencyName, campaign, brand, deals } = portalData;
  const briefUrl = safeExternalUrl(campaign.briefUrl);
  const brandWebsite = safeExternalUrl(brand?.website);

  const approvedCount = deals.filter(
    (d) => d.shortlistStatus === "brand_approved",
  ).length;
  const pendingCount = deals.filter(
    (d) => d.shortlistStatus === "proposed",
  ).length;
  const rejectedCount = deals.filter(
    (d) => d.shortlistStatus === "rejected",
  ).length;
  const approvedInvestment = deals.reduce((sum, deal) => {
    if (deal.shortlistStatus === "brand_approved") {
      return sum + (deal.brandPrice ?? 0);
    }
    return sum;
  }, 0);

  return (
    <div className="bg-background text-foreground min-h-screen">
      <header className="border-b bg-card/60">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <ShieldCheck className="size-4 text-primary" />
              <span>{agencyName}</span>
              <span>·</span>
              <span>Client Shortlist Portal</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge value={campaign.status} />
              {briefUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a
                    href={briefUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <FileText className="size-3.5" />
                    Campaign brief
                    <ExternalLink className="size-3" />
                  </a>
                </Button>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                {campaign.title}
              </h1>
              {brand ? (
                <span className="text-muted-foreground text-sm">
                  for{" "}
                  {brandWebsite ? (
                    <a
                      href={brandWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                    >
                      {brand.name}
                      <ExternalLink className="size-3" />
                    </a>
                  ) : (
                    <span className="text-foreground font-medium">
                      {brand.name}
                    </span>
                  )}
                </span>
              ) : null}
            </div>

            {campaign.objective ? (
              <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
                {campaign.objective}
              </p>
            ) : null}

            {campaign.startDate || campaign.endDate ? (
              <div className="text-muted-foreground flex items-center gap-1.5 pt-1 text-xs">
                <Calendar className="size-3.5" />
                <span>
                  Schedule: {formatDate(campaign.startDate)} –{" "}
                  {formatDate(campaign.endDate)}
                </span>
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 pt-2 sm:grid-cols-4">
            <Frame spacing="sm">
              <FramePanel className="space-y-0.5">
                <div className="text-muted-foreground text-xs">Shortlisted</div>
                <div className="font-mono text-xl font-semibold tabular-nums">
                  {deals.length}
                </div>
              </FramePanel>
            </Frame>
            <Frame spacing="sm">
              <FramePanel className="space-y-0.5">
                <div className="text-muted-foreground text-xs">Approved</div>
                <div className="font-mono text-xl font-semibold tabular-nums">
                  {approvedCount}
                </div>
              </FramePanel>
            </Frame>
            <Frame spacing="sm">
              <FramePanel className="space-y-0.5">
                <div className="text-muted-foreground text-xs">
                  Awaiting review
                </div>
                <div className="font-mono text-xl font-semibold tabular-nums">
                  {pendingCount}
                </div>
              </FramePanel>
            </Frame>
            <Frame spacing="sm">
              <FramePanel className="space-y-0.5">
                <div className="text-muted-foreground text-xs">
                  Approved investment
                </div>
                <div className="font-mono text-xl font-semibold tabular-nums">
                  {formatMoney(approvedInvestment, campaign.currencyCode)}
                </div>
                {rejectedCount > 0 ? (
                  <div className="text-muted-foreground text-[11px]">
                    {rejectedCount} declined
                  </div>
                ) : null}
              </FramePanel>
            </Frame>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Creator Shortlist</h2>
            <p className="text-muted-foreground text-xs">
              Review metrics, deliverables, and brand pricing. Approvals sync to
              your agency team immediately.
            </p>
          </div>
        </div>

        {deals.length === 0 ? (
          <Frame>
            <FramePanel className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <Users className="text-muted-foreground size-8" />
              <p className="text-sm font-medium">No creators shortlisted yet</p>
              <p className="text-muted-foreground max-w-sm text-xs">
                Your agency team has not added creator proposals to this
                campaign yet. Check back shortly.
              </p>
            </FramePanel>
          </Frame>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {deals.map((deal) => {
              const creatorName =
                deal.creator?.displayName ?? "Assigned creator";
              const profileUrl = safeExternalUrl(deal.creator?.profileUrl);
              const mediaKitUrl = safeExternalUrl(deal.creator?.mediaKitUrl);

              return (
                <Frame key={deal.dealId} spacing="sm">
                  <FramePanel className="flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-base font-semibold">
                              {creatorName}
                            </h3>
                            {deal.creator?.platform ? (
                              <Badge variant="secondary" className="text-xs">
                                {formatEnumLabel(deal.creator.platform)}
                              </Badge>
                            ) : null}
                            {deal.creator?.country ? (
                              <Badge variant="outline" className="text-xs">
                                <Globe className="mr-1 size-3" />
                                {deal.creator.country}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-muted-foreground text-xs font-medium">
                            {deal.name}
                          </p>
                        </div>
                        <StatusBadge value={deal.shortlistStatus} />
                      </div>

                      {deal.creator && deal.creator.categories.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {deal.creator.categories.map((category) => (
                            <Badge
                              key={category}
                              variant="outline"
                              className="text-[11px] font-normal"
                            >
                              {formatEnumLabel(category)}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      <div className="bg-muted/40 grid grid-cols-2 gap-2 rounded-lg border p-2.5 sm:grid-cols-4">
                        <div>
                          <div className="text-muted-foreground text-[11px]">
                            Followers
                          </div>
                          <div className="font-mono text-sm font-semibold tabular-nums">
                            {formatNumber(deal.creator?.followers)}
                          </div>
                        </div>
                        <div>
                          <div className="text-muted-foreground text-[11px]">
                            Avg views
                          </div>
                          <div className="font-mono text-sm font-semibold tabular-nums">
                            {formatNumber(deal.creator?.averageViews)}
                          </div>
                        </div>
                        <div>
                          <div className="text-muted-foreground text-[11px]">
                            Engagement
                          </div>
                          <div className="font-mono text-sm font-semibold tabular-nums">
                            {formatPercent(deal.creator?.engagementRate)}
                          </div>
                        </div>
                        <div>
                          <div className="text-muted-foreground text-[11px]">
                            Est. CPM
                          </div>
                          <div className="font-mono text-sm font-semibold tabular-nums">
                            {formatMoney(
                              deal.creator?.cpm,
                              campaign.currencyCode,
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b pb-2">
                          <span className="text-muted-foreground">
                            Brand investment
                          </span>
                          <span className="font-mono text-sm font-semibold tabular-nums">
                            {formatMoney(
                              deal.brandPrice,
                              campaign.currencyCode,
                            )}
                          </span>
                        </div>

                        {deal.deliverablesSummary ? (
                          <div>
                            <div className="text-muted-foreground font-medium">
                              Deliverables
                            </div>
                            <p className="mt-0.5 leading-relaxed">
                              {deal.deliverablesSummary}
                            </p>
                          </div>
                        ) : null}

                        {deal.timelines ? (
                          <div>
                            <div className="text-muted-foreground font-medium">
                              Timeline
                            </div>
                            <p className="mt-0.5">{deal.timelines}</p>
                          </div>
                        ) : null}

                        {deal.usageRights ? (
                          <div>
                            <div className="text-muted-foreground font-medium">
                              Usage rights
                            </div>
                            <p className="mt-0.5">{deal.usageRights}</p>
                          </div>
                        ) : null}

                        {deal.brandFeedback ? (
                          <div className="bg-muted/50 rounded-md border p-2.5">
                            <div className="text-muted-foreground flex items-center gap-1 font-medium">
                              <MessageSquare className="size-3" />
                              Your feedback
                            </div>
                            <p className="mt-1 whitespace-pre-wrap">
                              {deal.brandFeedback}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {profileUrl || mediaKitUrl ? (
                        <div className="flex flex-wrap gap-3 text-xs">
                          {profileUrl ? (
                            <a
                              href={profileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                            >
                              View profile
                              <ExternalLink className="size-3" />
                            </a>
                          ) : null}
                          {mediaKitUrl ? (
                            <a
                              href={mediaKitUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                            >
                              Media kit
                              <ExternalLink className="size-3" />
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 border-t pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          deal.shortlistStatus === "brand_approved"
                            ? "default"
                            : "outline"
                        }
                        className="flex-1"
                        onClick={() =>
                          setDecisionDraft({
                            dealId: deal.dealId,
                            dealName: deal.name,
                            creatorName,
                            decision: "brand_approved",
                            feedback: deal.brandFeedback ?? "",
                          })
                        }
                      >
                        <CheckCircle2 className="size-4" />
                        {deal.shortlistStatus === "brand_approved"
                          ? "Approved"
                          : "Approve"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          deal.shortlistStatus === "rejected"
                            ? "destructive"
                            : "outline"
                        }
                        className="flex-1"
                        onClick={() =>
                          setDecisionDraft({
                            dealId: deal.dealId,
                            dealName: deal.name,
                            creatorName,
                            decision: "rejected",
                            feedback: deal.brandFeedback ?? "",
                          })
                        }
                      >
                        <XCircle className="size-4" />
                        {deal.shortlistStatus === "rejected"
                          ? "Rejected"
                          : "Reject"}
                      </Button>
                    </div>
                  </FramePanel>
                </Frame>
              );
            })}
          </div>
        )}
      </main>

      <Dialog
        open={decisionDraft !== null}
        onOpenChange={(open) => {
          if (!open && !submitting) {
            setDecisionDraft(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {decisionDraft?.decision === "brand_approved"
                ? `Approve ${decisionDraft.creatorName}`
                : `Reject ${decisionDraft?.creatorName ?? "creator"}`}
            </DialogTitle>
            <DialogDescription>
              {decisionDraft?.dealName}. Optionally share feedback for the
              agency team.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="portal-feedback">Feedback note (optional)</Label>
            <Textarea
              id="portal-feedback"
              rows={4}
              value={decisionDraft?.feedback ?? ""}
              onChange={(event) =>
                setDecisionDraft((prev) =>
                  prev ? { ...prev, feedback: event.target.value } : null,
                )
              }
              placeholder={
                decisionDraft?.decision === "brand_approved"
                  ? "Love the engagement rate — ready to proceed with contracting."
                  : "Audience skews outside our target region for this launch."
              }
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setDecisionDraft(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={
                decisionDraft?.decision === "rejected"
                  ? "destructive"
                  : "default"
              }
              disabled={submitting}
              onClick={() => void handleConfirmDecision()}
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving...
                </>
              ) : decisionDraft?.decision === "brand_approved" ? (
                "Confirm approval"
              ) : (
                "Confirm rejection"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
