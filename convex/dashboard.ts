import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireWorkspaceMember } from "./lib/auth";

const SUMMARY_LIMIT = 500;

interface DistributionEntry {
  key: string;
  count: number;
}

function countBy<T>(
  items: T[],
  keySelector: (item: T) => string,
): DistributionEntry[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keySelector(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

export const getSummary = query({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    const currencyCode = workspace?.currencyCode ?? "EUR";

    const [brands, creators, campaigns, deals, contracts, tasks] =
      await Promise.all([
        ctx.db
          .query("brands")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(SUMMARY_LIMIT),
        ctx.db
          .query("creators")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(SUMMARY_LIMIT),
        ctx.db
          .query("campaigns")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(SUMMARY_LIMIT),
        ctx.db
          .query("deals")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(SUMMARY_LIMIT),
        ctx.db
          .query("contracts")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(SUMMARY_LIMIT),
        ctx.db
          .query("tasks")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(SUMMARY_LIMIT),
      ]);

    const brandMap = new Map(brands.map((b) => [b._id, b.name]));
    const campaignMap = new Map(campaigns.map((c) => [c._id, c]));
    const creatorMap = new Map(creators.map((c) => [c._id, c.displayName]));

    let pipelineValue = 0;
    let expectedMargin = 0;
    let overdueRevenue = 0;
    let openDeals = 0;
    let overdueInvoices = 0;

    for (const deal of deals) {
      const price = deal.brandPrice ?? 0;
      pipelineValue += price;
      expectedMargin += deal.agencyMargin ?? 0;
      if (deal.workflowStatus !== "completed") {
        openDeals += 1;
      }
      if (deal.invoiceStatus === "overdue") {
        overdueInvoices += 1;
        overdueRevenue += price;
      }
    }

    const activeCampaigns = campaigns.filter((c) => c.status === "active").length;
    const openTasks = tasks.filter((t) => t.status !== "done").length;

    const recentDeals = deals.slice(0, 5).map((deal) => {
      const campaign = campaignMap.get(deal.campaignId);
      return {
        _id: deal._id,
        name: deal.name,
        brandName: campaign ? (brandMap.get(campaign.brandId) ?? "Unknown") : "Unknown",
        campaignTitle: campaign?.title ?? "Unknown",
        creatorName: creatorMap.get(deal.creatorId) ?? "Unknown",
        brandPrice: deal.brandPrice ?? 0,
        agencyMargin: deal.agencyMargin ?? 0,
        currencyCode: campaign?.currencyCode ?? currencyCode,
        workflowStatus: deal.workflowStatus,
        invoiceStatus: deal.invoiceStatus,
      };
    });

    const upcomingTasks = tasks
      .filter((task) => task.status !== "done")
      .sort((a, b) => {
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, 5)
      .map((task) => ({
        _id: task._id,
        title: task.title,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate,
        campaignTitle: task.campaignId
          ? campaignMap.get(task.campaignId)?.title
          : undefined,
      }));

    const truncated =
      brands.length === SUMMARY_LIMIT ||
      creators.length === SUMMARY_LIMIT ||
      campaigns.length === SUMMARY_LIMIT ||
      deals.length === SUMMARY_LIMIT ||
      contracts.length === SUMMARY_LIMIT ||
      tasks.length === SUMMARY_LIMIT;

    return {
      currencyCode,
      truncated,
      kpis: {
        pipelineValue: Math.round(pipelineValue * 100) / 100,
        expectedMargin: Math.round(expectedMargin * 100) / 100,
        overdueRevenue: Math.round(overdueRevenue * 100) / 100,
        totalDeals: deals.length,
        openDeals,
        activeCampaigns,
        totalBrands: brands.length,
        totalCreators: creators.length,
        overdueInvoices,
        openTasks,
      },
      distributions: {
        dealWorkflow: countBy(deals, (deal) => deal.workflowStatus),
        shortlistStatus: countBy(deals, (deal) => deal.shortlistStatus),
        invoiceStatus: countBy(deals, (deal) => deal.invoiceStatus),
        contractStatus: countBy(contracts, (contract) => contract.status),
      },
      recentDeals,
      upcomingTasks,
    };
  },
});
