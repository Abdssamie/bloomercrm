"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import {
  ChevronDown,
  ChevronRight,
  Globe,
  Loader2,
  MessageSquareText,
  Trash2,
  X,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/format";

interface CrawlItem {
  _id: Id<"firecrawlCrawls">;
  crawlId: string;
  url: string;
  status: "scraping" | "completed" | "failed" | "cancelled";
  pageCount: number;
  total?: number;
  summary?: string;
  error?: string;
}

function formatSiteLabel(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.hostname.replace(/^www\./, "")}${path}`.slice(0, 48);
  } catch {
    return rawUrl.slice(0, 48);
  }
}

function getStatusDisplay(status: CrawlItem["status"]): {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
} {
  switch (status) {
    case "scraping":
      return { label: "Scanning", variant: "secondary" };
    case "completed":
      return { label: "Ready", variant: "default" };
    case "failed":
      return { label: "Failed", variant: "destructive" };
    case "cancelled":
      return { label: "Cancelled", variant: "outline" };
  }
}

export function CrawlProgressStrip({
  workspaceId,
  disabled = false,
  onSummarize,
}: {
  workspaceId: Id<"workspaces">;
  disabled?: boolean;
  onSummarize: (prompt: string) => void;
}) {
  const crawlsResult = useQuery(api.firecrawlCrawls.listByWorkspace, {
    workspaceId,
    limit: 8,
  });
  const cancelCrawl = useAction(api.firecrawlCrawls.cancelCrawl);
  const deleteCrawl = useMutation(api.firecrawlCrawls.deleteCrawl);

  const [userExpanded, setUserExpanded] = React.useState<boolean | null>(null);
  const [pendingActionId, setPendingActionId] = React.useState<string | null>(
    null,
  );

  const crawls = React.useMemo(() => crawlsResult ?? [], [crawlsResult]);
  const activeCount = crawls.filter((item) => item.status === "scraping").length;
  const isOpen = userExpanded ?? activeCount > 0;

  if (crawls.length === 0) {
    return null;
  }

  const handleCancel = async (crawl: CrawlItem) => {
    setPendingActionId(crawl.crawlId);
    try {
      await cancelCrawl({
        workspaceId,
        crawlId: crawl.crawlId,
      });
      toast.success("Site scan cancelled.");
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not cancel site scan. Please try again."),
      );
    } finally {
      setPendingActionId((current) =>
        current === crawl.crawlId ? null : current,
      );
    }
  };

  const handleDelete = async (crawl: CrawlItem) => {
    setPendingActionId(crawl.crawlId);
    try {
      await deleteCrawl({
        workspaceId,
        crawlId: crawl.crawlId,
      });
      toast.success("Site scan removed.");
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not remove site scan. Please try again."),
      );
    } finally {
      setPendingActionId((current) =>
        current === crawl.crawlId ? null : current,
      );
    }
  };

  const handleSummarize = (crawl: CrawlItem) => {
    onSummarize(
      `Summarize the completed site scan for ${crawl.url} (crawlId: ${crawl.crawlId}) and highlight partnership, product, positioning, and contact insights.`,
    );
  };

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setUserExpanded}
      className="bg-muted/30 border-b"
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="hover:bg-muted/50 flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-xs transition-colors"
        >
          <span className="flex min-w-0 items-center gap-2 font-medium">
            {activeCount > 0 ? (
              <Loader2 className="text-primary size-3.5 shrink-0 animate-spin" />
            ) : (
              <Globe className="text-muted-foreground size-3.5 shrink-0" />
            )}
            <span className="truncate">Site scans</span>
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
              {activeCount > 0 ? `${activeCount} active` : crawls.length}
            </Badge>
          </span>
          {isOpen ? (
            <ChevronDown className="text-muted-foreground size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="text-muted-foreground size-3.5 shrink-0" />
          )}
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="divide-border/70 max-h-48 divide-y overflow-y-auto px-4 pb-2">
          {crawls.slice(0, 5).map((crawl) => {
            const statusInfo = getStatusDisplay(crawl.status);
            const total = crawl.total && crawl.total > 0 ? crawl.total : undefined;
            const progressPct = total
              ? Math.min(100, Math.round((crawl.pageCount / total) * 100))
              : crawl.status === "completed"
                ? 100
                : 0;
            const isBusy = pendingActionId === crawl.crawlId;

            return (
              <div
                key={crawl.crawlId}
                className="flex flex-col gap-1.5 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate font-medium"
                      title={crawl.url}
                    >
                      {formatSiteLabel(crawl.url)}
                    </div>
                    <div className="text-muted-foreground flex items-center gap-1.5 text-[11px]">
                      <span>
                        {total
                          ? `${crawl.pageCount} / ${total} pages`
                          : `${crawl.pageCount} page${crawl.pageCount === 1 ? "" : "s"}`}
                      </span>
                      {crawl.error ? (
                        <span className="text-destructive truncate">
                          {crawl.error}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <Badge
                    variant={statusInfo.variant}
                    className="h-5 shrink-0 px-1.5 text-[10px]"
                  >
                    {crawl.status === "scraping" ? (
                      <Loader2 className="size-2.5 animate-spin" />
                    ) : null}
                    {statusInfo.label}
                  </Badge>
                </div>

                {crawl.status === "scraping" || total ? (
                  <div className="bg-muted h-1 w-full overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full transition-all duration-300"
                      style={{
                        width: `${crawl.status === "scraping" ? Math.max(progressPct, 6) : progressPct}%`,
                      }}
                    />
                  </div>
                ) : null}

                <div className="flex items-center justify-end gap-1">
                  {crawl.status === "scraping" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      disabled={isBusy}
                      onClick={() => void handleCancel(crawl)}
                    >
                      {isBusy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <X className="size-3" />
                      )}
                      Cancel
                    </Button>
                  ) : null}

                  {crawl.status === "completed" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      disabled={disabled || isBusy}
                      onClick={() => handleSummarize(crawl)}
                    >
                      <MessageSquareText className="size-3" />
                      Summarize in chat
                    </Button>
                  ) : null}

                  {crawl.status !== "scraping" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive size-6"
                      disabled={isBusy}
                      aria-label={`Remove scan for ${formatSiteLabel(crawl.url)}`}
                      onClick={() => void handleDelete(crawl)}
                    >
                      {isBusy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Trash2 className="size-3" />
                      )}
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
