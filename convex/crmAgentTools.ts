import { createTool, type ToolCtx } from "@convex-dev/agent";
import { FirecrawlClient, type Format, type SearchResult } from "@firecrawl/firecrawl-convex";
import { addMemoryTool, searchMemoriesTool } from "@supermemory/tools/ai-sdk";
import { ConvexError, v } from "convex/values";
import { z } from "zod";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "./_generated/server";
import {
  clampCrawlLimit,
  DEFAULT_CRAWL_PAGES,
  isSafeHttpUrl,
  MAX_CRAWL_PAGES,
} from "./firecrawlCrawls";
import {
  applyClearFields,
  canAdvanceDealWorkflow,
  computeAgencyMargin,
  omitUndefined,
  slugify,
} from "./lib/auth";
import {
  findVerifiedBrandEmail,
  lookupBrandMetaAds,
  lookupInstagramProfile,
  lookupTikTokProfile,
  lookupYouTubeChannel,
} from "./lib/treg";
import {
  addressValidator,
  aiDraftAudienceValidator,
  aiDraftStatusValidator,
  brandStatusValidator,
  campaignStatusValidator,
  contractSignerTypeValidator,
  contractStatusValidator,
  contractTypeValidator,
  creatorCategoryValidator,
  creatorPlatformValidator,
  creatorStatusValidator,
  dealWorkflowStatusValidator,
  emailTemplateAudienceValidator,
  emailTemplateStageValidator,
  invoiceStatusValidator,
  replyStatusValidator,
  shortlistStatusValidator,
  taskPriorityValidator,
  taskStatusValidator,
} from "./lib/validators";

const firecrawl = new FirecrawlClient(components.firecrawl);
const SUMMARY_LIMIT = 500;
const MAX_TOOL_LIMIT = 50;
const SEARCH_LIMIT = 15;
const MAX_WEB_SNIPPET_CHARS = 1_800;

function clampLimit(limit: number | undefined, fallback = 25): number {
  return Math.min(Math.max(Math.round(limit ?? fallback), 1), MAX_TOOL_LIMIT);
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function countBy<T>(
  items: T[],
  keySelector: (item: T) => string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const key = keySelector(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function formatSearchItem(item: SearchResult | Record<string, unknown>) {
  const url = typeof item.url === "string" ? item.url.trim() : undefined;
  if (!isSafeHttpUrl(url)) {
    return null;
  }
  const title =
    typeof item.title === "string" && item.title.trim() ? item.title.trim() : url;
  const description =
    typeof item.description === "string" && item.description.trim()
      ? item.description.trim()
      : "";
  const markdown =
    typeof item.markdown === "string" && item.markdown.trim()
      ? item.markdown.trim()
      : "";
  return {
    title,
    url,
    excerpt: (markdown || description).slice(0, MAX_WEB_SNIPPET_CHARS),
  };
}

function extractToolError(error: unknown, fallback: string): string {
  if (error instanceof ConvexError) {
    const data = error.data;
    if (typeof data === "string" && data.trim()) {
      return data.trim();
    }
    if (
      data &&
      typeof data === "object" &&
      "message" in data &&
      typeof (data as { message?: unknown }).message === "string"
    ) {
      const message = (data as { message: string }).message.trim();
      if (message) {
        return message;
      }
    }
  }
  return fallback;
}

async function resolveUniquePortalSlug(
  ctx: MutationCtx,
  desired: string,
  excludeCampaignId?: Id<"campaigns">,
): Promise<string> {
  const base = slugify(desired);
  let candidate = base;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const existing = await ctx.db
      .query("campaigns")
      .withIndex("by_portal_slug", (q) => q.eq("portalSlug", candidate))
      .first();
    if (!existing || existing._id === excludeCampaignId) {
      return candidate;
    }
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 6);
    candidate = `${base}-${suffix}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

// ============================================================================
// Workspace-scoped bounded internal queries & mutations
// ============================================================================

export const getDashboardSummaryInternal = internalQuery({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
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

    const truncated =
      brands.length === SUMMARY_LIMIT ||
      creators.length === SUMMARY_LIMIT ||
      campaigns.length === SUMMARY_LIMIT ||
      deals.length === SUMMARY_LIMIT ||
      contracts.length === SUMMARY_LIMIT ||
      tasks.length === SUMMARY_LIMIT;

    return {
      workspaceName: workspace?.name ?? "Workspace",
      currencyCode,
      truncated,
      kpis: {
        pipelineValue: roundCurrency(pipelineValue),
        expectedMargin: roundCurrency(expectedMargin),
        overdueRevenue: roundCurrency(overdueRevenue),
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
    };
  },
});

export const searchCrmInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    term: v.string(),
  },
  handler: async (ctx, args) => {
    const trimmed = args.term.trim();
    if (!trimmed) {
      return { brands: [], creators: [], campaigns: [] };
    }

    const [brands, creators, campaigns] = await Promise.all([
      ctx.db
        .query("brands")
        .withSearchIndex("search_name", (q) =>
          q.search("name", trimmed).eq("workspaceId", args.workspaceId),
        )
        .take(SEARCH_LIMIT),
      ctx.db
        .query("creators")
        .withSearchIndex("search_display_name", (q) =>
          q.search("displayName", trimmed).eq("workspaceId", args.workspaceId),
        )
        .take(SEARCH_LIMIT),
      ctx.db
        .query("campaigns")
        .withSearchIndex("search_title", (q) =>
          q.search("title", trimmed).eq("workspaceId", args.workspaceId),
        )
        .take(SEARCH_LIMIT),
    ]);

    return {
      brands: brands.map((b) => ({
        id: b._id,
        name: b.name,
        status: b.status,
        industry: b.industry,
        region: b.region,
        website: b.website,
        contactName: b.contactName,
        contactEmail: b.contactEmail,
      })),
      creators: creators.map((c) => ({
        id: c._id,
        displayName: c.displayName,
        platform: c.platform,
        status: c.status,
        categories: c.categories,
        followers: c.followers,
        engagementRate: c.engagementRate,
        profileUrl: c.profileUrl,
      })),
      campaigns: campaigns.map((c) => ({
        id: c._id,
        title: c.title,
        status: c.status,
        brandId: c.brandId,
        totalBudget: c.totalBudget,
        currencyCode: c.currencyCode,
        portalEnabled: c.portalEnabled ?? false,
      })),
    };
  },
});

export const listBrandsInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(brandStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.status
      ? ctx.db
          .query("brands")
          .withIndex("by_workspace_status", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
          )
      : ctx.db
          .query("brands")
          .withIndex("by_workspace", (idx) =>
            idx.eq("workspaceId", args.workspaceId),
          );
    const rows = await q.order("desc").take(limit);
    return rows.map((b) => ({
      id: b._id,
      name: b.name,
      website: b.website,
      industry: b.industry,
      subNiche: b.subNiche,
      region: b.region,
      contactName: b.contactName,
      contactTitle: b.contactTitle,
      contactEmail: b.contactEmail,
      status: b.status,
      replyStatus: b.replyStatus,
      notes: b.notes?.slice(0, 300),
    }));
  },
});

export const listCreatorsInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(creatorStatusValidator),
    platform: v.optional(creatorPlatformValidator),
    category: v.optional(creatorCategoryValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.status
      ? ctx.db
          .query("creators")
          .withIndex("by_workspace_status", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
          )
      : args.platform
        ? ctx.db
            .query("creators")
            .withIndex("by_workspace_platform", (idx) =>
              idx
                .eq("workspaceId", args.workspaceId)
                .eq("platform", args.platform!),
            )
        : ctx.db
            .query("creators")
            .withIndex("by_workspace", (idx) =>
              idx.eq("workspaceId", args.workspaceId),
            );

    const rows = await q.order("desc").take(MAX_TOOL_LIMIT);
    const filtered = rows
      .filter((c) => (!args.platform || c.platform === args.platform))
      .filter((c) => (!args.category || c.categories.includes(args.category)))
      .slice(0, limit);

    return filtered.map((c) => ({
      id: c._id,
      displayName: c.displayName,
      platform: c.platform,
      status: c.status,
      categories: c.categories,
      country: c.country,
      followers: c.followers,
      averageViews: c.averageViews,
      engagementRate: c.engagementRate,
      cpm: c.cpm,
      estimatedCost: c.estimatedCost,
      typicalPayout: c.typicalPayout,
      profileUrl: c.profileUrl,
      contactEmail: c.contactEmail,
      notes: c.notes?.slice(0, 260),
    }));
  },
});

export const listCampaignsInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(campaignStatusValidator),
    brandId: v.optional(v.id("brands")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.brandId
      ? ctx.db
          .query("campaigns")
          .withIndex("by_workspace_brand", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("brandId", args.brandId!),
          )
      : args.status
        ? ctx.db
            .query("campaigns")
            .withIndex("by_workspace_status", (idx) =>
              idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
            )
        : ctx.db
            .query("campaigns")
            .withIndex("by_workspace", (idx) =>
              idx.eq("workspaceId", args.workspaceId),
            );

    const rows = await q.order("desc").take(limit);
    return await Promise.all(
      rows.map(async (c) => {
        const brand = await ctx.db.get("brands", c.brandId);
        return {
          id: c._id,
          title: c.title,
          brandId: c.brandId,
          brandName: brand?.name ?? "Unknown",
          status: c.status,
          objective: c.objective?.slice(0, 240),
          totalBudget: c.totalBudget,
          currencyCode: c.currencyCode,
          startDate: c.startDate,
          endDate: c.endDate,
          portalEnabled: c.portalEnabled ?? false,
        };
      }),
    );
  },
});

export const getCampaignDetailInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Campaign not found in this workspace.",
      });
    }

    const [brand, deals, tasks] = await Promise.all([
      ctx.db.get("brands", campaign.brandId),
      ctx.db
        .query("deals")
        .withIndex("by_workspace_campaign", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
        )
        .order("desc")
        .take(MAX_TOOL_LIMIT),
      ctx.db
        .query("tasks")
        .withIndex("by_workspace_campaign", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
        )
        .order("desc")
        .take(MAX_TOOL_LIMIT),
    ]);

    const enrichedDeals = await Promise.all(
      deals.map(async (deal) => {
        const creator = await ctx.db.get("creators", deal.creatorId);
        return {
          id: deal._id,
          name: deal.name,
          creatorName: creator?.displayName ?? "Unknown",
          creatorPlatform: creator?.platform,
          brandPrice: deal.brandPrice,
          creatorPayout: deal.creatorPayout,
          agencyMargin: deal.agencyMargin,
          workflowStatus: deal.workflowStatus,
          shortlistStatus: deal.shortlistStatus,
          invoiceStatus: deal.invoiceStatus,
          invoiceDueDate: deal.invoiceDueDate,
          brandFeedback: deal.brandFeedback,
        };
      }),
    );

    let committedBrandPrice = 0;
    let projectedAgencyMargin = 0;
    let paidAgencyMargin = 0;
    let overdueInvoiceTotal = 0;
    const shortlistCounts = {
      proposed: 0,
      brand_approved: 0,
      rejected: 0,
    };

    for (const deal of deals) {
      shortlistCounts[deal.shortlistStatus] += 1;
      const brandPrice = deal.brandPrice ?? 0;
      const agencyMargin = deal.agencyMargin ?? 0;
      if (deal.shortlistStatus !== "rejected") {
        committedBrandPrice += brandPrice;
        projectedAgencyMargin += agencyMargin;
      }
      if (deal.invoiceStatus === "paid") {
        paidAgencyMargin += agencyMargin;
      }
      if (deal.invoiceStatus === "overdue") {
        overdueInvoiceTotal += brandPrice;
      }
    }

    const totalBudget = campaign.totalBudget;
    committedBrandPrice = roundCurrency(committedBrandPrice);
    projectedAgencyMargin = roundCurrency(projectedAgencyMargin);
    paidAgencyMargin = roundCurrency(paidAgencyMargin);
    overdueInvoiceTotal = roundCurrency(overdueInvoiceTotal);

    return {
      campaign: {
        id: campaign._id,
        title: campaign.title,
        status: campaign.status,
        objective: campaign.objective,
        currencyCode: campaign.currencyCode,
        totalBudget,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        portalEnabled: campaign.portalEnabled ?? false,
      },
      brand: brand
        ? {
            id: brand._id,
            name: brand.name,
            industry: brand.industry,
            contactName: brand.contactName,
            contactEmail: brand.contactEmail,
          }
        : null,
      rollups: {
        totalBudget,
        committedBrandPrice,
        remainingBudget:
          totalBudget !== undefined
            ? roundCurrency(totalBudget - committedBrandPrice)
            : undefined,
        budgetUtilizationPct:
          totalBudget !== undefined && totalBudget > 0
            ? Math.round((committedBrandPrice / totalBudget) * 1000) / 10
            : 0,
        projectedAgencyMargin,
        paidAgencyMargin,
        overdueInvoiceTotal,
        shortlistCounts,
        totalDeals: deals.length,
        openTasks: tasks.filter((t) => t.status !== "done").length,
      },
      deals: enrichedDeals,
      tasks: tasks.map((t) => ({
        id: t._id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
      })),
    };
  },
});

export const listDealsInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.optional(v.id("campaigns")),
    creatorId: v.optional(v.id("creators")),
    workflowStatus: v.optional(dealWorkflowStatusValidator),
    invoiceStatus: v.optional(invoiceStatusValidator),
    shortlistStatus: v.optional(shortlistStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.campaignId
      ? ctx.db
          .query("deals")
          .withIndex("by_workspace_campaign", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId!),
          )
      : args.creatorId
        ? ctx.db
            .query("deals")
            .withIndex("by_workspace_creator", (idx) =>
              idx.eq("workspaceId", args.workspaceId).eq("creatorId", args.creatorId!),
            )
        : args.invoiceStatus
          ? ctx.db
              .query("deals")
              .withIndex("by_workspace_invoice_status", (idx) =>
                idx
                  .eq("workspaceId", args.workspaceId)
                  .eq("invoiceStatus", args.invoiceStatus!),
              )
          : args.workflowStatus
            ? ctx.db
                .query("deals")
                .withIndex("by_workspace_workflow", (idx) =>
                  idx
                    .eq("workspaceId", args.workspaceId)
                    .eq("workflowStatus", args.workflowStatus!),
                )
            : ctx.db
                .query("deals")
                .withIndex("by_workspace", (idx) =>
                  idx.eq("workspaceId", args.workspaceId),
                );

    const rows = await q.order("desc").take(MAX_TOOL_LIMIT);
    const filtered = rows
      .filter(
        (d) =>
          !args.workflowStatus || d.workflowStatus === args.workflowStatus,
      )
      .filter(
        (d) => !args.invoiceStatus || d.invoiceStatus === args.invoiceStatus,
      )
      .filter(
        (d) =>
          !args.shortlistStatus || d.shortlistStatus === args.shortlistStatus,
      )
      .slice(0, limit);

    return await Promise.all(
      filtered.map(async (d) => {
        const [campaign, creator] = await Promise.all([
          ctx.db.get("campaigns", d.campaignId),
          ctx.db.get("creators", d.creatorId),
        ]);
        const brand = campaign ? await ctx.db.get("brands", campaign.brandId) : null;
        return {
          id: d._id,
          name: d.name,
          campaignId: d.campaignId,
          campaignTitle: campaign?.title ?? "Unknown",
          brandName: brand?.name ?? "Unknown",
          creatorId: d.creatorId,
          creatorName: creator?.displayName ?? "Unknown",
          currencyCode: campaign?.currencyCode ?? "EUR",
          brandPrice: d.brandPrice,
          creatorPayout: d.creatorPayout,
          agencyMargin: d.agencyMargin,
          workflowStatus: d.workflowStatus,
          shortlistStatus: d.shortlistStatus,
          invoiceStatus: d.invoiceStatus,
          invoiceNumber: d.invoiceNumber,
          invoiceDueDate: d.invoiceDueDate,
          brandFeedback: d.brandFeedback,
          deliverablesSummary: d.deliverablesSummary,
        };
      }),
    );
  },
});

export const listContractsInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.optional(v.id("deals")),
    status: v.optional(contractStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.dealId
      ? ctx.db
          .query("contracts")
          .withIndex("by_workspace_deal", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId!),
          )
      : args.status
        ? ctx.db
            .query("contracts")
            .withIndex("by_workspace_status", (idx) =>
              idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
            )
        : ctx.db
            .query("contracts")
            .withIndex("by_workspace", (idx) =>
              idx.eq("workspaceId", args.workspaceId),
            );

    const rows = await q.order("desc").take(limit);
    return await Promise.all(
      rows.map(async (c) => {
        const deal = await ctx.db.get("deals", c.dealId);
        return {
          id: c._id,
          title: c.title,
          dealId: c.dealId,
          dealName: deal?.name ?? "Unknown",
          contractType: c.contractType,
          status: c.status,
          signerType: c.signerType,
          signerName: c.signerName,
          signerEmail: c.signerEmail,
          version: c.version,
          sentAt: c.sentAt,
          signedAt: c.signedAt,
        };
      }),
    );
  },
});

export const listTasksInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(taskStatusValidator),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.dealId
      ? ctx.db
          .query("tasks")
          .withIndex("by_workspace_deal", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId!),
          )
      : args.campaignId
        ? ctx.db
            .query("tasks")
            .withIndex("by_workspace_campaign", (idx) =>
              idx.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId!),
            )
        : args.status
          ? ctx.db
              .query("tasks")
              .withIndex("by_workspace_status", (idx) =>
                idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
              )
          : ctx.db
              .query("tasks")
              .withIndex("by_workspace", (idx) =>
                idx.eq("workspaceId", args.workspaceId),
              );

    const rows = await q.order("desc").take(limit);
    return rows.map((t) => ({
      id: t._id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      campaignId: t.campaignId,
      dealId: t.dealId,
      body: t.body?.slice(0, 240),
    }));
  },
});

export const listEmailTemplatesInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    audience: v.optional(emailTemplateAudienceValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.audience
      ? ctx.db
          .query("emailTemplates")
          .withIndex("by_workspace_audience", (idx) =>
            idx
              .eq("workspaceId", args.workspaceId)
              .eq("audience", args.audience!),
          )
      : ctx.db
          .query("emailTemplates")
          .withIndex("by_workspace", (idx) =>
            idx.eq("workspaceId", args.workspaceId),
          );
    const rows = await q.order("desc").take(limit);
    return rows.map((t) => ({
      id: t._id,
      name: t.name,
      audience: t.audience,
      stage: t.stage,
      subject: t.subject,
      bodyPreview: t.body.slice(0, 400),
      isActive: t.isActive ?? true,
    }));
  },
});

export const listEmailDraftsInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(aiDraftStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit);
    const q = args.status
      ? ctx.db
          .query("aiDrafts")
          .withIndex("by_workspace_status", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
          )
      : ctx.db
          .query("aiDrafts")
          .withIndex("by_workspace", (idx) =>
            idx.eq("workspaceId", args.workspaceId),
          );
    const rows = await q.order("desc").take(limit);
    return rows.map((d) => ({
      id: d._id,
      audience: d.audience,
      status: d.status,
      recipientName: d.recipientName,
      recipientEmail: d.recipientEmail,
      subject: d.subject,
      bodyPreview: d.body.slice(0, 300),
      brandId: d.brandId,
      creatorId: d.creatorId,
      campaignId: d.campaignId,
      sentAt: d.sentAt,
    }));
  },
});

export const saveEmailDraftInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    audience: aiDraftAudienceValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    subject: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const subject = args.subject.trim();
    const body = args.body.trim();
    if (!subject || !body) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Subject and body are required to save an email draft.",
      });
    }

    if (args.brandId) {
      const brand = await ctx.db.get("brands", args.brandId);
      if (!brand || brand.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Brand not found in this workspace.",
        });
      }
    }
    if (args.creatorId) {
      const creator = await ctx.db.get("creators", args.creatorId);
      if (!creator || creator.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Creator not found in this workspace.",
        });
      }
    }
    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Campaign not found in this workspace.",
        });
      }
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found in this workspace.",
        });
      }
    }

    const draftId = await ctx.db.insert("aiDrafts", {
      workspaceId: args.workspaceId,
      audience: args.audience,
      brandId: args.brandId,
      creatorId: args.creatorId,
      campaignId: args.campaignId,
      emailTemplateId: args.emailTemplateId,
      recipientName: args.recipientName?.trim() || undefined,
      recipientEmail: args.recipientEmail?.trim() || undefined,
      subject,
      body,
      status: "draft",
      model: "gemini-3-flash-preview",
      createdByUserId: args.userId,
      updatedAt: Date.now(),
    });

    return {
      draftId,
      status: "draft" as const,
      subject,
    };
  },
});

export const createTaskInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    title: v.string(),
    priority: v.optional(taskPriorityValidator),
    status: v.optional(taskStatusValidator),
    dueDate: v.optional(v.string()),
    body: v.optional(v.string()),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
  },
  handler: async (ctx, args) => {
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Task title is required.",
      });
    }

    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Campaign not found in this workspace.",
        });
      }
    }
    if (args.dealId) {
      const deal = await ctx.db.get("deals", args.dealId);
      if (!deal || deal.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Deal not found in this workspace.",
        });
      }
    }

    const taskId = await ctx.db.insert("tasks", {
      workspaceId: args.workspaceId,
      campaignId: args.campaignId,
      dealId: args.dealId,
      assigneeUserId: args.userId,
      title,
      status: args.status ?? "todo",
      priority: args.priority ?? "normal",
      dueDate: args.dueDate?.trim() || undefined,
      body: args.body?.trim() || undefined,
      updatedAt: Date.now(),
    });

    return {
      taskId,
      title,
      status: args.status ?? "todo",
      priority: args.priority ?? "normal",
    };
  },
});

const addressSchema = z.object({
  line1: z.string().optional(),
  line2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
});

const brandClearableFieldValidator = v.union(
  v.literal("website"),
  v.literal("industry"),
  v.literal("subNiche"),
  v.literal("region"),
  v.literal("instagramUrl"),
  v.literal("linkedInUrl"),
  v.literal("billingAddress"),
  v.literal("contactName"),
  v.literal("contactTitle"),
  v.literal("contactEmail"),
  v.literal("emailTemplateId"),
  v.literal("notes"),
);

const creatorClearableFieldValidator = v.union(
  v.literal("legalName"),
  v.literal("contactEmail"),
  v.literal("profileUrl"),
  v.literal("country"),
  v.literal("shippingAddress"),
  v.literal("followers"),
  v.literal("averageViews"),
  v.literal("engagementRate"),
  v.literal("cpm"),
  v.literal("estimatedCost"),
  v.literal("typicalPayout"),
  v.literal("typicalProfitMargin"),
  v.literal("mediaKitUrl"),
  v.literal("emailTemplateId"),
  v.literal("notes"),
);

const campaignClearableFieldValidator = v.union(
  v.literal("objective"),
  v.literal("briefUrl"),
  v.literal("portalSlug"),
  v.literal("totalBudget"),
  v.literal("startDate"),
  v.literal("endDate"),
);

const dealClearableFieldValidator = v.union(
  v.literal("brandPrice"),
  v.literal("creatorPayout"),
  v.literal("invoiceNumber"),
  v.literal("invoiceDueDate"),
  v.literal("invoicePaidAt"),
  v.literal("brandFeedback"),
  v.literal("deliverablesSummary"),
  v.literal("timelines"),
  v.literal("paymentTerms"),
  v.literal("usageRights"),
  v.literal("exclusivity"),
  v.literal("revisionPolicy"),
);

const contractClearableFieldValidator = v.union(
  v.literal("signerName"),
  v.literal("signerEmail"),
  v.literal("version"),
  v.literal("notes"),
);

const taskClearableFieldValidator = v.union(
  v.literal("campaignId"),
  v.literal("dealId"),
  v.literal("assigneeUserId"),
  v.literal("dueDate"),
  v.literal("body"),
);

const emailDraftClearableFieldValidator = v.union(
  v.literal("brandId"),
  v.literal("creatorId"),
  v.literal("campaignId"),
  v.literal("emailTemplateId"),
  v.literal("recipientName"),
  v.literal("recipientEmail"),
);

const contractTransitionActionValidator = v.union(
  v.literal("mark_sent"),
  v.literal("mark_signed"),
  v.literal("decline"),
  v.literal("void"),
  v.literal("fail"),
);

export const createBrandInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
    website: v.optional(v.string()),
    industry: v.optional(v.string()),
    subNiche: v.optional(v.string()),
    region: v.optional(v.string()),
    instagramUrl: v.optional(v.string()),
    linkedInUrl: v.optional(v.string()),
    billingAddress: v.optional(addressValidator),
    contactName: v.optional(v.string()),
    contactTitle: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    status: v.optional(brandStatusValidator),
    replyStatus: v.optional(replyStatusValidator),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({ code: "VALIDATION", message: "Brand name is required." });
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found in this workspace.",
        });
      }
    }
    const status = args.status ?? "prospect";
    const replyStatus = args.replyStatus ?? "not_contacted";
    const brandId = await ctx.db.insert("brands", {
      workspaceId: args.workspaceId,
      name,
      website: args.website?.trim() || undefined,
      industry: args.industry?.trim() || undefined,
      subNiche: args.subNiche?.trim() || undefined,
      region: args.region?.trim() || undefined,
      instagramUrl: args.instagramUrl?.trim() || undefined,
      linkedInUrl: args.linkedInUrl?.trim() || undefined,
      billingAddress: args.billingAddress,
      contactName: args.contactName?.trim() || undefined,
      contactTitle: args.contactTitle?.trim() || undefined,
      contactEmail: args.contactEmail?.trim() || undefined,
      status,
      replyStatus,
      emailTemplateId: args.emailTemplateId,
      notes: args.notes?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { ok: true, id: brandId, name, status, replyStatus };
  },
});

export const updateBrandInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
    name: v.optional(v.string()),
    website: v.optional(v.string()),
    industry: v.optional(v.string()),
    subNiche: v.optional(v.string()),
    region: v.optional(v.string()),
    instagramUrl: v.optional(v.string()),
    linkedInUrl: v.optional(v.string()),
    billingAddress: v.optional(addressValidator),
    contactName: v.optional(v.string()),
    contactTitle: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    status: v.optional(brandStatusValidator),
    replyStatus: v.optional(replyStatusValidator),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(brandClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Brand not found in this workspace.",
      });
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found in this workspace.",
        });
      }
    }
    const patch: Partial<Doc<"brands">> = applyClearFields(
      omitUndefined({
        name: args.name,
        website: args.website,
        industry: args.industry,
        subNiche: args.subNiche,
        region: args.region,
        instagramUrl: args.instagramUrl,
        linkedInUrl: args.linkedInUrl,
        billingAddress: args.billingAddress,
        contactName: args.contactName,
        contactTitle: args.contactTitle,
        contactEmail: args.contactEmail,
        status: args.status,
        replyStatus: args.replyStatus,
        emailTemplateId: args.emailTemplateId,
        notes: args.notes,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Brand name cannot be empty.",
        });
      }
      patch.name = trimmed;
    }
    await ctx.db.patch("brands", args.brandId, patch);
    return {
      ok: true,
      id: args.brandId,
      name: patch.name ?? brand.name,
      status: patch.status ?? brand.status,
      replyStatus: patch.replyStatus ?? brand.replyStatus,
    };
  },
});

export const deleteBrandInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
  },
  handler: async (ctx, args) => {
    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Brand not found in this workspace.",
      });
    }
    const linkedCampaign = await ctx.db
      .query("campaigns")
      .withIndex("by_workspace_brand", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("brandId", args.brandId),
      )
      .first();
    if (linkedCampaign) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Delete or reassign campaigns belonging to this brand first.",
      });
    }
    await ctx.db.delete("brands", args.brandId);
    return { ok: true, id: args.brandId, name: brand.name, deleted: true };
  },
});

export const createCreatorInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    displayName: v.string(),
    legalName: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    profileUrl: v.optional(v.string()),
    platform: v.optional(creatorPlatformValidator),
    categories: v.optional(v.array(creatorCategoryValidator)),
    country: v.optional(v.string()),
    shippingAddress: v.optional(addressValidator),
    followers: v.optional(v.number()),
    averageViews: v.optional(v.number()),
    engagementRate: v.optional(v.number()),
    cpm: v.optional(v.number()),
    estimatedCost: v.optional(v.number()),
    typicalPayout: v.optional(v.number()),
    typicalProfitMargin: v.optional(v.number()),
    mediaKitUrl: v.optional(v.string()),
    status: v.optional(creatorStatusValidator),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const displayName = args.displayName.trim();
    if (!displayName) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Creator display name is required.",
      });
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found in this workspace.",
        });
      }
    }
    const platform = args.platform ?? "instagram";
    const status = args.status ?? "collected";
    const creatorId = await ctx.db.insert("creators", {
      workspaceId: args.workspaceId,
      displayName,
      legalName: args.legalName?.trim() || undefined,
      contactEmail: args.contactEmail?.trim() || undefined,
      profileUrl: args.profileUrl?.trim() || undefined,
      platform,
      categories: args.categories ?? [],
      country: args.country?.trim() || undefined,
      shippingAddress: args.shippingAddress,
      followers: args.followers,
      averageViews: args.averageViews,
      engagementRate: args.engagementRate,
      cpm: args.cpm,
      estimatedCost: args.estimatedCost,
      typicalPayout: args.typicalPayout,
      typicalProfitMargin: args.typicalProfitMargin,
      mediaKitUrl: args.mediaKitUrl?.trim() || undefined,
      status,
      emailTemplateId: args.emailTemplateId,
      notes: args.notes?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { ok: true, id: creatorId, displayName, platform, status };
  },
});

export const updateCreatorInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    creatorId: v.id("creators"),
    displayName: v.optional(v.string()),
    legalName: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    profileUrl: v.optional(v.string()),
    platform: v.optional(creatorPlatformValidator),
    categories: v.optional(v.array(creatorCategoryValidator)),
    country: v.optional(v.string()),
    shippingAddress: v.optional(addressValidator),
    followers: v.optional(v.number()),
    averageViews: v.optional(v.number()),
    engagementRate: v.optional(v.number()),
    cpm: v.optional(v.number()),
    estimatedCost: v.optional(v.number()),
    typicalPayout: v.optional(v.number()),
    typicalProfitMargin: v.optional(v.number()),
    mediaKitUrl: v.optional(v.string()),
    status: v.optional(creatorStatusValidator),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(creatorClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const creator = await ctx.db.get("creators", args.creatorId);
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Creator not found in this workspace.",
      });
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found in this workspace.",
        });
      }
    }
    const patch: Partial<Doc<"creators">> = applyClearFields(
      omitUndefined({
        displayName: args.displayName,
        legalName: args.legalName,
        contactEmail: args.contactEmail,
        profileUrl: args.profileUrl,
        platform: args.platform,
        categories: args.categories,
        country: args.country,
        shippingAddress: args.shippingAddress,
        followers: args.followers,
        averageViews: args.averageViews,
        engagementRate: args.engagementRate,
        cpm: args.cpm,
        estimatedCost: args.estimatedCost,
        typicalPayout: args.typicalPayout,
        typicalProfitMargin: args.typicalProfitMargin,
        mediaKitUrl: args.mediaKitUrl,
        status: args.status,
        emailTemplateId: args.emailTemplateId,
        notes: args.notes,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.displayName !== undefined) {
      const trimmed = patch.displayName.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Creator display name cannot be empty.",
        });
      }
      patch.displayName = trimmed;
    }
    await ctx.db.patch("creators", args.creatorId, patch);
    return {
      ok: true,
      id: args.creatorId,
      displayName: patch.displayName ?? creator.displayName,
      platform: patch.platform ?? creator.platform,
      status: patch.status ?? creator.status,
    };
  },
});

export const deleteCreatorInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    const creator = await ctx.db.get("creators", args.creatorId);
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Creator not found in this workspace.",
      });
    }
    const linkedDeal = await ctx.db
      .query("deals")
      .withIndex("by_workspace_creator", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("creatorId", args.creatorId),
      )
      .first();
    if (linkedDeal) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Delete or reassign deals linked to this creator first.",
      });
    }
    await ctx.db.delete("creators", args.creatorId);
    return {
      ok: true,
      id: args.creatorId,
      displayName: creator.displayName,
      deleted: true,
    };
  },
});

export const createCampaignInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
    title: v.string(),
    objective: v.optional(v.string()),
    briefUrl: v.optional(v.string()),
    portalSlug: v.optional(v.string()),
    totalBudget: v.optional(v.number()),
    currencyCode: v.optional(v.string()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    status: v.optional(campaignStatusValidator),
  },
  handler: async (ctx, args) => {
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Campaign title is required.",
      });
    }
    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Brand not found in this workspace.",
      });
    }
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    const currencyCode = (
      args.currencyCode ??
      workspace?.currencyCode ??
      "EUR"
    ).toUpperCase();
    const status = args.status ?? "drafting";
    const portalSlug = args.portalSlug?.trim()
      ? await resolveUniquePortalSlug(ctx, args.portalSlug)
      : undefined;

    const campaignId = await ctx.db.insert("campaigns", {
      workspaceId: args.workspaceId,
      brandId: args.brandId,
      title,
      objective: args.objective?.trim() || undefined,
      briefUrl: args.briefUrl?.trim() || undefined,
      portalSlug,
      totalBudget: args.totalBudget,
      currencyCode,
      startDate: args.startDate?.trim() || undefined,
      endDate: args.endDate?.trim() || undefined,
      status,
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      id: campaignId,
      title,
      brandName: brand.name,
      currencyCode,
      status,
    };
  },
});

export const updateCampaignInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
    brandId: v.optional(v.id("brands")),
    title: v.optional(v.string()),
    objective: v.optional(v.string()),
    briefUrl: v.optional(v.string()),
    portalSlug: v.optional(v.string()),
    totalBudget: v.optional(v.number()),
    currencyCode: v.optional(v.string()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    status: v.optional(campaignStatusValidator),
    clearFields: v.optional(v.array(campaignClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Campaign not found in this workspace.",
      });
    }
    if (args.brandId) {
      const brand = await ctx.db.get("brands", args.brandId);
      if (!brand || brand.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Brand not found in this workspace.",
        });
      }
    }
    const patch: Partial<Doc<"campaigns">> = applyClearFields(
      omitUndefined({
        brandId: args.brandId,
        title: args.title,
        objective: args.objective,
        briefUrl: args.briefUrl,
        portalSlug: args.portalSlug,
        totalBudget: args.totalBudget,
        currencyCode: args.currencyCode,
        startDate: args.startDate,
        endDate: args.endDate,
        status: args.status,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Campaign title cannot be empty.",
        });
      }
      patch.title = trimmed;
    }
    if (patch.currencyCode !== undefined) {
      patch.currencyCode = patch.currencyCode.toUpperCase();
    }
    if (patch.portalSlug !== undefined) {
      const normalized = patch.portalSlug.trim();
      patch.portalSlug = normalized
        ? await resolveUniquePortalSlug(ctx, normalized, args.campaignId)
        : undefined;
    }
    await ctx.db.patch("campaigns", args.campaignId, patch);
    return {
      ok: true,
      id: args.campaignId,
      title: patch.title ?? campaign.title,
      currencyCode: patch.currencyCode ?? campaign.currencyCode,
      status: patch.status ?? campaign.status,
    };
  },
});

export const deleteCampaignInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Campaign not found in this workspace.",
      });
    }
    const linkedDeal = await ctx.db
      .query("deals")
      .withIndex("by_workspace_campaign", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
      )
      .first();
    if (linkedDeal) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Delete or reassign deals belonging to this campaign first.",
      });
    }
    const now = Date.now();
    let unlinkedTasks = 0;
    while (true) {
      const tasks = await ctx.db
        .query("tasks")
        .withIndex("by_workspace_campaign", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
        )
        .take(50);
      if (tasks.length === 0) {
        break;
      }
      for (const task of tasks) {
        await ctx.db.patch("tasks", task._id, {
          campaignId: undefined,
          updatedAt: now,
        });
        unlinkedTasks += 1;
      }
    }
    await ctx.db.delete("campaigns", args.campaignId);
    return {
      ok: true,
      id: args.campaignId,
      title: campaign.title,
      unlinkedTasks,
      deleted: true,
    };
  },
});

export const createDealInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
    name: v.string(),
    brandPrice: v.optional(v.number()),
    creatorPayout: v.optional(v.number()),
    invoiceNumber: v.optional(v.string()),
    invoiceStatus: v.optional(invoiceStatusValidator),
    invoiceDueDate: v.optional(v.string()),
    invoicePaidAt: v.optional(v.string()),
    shortlistStatus: v.optional(shortlistStatusValidator),
    brandFeedback: v.optional(v.string()),
    workflowStatus: v.optional(dealWorkflowStatusValidator),
    deliverablesSummary: v.optional(v.string()),
    timelines: v.optional(v.string()),
    paymentTerms: v.optional(v.string()),
    usageRights: v.optional(v.string()),
    exclusivity: v.optional(v.string()),
    revisionPolicy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Deal name is required.",
      });
    }
    const [campaign, creator] = await Promise.all([
      ctx.db.get("campaigns", args.campaignId),
      ctx.db.get("creators", args.creatorId),
    ]);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Campaign not found in this workspace.",
      });
    }
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Creator not found in this workspace.",
      });
    }
    const agencyMargin = computeAgencyMargin(args.brandPrice, args.creatorPayout);
    const invoiceStatus = args.invoiceStatus ?? "not_needed";
    const invoicePaidAt =
      invoiceStatus === "paid"
        ? args.invoicePaidAt?.trim() || new Date().toISOString().slice(0, 10)
        : args.invoicePaidAt?.trim() || undefined;
    const shortlistStatus = args.shortlistStatus ?? "proposed";
    const workflowStatus = args.workflowStatus ?? "drafting";

    const dealId = await ctx.db.insert("deals", {
      workspaceId: args.workspaceId,
      campaignId: args.campaignId,
      creatorId: args.creatorId,
      name,
      brandPrice: args.brandPrice,
      creatorPayout: args.creatorPayout,
      agencyMargin,
      invoiceNumber: args.invoiceNumber?.trim() || undefined,
      invoiceStatus,
      invoiceDueDate: args.invoiceDueDate?.trim() || undefined,
      invoicePaidAt,
      shortlistStatus,
      brandFeedback: args.brandFeedback?.trim() || undefined,
      workflowStatus,
      deliverablesSummary: args.deliverablesSummary?.trim() || undefined,
      timelines: args.timelines?.trim() || undefined,
      paymentTerms: args.paymentTerms?.trim() || undefined,
      usageRights: args.usageRights?.trim() || undefined,
      exclusivity: args.exclusivity?.trim() || undefined,
      revisionPolicy: args.revisionPolicy?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      id: dealId,
      name,
      campaignTitle: campaign.title,
      creatorName: creator.displayName,
      brandPrice: args.brandPrice,
      creatorPayout: args.creatorPayout,
      agencyMargin,
      workflowStatus,
      shortlistStatus,
      invoiceStatus,
    };
  },
});

export const updateDealInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    name: v.optional(v.string()),
    brandPrice: v.optional(v.number()),
    creatorPayout: v.optional(v.number()),
    invoiceNumber: v.optional(v.string()),
    invoiceStatus: v.optional(invoiceStatusValidator),
    invoiceDueDate: v.optional(v.string()),
    invoicePaidAt: v.optional(v.string()),
    shortlistStatus: v.optional(shortlistStatusValidator),
    brandFeedback: v.optional(v.string()),
    workflowStatus: v.optional(dealWorkflowStatusValidator),
    deliverablesSummary: v.optional(v.string()),
    timelines: v.optional(v.string()),
    paymentTerms: v.optional(v.string()),
    usageRights: v.optional(v.string()),
    exclusivity: v.optional(v.string()),
    revisionPolicy: v.optional(v.string()),
    clearFields: v.optional(v.array(dealClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Deal not found in this workspace.",
      });
    }
    const cleared = new Set(args.clearFields ?? []);
    const nextBrandPrice = cleared.has("brandPrice")
      ? undefined
      : args.brandPrice !== undefined
        ? args.brandPrice
        : deal.brandPrice;
    const nextCreatorPayout = cleared.has("creatorPayout")
      ? undefined
      : args.creatorPayout !== undefined
        ? args.creatorPayout
        : deal.creatorPayout;
    const nextMargin = computeAgencyMargin(nextBrandPrice, nextCreatorPayout);

    const patch: Partial<Doc<"deals">> = applyClearFields(
      omitUndefined({
        name: args.name,
        brandPrice: args.brandPrice,
        creatorPayout: args.creatorPayout,
        invoiceNumber: args.invoiceNumber,
        invoiceStatus: args.invoiceStatus,
        invoiceDueDate: args.invoiceDueDate,
        invoicePaidAt: args.invoicePaidAt,
        shortlistStatus: args.shortlistStatus,
        brandFeedback: args.brandFeedback,
        workflowStatus: args.workflowStatus,
        deliverablesSummary: args.deliverablesSummary,
        timelines: args.timelines,
        paymentTerms: args.paymentTerms,
        usageRights: args.usageRights,
        exclusivity: args.exclusivity,
        revisionPolicy: args.revisionPolicy,
        agencyMargin: nextMargin,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (cleared.has("brandPrice") || cleared.has("creatorPayout")) {
      patch.agencyMargin = nextMargin;
    }
    if (args.invoiceStatus === "paid" && !cleared.has("invoicePaidAt")) {
      patch.invoicePaidAt =
        args.invoicePaidAt?.trim() ||
        deal.invoicePaidAt ||
        new Date().toISOString().slice(0, 10);
    }
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Deal name cannot be empty.",
        });
      }
      patch.name = trimmed;
    }
    await ctx.db.patch("deals", args.dealId, patch);
    return {
      ok: true,
      id: args.dealId,
      name: patch.name ?? deal.name,
      brandPrice: nextBrandPrice,
      creatorPayout: nextCreatorPayout,
      agencyMargin: nextMargin,
      workflowStatus: patch.workflowStatus ?? deal.workflowStatus,
      shortlistStatus: patch.shortlistStatus ?? deal.shortlistStatus,
      invoiceStatus: patch.invoiceStatus ?? deal.invoiceStatus,
    };
  },
});

export const deleteDealInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
  },
  handler: async (ctx, args) => {
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Deal not found in this workspace.",
      });
    }
    let deletedContracts = 0;
    while (true) {
      const contracts = await ctx.db
        .query("contracts")
        .withIndex("by_workspace_deal", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId),
        )
        .take(50);
      if (contracts.length === 0) {
        break;
      }
      for (const contract of contracts) {
        if (contract.draftStorageId) {
          await ctx.storage.delete(contract.draftStorageId);
        }
        if (contract.signedStorageId) {
          await ctx.storage.delete(contract.signedStorageId);
        }
        await ctx.db.delete("contracts", contract._id);
        deletedContracts += 1;
      }
    }
    const now = Date.now();
    let unlinkedTasks = 0;
    while (true) {
      const tasks = await ctx.db
        .query("tasks")
        .withIndex("by_workspace_deal", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId),
        )
        .take(50);
      if (tasks.length === 0) {
        break;
      }
      for (const task of tasks) {
        await ctx.db.patch("tasks", task._id, {
          dealId: undefined,
          updatedAt: now,
        });
        unlinkedTasks += 1;
      }
    }
    if (deal.invoiceStorageId) {
      await ctx.storage.delete(deal.invoiceStorageId);
    }
    await ctx.db.delete("deals", args.dealId);
    return {
      ok: true,
      id: args.dealId,
      name: deal.name,
      deletedContracts,
      unlinkedTasks,
      deleted: true,
    };
  },
});

export const createContractInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    title: v.string(),
    contractType: v.optional(contractTypeValidator),
    signerType: v.optional(contractSignerTypeValidator),
    signerName: v.optional(v.string()),
    signerEmail: v.optional(v.string()),
    version: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Contract title is required.",
      });
    }
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Deal not found in this workspace.",
      });
    }
    const contractType = args.contractType ?? "light_agreement";
    const signerType = args.signerType ?? "creator";
    const contractId = await ctx.db.insert("contracts", {
      workspaceId: args.workspaceId,
      dealId: args.dealId,
      title,
      contractType,
      status: "draft",
      signerType,
      signerName: args.signerName?.trim() || undefined,
      signerEmail: args.signerEmail?.trim() || undefined,
      version: args.version?.trim() || "1.0",
      notes: args.notes?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { ok: true, id: contractId, title, status: "draft" as const };
  },
});

export const updateContractInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
    title: v.optional(v.string()),
    contractType: v.optional(contractTypeValidator),
    signerType: v.optional(contractSignerTypeValidator),
    signerName: v.optional(v.string()),
    signerEmail: v.optional(v.string()),
    version: v.optional(v.string()),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(contractClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Contract not found in this workspace.",
      });
    }
    const patch: Partial<Doc<"contracts">> = applyClearFields<
      Doc<"contracts">,
      "signerName" | "signerEmail" | "version" | "notes"
    >(
      omitUndefined({
        title: args.title,
        contractType: args.contractType,
        signerType: args.signerType,
        signerName: args.signerName,
        signerEmail: args.signerEmail,
        version: args.version,
        notes: args.notes,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Contract title cannot be empty.",
        });
      }
      patch.title = trimmed;
    }
    await ctx.db.patch("contracts", args.contractId, patch);
    return {
      ok: true,
      id: args.contractId,
      title: patch.title ?? contract.title,
      status: contract.status,
    };
  },
});

export const transitionContractStatusInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
    action: contractTransitionActionValidator,
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Contract not found in this workspace.",
      });
    }
    const now = Date.now();
    if (args.action === "mark_sent") {
      if (contract.status !== "draft") {
        throw new ConvexError({
          code: "CONFLICT",
          message: "Only draft contracts can be marked as sent.",
        });
      }
      await ctx.db.patch("contracts", args.contractId, {
        status: "sent",
        sentAt: now,
        updatedAt: now,
      });
      const deal = await ctx.db.get("deals", contract.dealId);
      if (deal && canAdvanceDealWorkflow(deal.workflowStatus, "contract_sent")) {
        await ctx.db.patch("deals", contract.dealId, {
          workflowStatus: "contract_sent",
          updatedAt: now,
        });
      }
      return {
        ok: true,
        id: args.contractId,
        title: contract.title,
        status: "sent" as const,
      };
    }

    if (args.action === "mark_signed") {
      if (contract.status !== "draft" && contract.status !== "sent") {
        throw new ConvexError({
          code: "CONFLICT",
          message: "Only draft or sent contracts can be marked as signed.",
        });
      }
      await ctx.db.patch("contracts", args.contractId, {
        status: "signed",
        signedAt: now,
        updatedAt: now,
      });
      const deal = await ctx.db.get("deals", contract.dealId);
      if (deal && canAdvanceDealWorkflow(deal.workflowStatus, "contract_signed")) {
        await ctx.db.patch("deals", contract.dealId, {
          workflowStatus: "contract_signed",
          updatedAt: now,
        });
      }
      return {
        ok: true,
        id: args.contractId,
        title: contract.title,
        status: "signed" as const,
      };
    }

    if (contract.status === "signed") {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Signed contracts cannot be changed to declined, voided, or failed.",
      });
    }
    const statusMap = {
      decline: "declined",
      void: "voided",
      fail: "failed",
    } as const;
    const nextStatus = statusMap[args.action];
    await ctx.db.patch("contracts", args.contractId, {
      status: nextStatus,
      updatedAt: now,
    });
    return {
      ok: true,
      id: args.contractId,
      title: contract.title,
      status: nextStatus,
    };
  },
});

export const deleteContractInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Contract not found in this workspace.",
      });
    }
    if (contract.draftStorageId) {
      await ctx.storage.delete(contract.draftStorageId);
    }
    if (contract.signedStorageId) {
      await ctx.storage.delete(contract.signedStorageId);
    }
    await ctx.db.delete("contracts", args.contractId);
    return {
      ok: true,
      id: args.contractId,
      title: contract.title,
      deleted: true,
    };
  },
});

export const updateTaskInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    taskId: v.id("tasks"),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
    assigneeUserId: v.optional(v.id("users")),
    title: v.optional(v.string()),
    status: v.optional(taskStatusValidator),
    priority: v.optional(taskPriorityValidator),
    dueDate: v.optional(v.string()),
    body: v.optional(v.string()),
    clearFields: v.optional(v.array(taskClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const task = await ctx.db.get("tasks", args.taskId);
    if (!task || task.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Task not found in this workspace.",
      });
    }
    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Campaign not found in this workspace.",
        });
      }
    }
    if (args.dealId) {
      const deal = await ctx.db.get("deals", args.dealId);
      if (!deal || deal.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Deal not found in this workspace.",
        });
      }
    }
    if (args.assigneeUserId) {
      const member = await ctx.db
        .query("workspaceMembers")
        .withIndex("by_workspace_user", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("userId", args.assigneeUserId!),
        )
        .unique();
      if (!member) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Assignee is not in this workspace.",
        });
      }
    }
    const patch: Partial<Doc<"tasks">> = applyClearFields(
      omitUndefined({
        campaignId: args.campaignId,
        dealId: args.dealId,
        assigneeUserId: args.assigneeUserId,
        title: args.title,
        status: args.status,
        priority: args.priority,
        dueDate: args.dueDate,
        body: args.body,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Task title cannot be empty.",
        });
      }
      patch.title = trimmed;
    }
    await ctx.db.patch("tasks", args.taskId, patch);
    return {
      ok: true,
      id: args.taskId,
      title: patch.title ?? task.title,
      status: patch.status ?? task.status,
      priority: patch.priority ?? task.priority,
    };
  },
});

export const deleteTaskInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    taskId: v.id("tasks"),
  },
  handler: async (ctx, args) => {
    const task = await ctx.db.get("tasks", args.taskId);
    if (!task || task.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Task not found in this workspace.",
      });
    }
    await ctx.db.delete("tasks", args.taskId);
    return { ok: true, id: args.taskId, title: task.title, deleted: true };
  },
});

export const createEmailTemplateInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
    subject: v.string(),
    body: v.string(),
    audience: emailTemplateAudienceValidator,
    stage: v.optional(emailTemplateStageValidator),
    isActive: v.optional(v.boolean()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Template name is required.",
      });
    }
    const stage = args.stage ?? "outreach";
    const templateId = await ctx.db.insert("emailTemplates", {
      workspaceId: args.workspaceId,
      name,
      subject: args.subject.trim(),
      body: args.body,
      audience: args.audience,
      stage,
      isActive: args.isActive ?? true,
      notes: args.notes?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { ok: true, id: templateId, name, audience: args.audience, stage };
  },
});

export const updateEmailTemplateInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("emailTemplates"),
    name: v.optional(v.string()),
    subject: v.optional(v.string()),
    body: v.optional(v.string()),
    audience: v.optional(emailTemplateAudienceValidator),
    stage: v.optional(emailTemplateStageValidator),
    isActive: v.optional(v.boolean()),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(v.literal("notes"))),
  },
  handler: async (ctx, args) => {
    const template = await ctx.db.get("emailTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Email template not found in this workspace.",
      });
    }
    const patch: Partial<Doc<"emailTemplates">> = applyClearFields<
      Doc<"emailTemplates">,
      "notes"
    >(
      omitUndefined({
        name: args.name,
        subject: args.subject,
        body: args.body,
        audience: args.audience,
        stage: args.stage,
        isActive: args.isActive,
        notes: args.notes,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Template name cannot be empty.",
        });
      }
      patch.name = trimmed;
    }
    await ctx.db.patch("emailTemplates", args.templateId, patch);
    return {
      ok: true,
      id: args.templateId,
      name: patch.name ?? template.name,
      audience: patch.audience ?? template.audience,
      stage: patch.stage ?? template.stage,
    };
  },
});

export const deleteEmailTemplateInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("emailTemplates"),
  },
  handler: async (ctx, args) => {
    const template = await ctx.db.get("emailTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Email template not found in this workspace.",
      });
    }
    const now = Date.now();
    let unlinkedBrands = 0;
    while (true) {
      const linkedBrands = await ctx.db
        .query("brands")
        .withIndex("by_workspace_email_template", (q) =>
          q
            .eq("workspaceId", args.workspaceId)
            .eq("emailTemplateId", args.templateId),
        )
        .take(50);
      if (linkedBrands.length === 0) {
        break;
      }
      for (const brand of linkedBrands) {
        await ctx.db.patch("brands", brand._id, {
          emailTemplateId: undefined,
          updatedAt: now,
        });
        unlinkedBrands += 1;
      }
    }
    let unlinkedCreators = 0;
    while (true) {
      const linkedCreators = await ctx.db
        .query("creators")
        .withIndex("by_workspace_email_template", (q) =>
          q
            .eq("workspaceId", args.workspaceId)
            .eq("emailTemplateId", args.templateId),
        )
        .take(50);
      if (linkedCreators.length === 0) {
        break;
      }
      for (const creator of linkedCreators) {
        await ctx.db.patch("creators", creator._id, {
          emailTemplateId: undefined,
          updatedAt: now,
        });
        unlinkedCreators += 1;
      }
    }
    await ctx.db.delete("emailTemplates", args.templateId);
    return {
      ok: true,
      id: args.templateId,
      name: template.name,
      unlinkedBrands,
      unlinkedCreators,
      deleted: true,
    };
  },
});

export const updateEmailDraftInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
    audience: v.optional(aiDraftAudienceValidator),
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    subject: v.optional(v.string()),
    body: v.optional(v.string()),
    clearFields: v.optional(v.array(emailDraftClearableFieldValidator)),
  },
  handler: async (ctx, args) => {
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Email draft not found in this workspace.",
      });
    }
    if (args.brandId) {
      const brand = await ctx.db.get("brands", args.brandId);
      if (!brand || brand.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Brand not found in this workspace.",
        });
      }
    }
    if (args.creatorId) {
      const creator = await ctx.db.get("creators", args.creatorId);
      if (!creator || creator.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Creator not found in this workspace.",
        });
      }
    }
    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Campaign not found in this workspace.",
        });
      }
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found in this workspace.",
        });
      }
    }
    const patch: Partial<Doc<"aiDrafts">> = applyClearFields(
      omitUndefined({
        audience: args.audience,
        brandId: args.brandId,
        creatorId: args.creatorId,
        campaignId: args.campaignId,
        emailTemplateId: args.emailTemplateId,
        recipientName: args.recipientName,
        recipientEmail: args.recipientEmail,
        subject: args.subject,
        body: args.body,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.subject !== undefined) {
      const trimmed = patch.subject.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Draft subject cannot be empty.",
        });
      }
      patch.subject = trimmed;
    }
    if (patch.body !== undefined) {
      const trimmed = patch.body.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Draft body cannot be empty.",
        });
      }
      patch.body = trimmed;
    }
    await ctx.db.patch("aiDrafts", args.draftId, patch);
    return {
      ok: true,
      id: args.draftId,
      subject: patch.subject ?? draft.subject,
      status: draft.status,
    };
  },
});

export const archiveEmailDraftInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Email draft not found in this workspace.",
      });
    }
    await ctx.db.patch("aiDrafts", args.draftId, {
      status: "archived",
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      id: args.draftId,
      subject: draft.subject,
      status: "archived" as const,
    };
  },
});

export const deleteEmailDraftInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Email draft not found in this workspace.",
      });
    }
    await ctx.db.delete("aiDrafts", args.draftId);
    return {
      ok: true,
      id: args.draftId,
      subject: draft.subject,
      deleted: true,
    };
  },
});

// ============================================================================
// Tool factory (workspaceId and userId are strictly closed over server-side)
// ============================================================================

export function createCrmTools(params: {
  workspaceId: Id<"workspaces">;
  userId: Id<"users">;
  threadId?: string;
  supermemoryApiKey?: string;
}) {
  const { workspaceId, userId, threadId, supermemoryApiKey } = params;

  const baseTools = {
    getDashboardSummary: createTool({
      description:
        "Get live workspace revenue operations KPIs: pipeline value, expected margin, overdue revenue, overdue invoice count, active campaigns, open deals, open tasks, and entity counts.",
      inputSchema: z.object({}),
      execute: async (ctx: ToolCtx) => {
        return await ctx.runQuery(
          internal.crmAgentTools.getDashboardSummaryInternal,
          { workspaceId },
        );
      },
    }),

    searchCrm: createTool({
      description:
        "Search across brands, creators, and campaigns in the active workspace by keyword.",
      inputSchema: z.object({
        term: z.string().min(1).max(120).describe("Search keyword or entity name"),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.searchCrmInternal, {
          workspaceId,
          term: input.term,
        });
      },
    }),

    listBrands: createTool({
      description: "List brands in the active workspace, optionally filtered by status.",
      inputSchema: z.object({
        status: z
          .enum([
            "prospect",
            "qualified",
            "proposal_sent",
            "negotiation",
            "active_client",
            "dormant",
          ])
          .optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.listBrandsInternal, {
          workspaceId,
          status: input.status,
          limit: input.limit,
        });
      },
    }),

    listCreators: createTool({
      description:
        "List creators in the active workspace, optionally filtered by status, platform, or category.",
      inputSchema: z.object({
        status: z
          .enum([
            "collected",
            "vetted",
            "contacted",
            "replied",
            "onboarded",
            "blacklisted",
          ])
          .optional(),
        platform: z
          .enum([
            "instagram",
            "tiktok",
            "youtube",
            "twitch",
            "x",
            "facebook",
            "other",
          ])
          .optional(),
        category: z
          .enum([
            "beauty",
            "fashion",
            "fitness",
            "gaming",
            "lifestyle",
            "tech",
            "travel",
            "food",
            "other",
          ])
          .optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.listCreatorsInternal, {
          workspaceId,
          status: input.status,
          platform: input.platform,
          category: input.category,
          limit: input.limit,
        });
      },
    }),

    listCampaigns: createTool({
      description:
        "List campaigns in the active workspace, optionally filtered by status or brandId.",
      inputSchema: z.object({
        status: z.enum(["drafting", "active", "completed", "on_hold"]).optional(),
        brandId: z.string().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.listCampaignsInternal, {
          workspaceId,
          status: input.status,
          brandId: input.brandId as Id<"brands"> | undefined,
          limit: input.limit,
        });
      },
    }),

    getCampaignDetail: createTool({
      description:
        "Get detailed rollups for one campaign including budget utilization, projected/paid agency margin, shortlist approval counts, deals, and tasks.",
      inputSchema: z.object({
        campaignId: z.string().min(1).describe("The campaign ID"),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runQuery(
            internal.crmAgentTools.getCampaignDetailInternal,
            {
              workspaceId,
              campaignId: input.campaignId as Id<"campaigns">,
            },
          );
        } catch {
          return { error: "Campaign not found in this workspace." };
        }
      },
    }),

    listDeals: createTool({
      description:
        "List deals with pricing, agency margin, workflow status, shortlist approval status, invoice status, and brand feedback.",
      inputSchema: z.object({
        campaignId: z.string().optional(),
        creatorId: z.string().optional(),
        workflowStatus: z
          .enum([
            "drafting",
            "contract_sent",
            "contract_signed",
            "product_shipped",
            "draft_received",
            "live",
            "completed",
          ])
          .optional(),
        invoiceStatus: z
          .enum([
            "not_needed",
            "draft",
            "generated",
            "sent",
            "paid",
            "overdue",
            "cancelled",
          ])
          .optional(),
        shortlistStatus: z
          .enum(["proposed", "brand_approved", "rejected"])
          .optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.listDealsInternal, {
          workspaceId,
          campaignId: input.campaignId as Id<"campaigns"> | undefined,
          creatorId: input.creatorId as Id<"creators"> | undefined,
          workflowStatus: input.workflowStatus,
          invoiceStatus: input.invoiceStatus,
          shortlistStatus: input.shortlistStatus,
          limit: input.limit,
        });
      },
    }),

    listContracts: createTool({
      description: "List contracts in the active workspace, optionally filtered by dealId or status.",
      inputSchema: z.object({
        dealId: z.string().optional(),
        status: z
          .enum(["draft", "sent", "signed", "declined", "voided", "failed"])
          .optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.listContractsInternal, {
          workspaceId,
          dealId: input.dealId as Id<"deals"> | undefined,
          status: input.status,
          limit: input.limit,
        });
      },
    }),

    listTasks: createTool({
      description: "List tasks in the active workspace, optionally filtered by status, campaignId, or dealId.",
      inputSchema: z.object({
        status: z.enum(["todo", "in_progress", "done"]).optional(),
        campaignId: z.string().optional(),
        dealId: z.string().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(internal.crmAgentTools.listTasksInternal, {
          workspaceId,
          status: input.status,
          campaignId: input.campaignId as Id<"campaigns"> | undefined,
          dealId: input.dealId as Id<"deals"> | undefined,
          limit: input.limit,
        });
      },
    }),

    listEmailTemplates: createTool({
      description: "List reusable outreach email templates in the workspace.",
      inputSchema: z.object({
        audience: z.enum(["brand", "creator", "both"]).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(
          internal.crmAgentTools.listEmailTemplatesInternal,
          {
            workspaceId,
            audience: input.audience,
            limit: input.limit,
          },
        );
      },
    }),

    listEmailDrafts: createTool({
      description: "List saved email drafts in the workspace.",
      inputSchema: z.object({
        status: z.enum(["draft", "sent", "archived"]).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        return await ctx.runQuery(
          internal.crmAgentTools.listEmailDraftsInternal,
          {
            workspaceId,
            status: input.status,
            limit: input.limit,
          },
        );
      },
    }),

    researchWeb: createTool({
      description:
        "Research public web pages for a brand, creator, or market topic. Optionally provide a specific URL to read directly.",
      inputSchema: z.object({
        query: z.string().min(2).max(200).optional(),
        url: z.string().optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        const results: Array<{ title: string; url: string; excerpt: string }> = [];
        try {
          if (input.url && isSafeHttpUrl(input.url)) {
            const doc = await firecrawl.scrape(ctx, input.url.trim(), {
              formats: ["markdown"],
              onlyMainContent: true,
              maxAge: 3_600_000,
            });
            const url =
              doc.metadata?.sourceURL?.trim() ||
              doc.metadata?.url?.trim() ||
              input.url.trim();
            if (isSafeHttpUrl(url)) {
              results.push({
                title: doc.metadata?.title?.trim() || url,
                url,
                excerpt: (doc.markdown ?? doc.metadata?.description ?? "").slice(
                  0,
                  MAX_WEB_SNIPPET_CHARS,
                ),
              });
            }
          }

          if (input.query?.trim()) {
            const searchRes = await firecrawl.search(ctx, input.query.trim(), {
              limit: 4,
              scrapeOptions: {
                formats: ["markdown"],
                onlyMainContent: true,
              },
            });
            for (const item of searchRes.web ?? []) {
              const formatted = formatSearchItem(
                item as SearchResult | Record<string, unknown>,
              );
              if (formatted) {
                results.push(formatted);
              }
            }
          }

          return {
            ok: true,
            count: results.length,
            results: results.slice(0, 5),
          };
        } catch {
          return {
            ok: false,
            error: "Web research is temporarily unavailable. Please try again shortly.",
            results: [],
          };
        }
      },
    }),

    mapSite: createTool({
      description:
        "Discover URLs across a brand or creator website domain without running a full crawl. Optionally filter by keyword such as 'ambassador', 'press', 'media-kit', or 'products'.",
      inputSchema: z.object({
        url: z.string().min(4).max(300).describe("HTTP(S) website URL or domain root"),
        search: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe("Optional keyword to prioritize matching pages"),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        const targetUrl = input.url.trim();
        if (!isSafeHttpUrl(targetUrl)) {
          return {
            ok: false,
            error: "Please provide a valid HTTP or HTTPS website URL.",
            links: [],
          };
        }
        const limit = Math.min(Math.max(Math.round(input.limit ?? 30), 1), 100);
        try {
          const result = await firecrawl.map(ctx, targetUrl, {
            ...(input.search?.trim() ? { search: input.search.trim() } : {}),
            limit,
            ignoreQueryParameters: true,
          });
          const links = result.links
            .filter((item) => isSafeHttpUrl(item.url))
            .slice(0, limit)
            .map((item) => ({
              url: item.url.trim(),
              ...(item.title?.trim() ? { title: item.title.trim().slice(0, 140) } : {}),
              ...(item.description?.trim()
                ? { description: item.description.trim().slice(0, 220) }
                : {}),
            }));
          return {
            ok: true,
            count: links.length,
            links,
          };
        } catch {
          return {
            ok: false,
            error: "Could not map pages on this website right now. Please try again shortly.",
            links: [],
          };
        }
      },
    }),

    extractStructuredPage: createTool({
      description:
        "Extract structured details, a concise summary, and optional brand styling cues from a specific webpage URL (such as a media kit, product page, or partnership page). Never modifies CRM records automatically.",
      inputSchema: z.object({
        url: z.string().min(4).max(300).describe("HTTP(S) URL to inspect"),
        prompt: z
          .string()
          .min(4)
          .max(500)
          .describe("What structured fields to extract from the page"),
        includeBranding: z
          .boolean()
          .optional()
          .describe("Set true to also extract brand identity cues"),
      }),
      execute: async (ctx: ToolCtx, input) => {
        const targetUrl = input.url.trim();
        if (!isSafeHttpUrl(targetUrl)) {
          return {
            ok: false,
            error: "Please provide a valid HTTP or HTTPS webpage URL.",
          };
        }
        const formats: Format[] = [
          "summary",
          { type: "json", prompt: input.prompt.trim() },
        ];
        if (input.includeBranding) {
          formats.push("branding");
        }
        try {
          const doc = await firecrawl.scrape(ctx, targetUrl, {
            formats,
            onlyMainContent: true,
            maxAge: 3_600_000,
          });
          const resolvedUrl =
            doc.metadata?.sourceURL?.trim() ||
            doc.metadata?.url?.trim() ||
            targetUrl;
          return {
            ok: true,
            url: isSafeHttpUrl(resolvedUrl) ? resolvedUrl : targetUrl,
            title: doc.metadata?.title?.trim() || targetUrl,
            summary: doc.summary?.trim().slice(0, 1_500) ?? null,
            extracted: doc.json ?? null,
            ...(input.includeBranding && doc.branding !== undefined
              ? { branding: doc.branding }
              : {}),
          };
        } catch {
          return {
            ok: false,
            error: "Could not extract details from that webpage right now. Please try again shortly.",
          };
        }
      },
    }),

    startSiteCrawl: createTool({
      description:
        "Start a durable multi-page site scan for a brand or creator website (capped at 25 pages, max 2 active scans per workspace). Progress appears live in the Copilot panel and generates a digest when complete.",
      inputSchema: z.object({
        url: z.string().min(4).max(300).describe("Starting HTTP(S) URL for the site scan"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_CRAWL_PAGES)
          .optional()
          .describe(`Maximum pages to scan (1-${MAX_CRAWL_PAGES}, default ${DEFAULT_CRAWL_PAGES})`),
        includePaths: z.array(z.string().min(1).max(120)).max(10).optional(),
        excludePaths: z.array(z.string().min(1).max(120)).max(10).optional(),
        targetType: z.enum(["brand", "creator", "general"]).optional(),
        brandId: z.string().optional(),
        creatorId: z.string().optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        const result = await ctx.runAction(
          internal.firecrawlCrawls.startCrawlInternal,
          {
            workspaceId,
            userId,
            url: input.url,
            limit: clampCrawlLimit(input.limit),
            includePaths: input.includePaths,
            excludePaths: input.excludePaths,
            targetType: input.targetType ?? "general",
            brandId: input.brandId as Id<"brands"> | undefined,
            creatorId: input.creatorId as Id<"creators"> | undefined,
            threadId,
          },
        );
        if (!result.ok) {
          return {
            ok: false,
            error: result.error,
          };
        }
        return {
          ok: true,
          crawlId: result.crawlId,
          url: result.url,
          status: result.status,
          limit: result.limit,
          summary: `Started site scan for ${result.url} (up to ${result.limit} pages).`,
        };
      },
    }),

    getSiteCrawlStatus: createTool({
      description:
        "Check live progress, stored summary, and bounded page excerpts for a workspace site scan by crawlId.",
      inputSchema: z.object({
        crawlId: z.string().min(1).describe("The site scan crawlId"),
        pageLimit: z.number().int().min(1).max(20).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        const result = await ctx.runQuery(
          internal.firecrawlCrawls.getCrawlWithPagesInternal,
          {
            workspaceId,
            crawlId: input.crawlId,
            pageLimit: input.pageLimit ?? 10,
          },
        );
        if (!result) {
          return {
            ok: false,
            error: "Site scan not found in this workspace.",
          };
        }
        return {
          ok: true,
          crawl: {
            crawlId: result.crawl.crawlId,
            url: result.crawl.url,
            targetType: result.crawl.targetType,
            status: result.crawl.status,
            pageCount: result.crawl.pageCount,
            total: result.crawl.total,
            summary: result.crawl.summary,
            error: result.crawl.error,
          },
          pages: result.pages,
          count: result.pages.length,
        };
      },
    }),

    cancelSiteCrawl: createTool({
      description: "Cancel an active site scan belonging to this workspace.",
      inputSchema: z.object({
        crawlId: z.string().min(1).describe("The active site scan crawlId"),
      }),
      execute: async (ctx: ToolCtx, input) => {
        const result = await ctx.runAction(
          internal.firecrawlCrawls.cancelCrawlInternal,
          {
            workspaceId,
            crawlId: input.crawlId,
          },
        );
        return {
          ok: result.ok,
          status: result.status,
          message: result.message,
        };
      },
    }),

    lookupCreatorSocialProfile: createTool({
      description:
        "Look up live public creator social profile metrics on TikTok, Instagram, or YouTube from a handle or profile URL.",
      inputSchema: z.object({
        platform: z.enum(["tiktok", "instagram", "youtube"]),
        handleOrUrl: z.string().min(2).max(200),
      }),
      execute: async (_ctx: ToolCtx, input) => {
        if (input.platform === "tiktok") {
          return await lookupTikTokProfile(input.handleOrUrl);
        }
        if (input.platform === "instagram") {
          return await lookupInstagramProfile(input.handleOrUrl);
        }
        return await lookupYouTubeChannel(input.handleOrUrl);
      },
    }),

    findVerifiedBrandEmail: createTool({
      description:
        "Find and verify a brand contact work email for a person and domain. Only treat an email as confirmed when verified is true.",
      inputSchema: z.object({
        domain: z.string().min(3).max(120),
        fullName: z.string().optional(),
        firstName: z.string().optional(),
        lastName: z.string().optional(),
      }),
      execute: async (_ctx: ToolCtx, input) => {
        return await findVerifiedBrandEmail(input);
      },
    }),

    lookupBrandMetaAds: createTool({
      description:
        "Check active Meta Ad Library ads currently run by a brand advertiser.",
      inputSchema: z.object({
        brandName: z.string().min(1).max(120),
        domain: z.string().optional(),
        country: z.string().optional(),
      }),
      execute: async (_ctx: ToolCtx, input) => {
        return await lookupBrandMetaAds(input);
      },
    }),

    saveEmailDraft: createTool({
      description:
        "Save an outreach email draft in the workspace drafts inbox for human review. Never sends email automatically.",
      inputSchema: z.object({
        audience: z.enum(["brand", "creator"]),
        subject: z.string().min(1).max(240),
        body: z.string().min(1).max(8_000),
        recipientName: z.string().optional(),
        recipientEmail: z.string().optional(),
        brandId: z.string().optional(),
        creatorId: z.string().optional(),
        campaignId: z.string().optional(),
        emailTemplateId: z.string().optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.saveEmailDraftInternal,
            {
              workspaceId,
              userId,
              audience: input.audience,
              subject: input.subject,
              body: input.body,
              recipientName: input.recipientName,
              recipientEmail: input.recipientEmail,
              brandId: input.brandId as Id<"brands"> | undefined,
              creatorId: input.creatorId as Id<"creators"> | undefined,
              campaignId: input.campaignId as Id<"campaigns"> | undefined,
              emailTemplateId: input.emailTemplateId as
                | Id<"emailTemplates">
                | undefined,
            },
          );
        } catch {
          return {
            ok: false,
            error: "Could not save the email draft with the provided links.",
          };
        }
      },
    }),

    createTask: createTool({
      description:
        "Create a follow-up task in the active workspace, optionally linked to a campaign or deal.",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
        status: z.enum(["todo", "in_progress", "done"]).optional(),
        dueDate: z
          .string()
          .optional()
          .describe("Optional due date in YYYY-MM-DD format"),
        body: z.string().max(2_000).optional(),
        campaignId: z.string().optional(),
        dealId: z.string().optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.createTaskInternal,
            {
              workspaceId,
              userId,
              title: input.title,
              priority: input.priority,
              status: input.status,
              dueDate: input.dueDate,
              body: input.body,
              campaignId: input.campaignId as Id<"campaigns"> | undefined,
              dealId: input.dealId as Id<"deals"> | undefined,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(
              error,
              "Could not create the task with the provided details.",
            ),
          };
        }
      },
    }),

    createBrand: createTool({
      description: "Create a new brand account or prospect in the active workspace.",
      inputSchema: z.object({
        name: z.string().min(1).max(160),
        website: z.string().optional(),
        industry: z.string().optional(),
        subNiche: z.string().optional(),
        region: z.string().optional(),
        instagramUrl: z.string().optional(),
        linkedInUrl: z.string().optional(),
        billingAddress: addressSchema.optional(),
        contactName: z.string().optional(),
        contactTitle: z.string().optional(),
        contactEmail: z.string().optional(),
        status: z
          .enum([
            "prospect",
            "qualified",
            "proposal_sent",
            "negotiation",
            "active_client",
            "dormant",
          ])
          .optional(),
        replyStatus: z
          .enum([
            "not_contacted",
            "contacted",
            "replied",
            "not_interested",
            "bounced",
          ])
          .optional(),
        emailTemplateId: z.string().optional(),
        notes: z.string().max(4_000).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.createBrandInternal,
            {
              workspaceId,
              name: input.name,
              website: input.website,
              industry: input.industry,
              subNiche: input.subNiche,
              region: input.region,
              instagramUrl: input.instagramUrl,
              linkedInUrl: input.linkedInUrl,
              billingAddress: input.billingAddress,
              contactName: input.contactName,
              contactTitle: input.contactTitle,
              contactEmail: input.contactEmail,
              status: input.status,
              replyStatus: input.replyStatus,
              emailTemplateId: input.emailTemplateId as
                | Id<"emailTemplates">
                | undefined,
              notes: input.notes,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not create the brand."),
          };
        }
      },
    }),

    updateBrand: createTool({
      description:
        "Update an existing brand in the active workspace. Omitted fields are preserved; pass field names in clearFields to remove optional values.",
      inputSchema: z.object({
        brandId: z.string().min(1),
        name: z.string().min(1).max(160).optional(),
        website: z.string().optional(),
        industry: z.string().optional(),
        subNiche: z.string().optional(),
        region: z.string().optional(),
        instagramUrl: z.string().optional(),
        linkedInUrl: z.string().optional(),
        billingAddress: addressSchema.optional(),
        contactName: z.string().optional(),
        contactTitle: z.string().optional(),
        contactEmail: z.string().optional(),
        status: z
          .enum([
            "prospect",
            "qualified",
            "proposal_sent",
            "negotiation",
            "active_client",
            "dormant",
          ])
          .optional(),
        replyStatus: z
          .enum([
            "not_contacted",
            "contacted",
            "replied",
            "not_interested",
            "bounced",
          ])
          .optional(),
        emailTemplateId: z.string().optional(),
        notes: z.string().max(4_000).optional(),
        clearFields: z
          .array(
            z.enum([
              "website",
              "industry",
              "subNiche",
              "region",
              "instagramUrl",
              "linkedInUrl",
              "billingAddress",
              "contactName",
              "contactTitle",
              "contactEmail",
              "emailTemplateId",
              "notes",
            ]),
          )
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.updateBrandInternal,
            {
              workspaceId,
              brandId: input.brandId as Id<"brands">,
              name: input.name,
              website: input.website,
              industry: input.industry,
              subNiche: input.subNiche,
              region: input.region,
              instagramUrl: input.instagramUrl,
              linkedInUrl: input.linkedInUrl,
              billingAddress: input.billingAddress,
              contactName: input.contactName,
              contactTitle: input.contactTitle,
              contactEmail: input.contactEmail,
              status: input.status,
              replyStatus: input.replyStatus,
              emailTemplateId: input.emailTemplateId as
                | Id<"emailTemplates">
                | undefined,
              notes: input.notes,
              clearFields: input.clearFields,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the brand."),
          };
        }
      },
    }),

    deleteBrand: createTool({
      description:
        "Delete a brand from the active workspace. Blocked if campaigns belong to it. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        brandId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error: "Explicit confirmation is required before deleting a brand.",
          };
        }
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.deleteBrandInternal,
            {
              workspaceId,
              brandId: input.brandId as Id<"brands">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the brand."),
          };
        }
      },
    }),

    createCreator: createTool({
      description: "Create a new creator profile in the active workspace.",
      inputSchema: z.object({
        displayName: z.string().min(1).max(160),
        legalName: z.string().optional(),
        contactEmail: z.string().optional(),
        profileUrl: z.string().optional(),
        platform: z
          .enum([
            "instagram",
            "tiktok",
            "youtube",
            "twitch",
            "x",
            "facebook",
            "other",
          ])
          .optional(),
        categories: z
          .array(
            z.enum([
              "beauty",
              "fashion",
              "fitness",
              "gaming",
              "lifestyle",
              "tech",
              "travel",
              "food",
              "other",
            ]),
          )
          .optional(),
        country: z.string().optional(),
        shippingAddress: addressSchema.optional(),
        followers: z.number().min(0).optional(),
        averageViews: z.number().min(0).optional(),
        engagementRate: z.number().min(0).max(100).optional(),
        cpm: z.number().min(0).optional(),
        estimatedCost: z.number().min(0).optional(),
        typicalPayout: z.number().min(0).optional(),
        typicalProfitMargin: z.number().optional(),
        mediaKitUrl: z.string().optional(),
        status: z
          .enum([
            "collected",
            "vetted",
            "contacted",
            "replied",
            "onboarded",
            "blacklisted",
          ])
          .optional(),
        emailTemplateId: z.string().optional(),
        notes: z.string().max(4_000).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.createCreatorInternal,
            {
              workspaceId,
              displayName: input.displayName,
              legalName: input.legalName,
              contactEmail: input.contactEmail,
              profileUrl: input.profileUrl,
              platform: input.platform,
              categories: input.categories,
              country: input.country,
              shippingAddress: input.shippingAddress,
              followers: input.followers,
              averageViews: input.averageViews,
              engagementRate: input.engagementRate,
              cpm: input.cpm,
              estimatedCost: input.estimatedCost,
              typicalPayout: input.typicalPayout,
              typicalProfitMargin: input.typicalProfitMargin,
              mediaKitUrl: input.mediaKitUrl,
              status: input.status,
              emailTemplateId: input.emailTemplateId as
                | Id<"emailTemplates">
                | undefined,
              notes: input.notes,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not create the creator."),
          };
        }
      },
    }),

    updateCreator: createTool({
      description:
        "Update an existing creator profile in the active workspace. Omitted fields are preserved; pass field names in clearFields to remove optional values.",
      inputSchema: z.object({
        creatorId: z.string().min(1),
        displayName: z.string().min(1).max(160).optional(),
        legalName: z.string().optional(),
        contactEmail: z.string().optional(),
        profileUrl: z.string().optional(),
        platform: z
          .enum([
            "instagram",
            "tiktok",
            "youtube",
            "twitch",
            "x",
            "facebook",
            "other",
          ])
          .optional(),
        categories: z
          .array(
            z.enum([
              "beauty",
              "fashion",
              "fitness",
              "gaming",
              "lifestyle",
              "tech",
              "travel",
              "food",
              "other",
            ]),
          )
          .optional(),
        country: z.string().optional(),
        shippingAddress: addressSchema.optional(),
        followers: z.number().min(0).optional(),
        averageViews: z.number().min(0).optional(),
        engagementRate: z.number().min(0).max(100).optional(),
        cpm: z.number().min(0).optional(),
        estimatedCost: z.number().min(0).optional(),
        typicalPayout: z.number().min(0).optional(),
        typicalProfitMargin: z.number().optional(),
        mediaKitUrl: z.string().optional(),
        status: z
          .enum([
            "collected",
            "vetted",
            "contacted",
            "replied",
            "onboarded",
            "blacklisted",
          ])
          .optional(),
        emailTemplateId: z.string().optional(),
        notes: z.string().max(4_000).optional(),
        clearFields: z
          .array(
            z.enum([
              "legalName",
              "contactEmail",
              "profileUrl",
              "country",
              "shippingAddress",
              "followers",
              "averageViews",
              "engagementRate",
              "cpm",
              "estimatedCost",
              "typicalPayout",
              "typicalProfitMargin",
              "mediaKitUrl",
              "emailTemplateId",
              "notes",
            ]),
          )
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.updateCreatorInternal,
            {
              workspaceId,
              creatorId: input.creatorId as Id<"creators">,
              displayName: input.displayName,
              legalName: input.legalName,
              contactEmail: input.contactEmail,
              profileUrl: input.profileUrl,
              platform: input.platform,
              categories: input.categories,
              country: input.country,
              shippingAddress: input.shippingAddress,
              followers: input.followers,
              averageViews: input.averageViews,
              engagementRate: input.engagementRate,
              cpm: input.cpm,
              estimatedCost: input.estimatedCost,
              typicalPayout: input.typicalPayout,
              typicalProfitMargin: input.typicalProfitMargin,
              mediaKitUrl: input.mediaKitUrl,
              status: input.status,
              emailTemplateId: input.emailTemplateId as
                | Id<"emailTemplates">
                | undefined,
              notes: input.notes,
              clearFields: input.clearFields,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the creator."),
          };
        }
      },
    }),

    deleteCreator: createTool({
      description:
        "Delete a creator from the active workspace. Blocked if deals reference the creator. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        creatorId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error: "Explicit confirmation is required before deleting a creator.",
          };
        }
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.deleteCreatorInternal,
            {
              workspaceId,
              creatorId: input.creatorId as Id<"creators">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the creator."),
          };
        }
      },
    }),

    createCampaign: createTool({
      description:
        "Create a new campaign linked to an existing brand in the active workspace.",
      inputSchema: z.object({
        brandId: z.string().min(1),
        title: z.string().min(1).max(200),
        objective: z.string().max(2_000).optional(),
        briefUrl: z.string().optional(),
        portalSlug: z.string().optional(),
        totalBudget: z.number().min(0).optional(),
        currencyCode: z.string().min(3).max(3).optional(),
        startDate: z.string().optional().describe("YYYY-MM-DD"),
        endDate: z.string().optional().describe("YYYY-MM-DD"),
        status: z.enum(["drafting", "active", "completed", "on_hold"]).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.createCampaignInternal,
            {
              workspaceId,
              brandId: input.brandId as Id<"brands">,
              title: input.title,
              objective: input.objective,
              briefUrl: input.briefUrl,
              portalSlug: input.portalSlug,
              totalBudget: input.totalBudget,
              currencyCode: input.currencyCode,
              startDate: input.startDate,
              endDate: input.endDate,
              status: input.status,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not create the campaign."),
          };
        }
      },
    }),

    updateCampaign: createTool({
      description:
        "Update an existing campaign in the active workspace. Omitted fields are preserved; pass field names in clearFields to remove optional values.",
      inputSchema: z.object({
        campaignId: z.string().min(1),
        brandId: z.string().optional(),
        title: z.string().min(1).max(200).optional(),
        objective: z.string().max(2_000).optional(),
        briefUrl: z.string().optional(),
        portalSlug: z.string().optional(),
        totalBudget: z.number().min(0).optional(),
        currencyCode: z.string().min(3).max(3).optional(),
        startDate: z.string().optional().describe("YYYY-MM-DD"),
        endDate: z.string().optional().describe("YYYY-MM-DD"),
        status: z.enum(["drafting", "active", "completed", "on_hold"]).optional(),
        clearFields: z
          .array(
            z.enum([
              "objective",
              "briefUrl",
              "portalSlug",
              "totalBudget",
              "startDate",
              "endDate",
            ]),
          )
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.updateCampaignInternal,
            {
              workspaceId,
              campaignId: input.campaignId as Id<"campaigns">,
              brandId: input.brandId as Id<"brands"> | undefined,
              title: input.title,
              objective: input.objective,
              briefUrl: input.briefUrl,
              portalSlug: input.portalSlug,
              totalBudget: input.totalBudget,
              currencyCode: input.currencyCode,
              startDate: input.startDate,
              endDate: input.endDate,
              status: input.status,
              clearFields: input.clearFields,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the campaign."),
          };
        }
      },
    }),

    deleteCampaign: createTool({
      description:
        "Delete a campaign from the active workspace. Blocked if deals belong to it; unlinks any tasks. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        campaignId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error: "Explicit confirmation is required before deleting a campaign.",
          };
        }
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.deleteCampaignInternal,
            {
              workspaceId,
              campaignId: input.campaignId as Id<"campaigns">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the campaign."),
          };
        }
      },
    }),

    createDeal: createTool({
      description:
        "Create a deal linking a campaign and a creator in the active workspace. Agency margin is calculated automatically from brandPrice and creatorPayout.",
      inputSchema: z.object({
        campaignId: z.string().min(1),
        creatorId: z.string().min(1),
        name: z.string().min(1).max(200),
        brandPrice: z.number().min(0).optional(),
        creatorPayout: z.number().min(0).optional(),
        invoiceNumber: z.string().optional(),
        invoiceStatus: z
          .enum([
            "not_needed",
            "draft",
            "generated",
            "sent",
            "paid",
            "overdue",
            "cancelled",
          ])
          .optional(),
        invoiceDueDate: z.string().optional().describe("YYYY-MM-DD"),
        invoicePaidAt: z.string().optional().describe("YYYY-MM-DD"),
        shortlistStatus: z
          .enum(["proposed", "brand_approved", "rejected"])
          .optional(),
        brandFeedback: z.string().max(2_000).optional(),
        workflowStatus: z
          .enum([
            "drafting",
            "contract_sent",
            "contract_signed",
            "product_shipped",
            "draft_received",
            "live",
            "completed",
          ])
          .optional(),
        deliverablesSummary: z.string().max(2_000).optional(),
        timelines: z.string().max(1_000).optional(),
        paymentTerms: z.string().max(1_000).optional(),
        usageRights: z.string().max(1_000).optional(),
        exclusivity: z.string().max(1_000).optional(),
        revisionPolicy: z.string().max(1_000).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(internal.crmAgentTools.createDealInternal, {
            workspaceId,
            campaignId: input.campaignId as Id<"campaigns">,
            creatorId: input.creatorId as Id<"creators">,
            name: input.name,
            brandPrice: input.brandPrice,
            creatorPayout: input.creatorPayout,
            invoiceNumber: input.invoiceNumber,
            invoiceStatus: input.invoiceStatus,
            invoiceDueDate: input.invoiceDueDate,
            invoicePaidAt: input.invoicePaidAt,
            shortlistStatus: input.shortlistStatus,
            brandFeedback: input.brandFeedback,
            workflowStatus: input.workflowStatus,
            deliverablesSummary: input.deliverablesSummary,
            timelines: input.timelines,
            paymentTerms: input.paymentTerms,
            usageRights: input.usageRights,
            exclusivity: input.exclusivity,
            revisionPolicy: input.revisionPolicy,
          });
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not create the deal."),
          };
        }
      },
    }),

    updateDeal: createTool({
      description:
        "Update an existing deal in the active workspace. Margin is recalculated automatically when pricing changes or is cleared; marking an invoice paid sets invoicePaidAt automatically if omitted.",
      inputSchema: z.object({
        dealId: z.string().min(1),
        name: z.string().min(1).max(200).optional(),
        brandPrice: z.number().min(0).optional(),
        creatorPayout: z.number().min(0).optional(),
        invoiceNumber: z.string().optional(),
        invoiceStatus: z
          .enum([
            "not_needed",
            "draft",
            "generated",
            "sent",
            "paid",
            "overdue",
            "cancelled",
          ])
          .optional(),
        invoiceDueDate: z.string().optional().describe("YYYY-MM-DD"),
        invoicePaidAt: z.string().optional().describe("YYYY-MM-DD"),
        shortlistStatus: z
          .enum(["proposed", "brand_approved", "rejected"])
          .optional(),
        brandFeedback: z.string().max(2_000).optional(),
        workflowStatus: z
          .enum([
            "drafting",
            "contract_sent",
            "contract_signed",
            "product_shipped",
            "draft_received",
            "live",
            "completed",
          ])
          .optional(),
        deliverablesSummary: z.string().max(2_000).optional(),
        timelines: z.string().max(1_000).optional(),
        paymentTerms: z.string().max(1_000).optional(),
        usageRights: z.string().max(1_000).optional(),
        exclusivity: z.string().max(1_000).optional(),
        revisionPolicy: z.string().max(1_000).optional(),
        clearFields: z
          .array(
            z.enum([
              "brandPrice",
              "creatorPayout",
              "invoiceNumber",
              "invoiceDueDate",
              "invoicePaidAt",
              "brandFeedback",
              "deliverablesSummary",
              "timelines",
              "paymentTerms",
              "usageRights",
              "exclusivity",
              "revisionPolicy",
            ]),
          )
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(internal.crmAgentTools.updateDealInternal, {
            workspaceId,
            dealId: input.dealId as Id<"deals">,
            name: input.name,
            brandPrice: input.brandPrice,
            creatorPayout: input.creatorPayout,
            invoiceNumber: input.invoiceNumber,
            invoiceStatus: input.invoiceStatus,
            invoiceDueDate: input.invoiceDueDate,
            invoicePaidAt: input.invoicePaidAt,
            shortlistStatus: input.shortlistStatus,
            brandFeedback: input.brandFeedback,
            workflowStatus: input.workflowStatus,
            deliverablesSummary: input.deliverablesSummary,
            timelines: input.timelines,
            paymentTerms: input.paymentTerms,
            usageRights: input.usageRights,
            exclusivity: input.exclusivity,
            revisionPolicy: input.revisionPolicy,
            clearFields: input.clearFields,
          });
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the deal."),
          };
        }
      },
    }),

    deleteDeal: createTool({
      description:
        "Delete a deal from the active workspace. Also deletes linked contracts and stored invoice/contract files and unlinks tasks. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        dealId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error: "Explicit confirmation is required before deleting a deal.",
          };
        }
        try {
          return await ctx.runMutation(internal.crmAgentTools.deleteDealInternal, {
            workspaceId,
            dealId: input.dealId as Id<"deals">,
          });
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the deal."),
          };
        }
      },
    }),

    createContract: createTool({
      description:
        "Create a draft contract linked to a deal in the active workspace.",
      inputSchema: z.object({
        dealId: z.string().min(1),
        title: z.string().min(1).max(200),
        contractType: z
          .enum(["light_agreement", "nda", "three_party"])
          .optional(),
        signerType: z.enum(["creator", "brand"]).optional(),
        signerName: z.string().optional(),
        signerEmail: z.string().optional(),
        version: z.string().optional(),
        notes: z.string().max(4_000).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.createContractInternal,
            {
              workspaceId,
              dealId: input.dealId as Id<"deals">,
              title: input.title,
              contractType: input.contractType,
              signerType: input.signerType,
              signerName: input.signerName,
              signerEmail: input.signerEmail,
              version: input.version,
              notes: input.notes,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not create the contract."),
          };
        }
      },
    }),

    updateContract: createTool({
      description:
        "Update metadata on an existing contract (title, type, signer, version, notes). Use transitionContractStatus to change contract status.",
      inputSchema: z.object({
        contractId: z.string().min(1),
        title: z.string().min(1).max(200).optional(),
        contractType: z
          .enum(["light_agreement", "nda", "three_party"])
          .optional(),
        signerType: z.enum(["creator", "brand"]).optional(),
        signerName: z.string().optional(),
        signerEmail: z.string().optional(),
        version: z.string().optional(),
        notes: z.string().max(4_000).optional(),
        clearFields: z
          .array(z.enum(["signerName", "signerEmail", "version", "notes"]))
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.updateContractInternal,
            {
              workspaceId,
              contractId: input.contractId as Id<"contracts">,
              title: input.title,
              contractType: input.contractType,
              signerType: input.signerType,
              signerName: input.signerName,
              signerEmail: input.signerEmail,
              version: input.version,
              notes: input.notes,
              clearFields: input.clearFields,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the contract."),
          };
        }
      },
    }),

    transitionContractStatus: createTool({
      description:
        "Transition a contract lifecycle status (mark_sent, mark_signed, decline, void, fail) and advance the parent deal workflow when applicable.",
      inputSchema: z.object({
        contractId: z.string().min(1),
        action: z.enum([
          "mark_sent",
          "mark_signed",
          "decline",
          "void",
          "fail",
        ]),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.transitionContractStatusInternal,
            {
              workspaceId,
              contractId: input.contractId as Id<"contracts">,
              action: input.action,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(
              error,
              "Could not transition the contract status.",
            ),
          };
        }
      },
    }),

    deleteContract: createTool({
      description:
        "Delete a contract and its attached files from the active workspace. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        contractId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error: "Explicit confirmation is required before deleting a contract.",
          };
        }
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.deleteContractInternal,
            {
              workspaceId,
              contractId: input.contractId as Id<"contracts">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the contract."),
          };
        }
      },
    }),

    updateTask: createTool({
      description:
        "Update an existing task in the active workspace. Omitted fields are preserved; pass field names in clearFields to remove optional values.",
      inputSchema: z.object({
        taskId: z.string().min(1),
        title: z.string().min(1).max(200).optional(),
        status: z.enum(["todo", "in_progress", "done"]).optional(),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
        dueDate: z.string().optional().describe("YYYY-MM-DD"),
        body: z.string().max(2_000).optional(),
        campaignId: z.string().optional(),
        dealId: z.string().optional(),
        assigneeUserId: z.string().optional(),
        clearFields: z
          .array(
            z.enum([
              "campaignId",
              "dealId",
              "assigneeUserId",
              "dueDate",
              "body",
            ]),
          )
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(internal.crmAgentTools.updateTaskInternal, {
            workspaceId,
            taskId: input.taskId as Id<"tasks">,
            title: input.title,
            status: input.status,
            priority: input.priority,
            dueDate: input.dueDate,
            body: input.body,
            campaignId: input.campaignId as Id<"campaigns"> | undefined,
            dealId: input.dealId as Id<"deals"> | undefined,
            assigneeUserId: input.assigneeUserId as Id<"users"> | undefined,
            clearFields: input.clearFields,
          });
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the task."),
          };
        }
      },
    }),

    deleteTask: createTool({
      description:
        "Delete a task from the active workspace. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        taskId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error: "Explicit confirmation is required before deleting a task.",
          };
        }
        try {
          return await ctx.runMutation(internal.crmAgentTools.deleteTaskInternal, {
            workspaceId,
            taskId: input.taskId as Id<"tasks">,
          });
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the task."),
          };
        }
      },
    }),

    createEmailTemplate: createTool({
      description: "Create a reusable outreach email template in the workspace.",
      inputSchema: z.object({
        name: z.string().min(1).max(160),
        subject: z.string().min(1).max(240),
        body: z.string().min(1).max(8_000),
        audience: z.enum(["brand", "creator", "both"]),
        stage: z
          .enum([
            "outreach",
            "follow_up",
            "proposal",
            "negotiation",
            "re_engagement",
          ])
          .optional(),
        isActive: z.boolean().optional(),
        notes: z.string().max(2_000).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.createEmailTemplateInternal,
            {
              workspaceId,
              name: input.name,
              subject: input.subject,
              body: input.body,
              audience: input.audience,
              stage: input.stage,
              isActive: input.isActive,
              notes: input.notes,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not create the email template."),
          };
        }
      },
    }),

    updateEmailTemplate: createTool({
      description:
        "Update an existing outreach email template in the active workspace.",
      inputSchema: z.object({
        templateId: z.string().min(1),
        name: z.string().min(1).max(160).optional(),
        subject: z.string().min(1).max(240).optional(),
        body: z.string().min(1).max(8_000).optional(),
        audience: z.enum(["brand", "creator", "both"]).optional(),
        stage: z
          .enum([
            "outreach",
            "follow_up",
            "proposal",
            "negotiation",
            "re_engagement",
          ])
          .optional(),
        isActive: z.boolean().optional(),
        notes: z.string().max(2_000).optional(),
        clearFields: z.array(z.enum(["notes"])).optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.updateEmailTemplateInternal,
            {
              workspaceId,
              templateId: input.templateId as Id<"emailTemplates">,
              name: input.name,
              subject: input.subject,
              body: input.body,
              audience: input.audience,
              stage: input.stage,
              isActive: input.isActive,
              notes: input.notes,
              clearFields: input.clearFields,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the email template."),
          };
        }
      },
    }),

    deleteEmailTemplate: createTool({
      description:
        "Delete an email template from the active workspace and unlink it from any brands or creators. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        templateId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error:
              "Explicit confirmation is required before deleting an email template.",
          };
        }
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.deleteEmailTemplateInternal,
            {
              workspaceId,
              templateId: input.templateId as Id<"emailTemplates">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the email template."),
          };
        }
      },
    }),

    updateEmailDraft: createTool({
      description:
        "Update an existing email draft in the active workspace. Never sends email automatically.",
      inputSchema: z.object({
        draftId: z.string().min(1),
        audience: z.enum(["brand", "creator"]).optional(),
        brandId: z.string().optional(),
        creatorId: z.string().optional(),
        campaignId: z.string().optional(),
        emailTemplateId: z.string().optional(),
        recipientName: z.string().optional(),
        recipientEmail: z.string().optional(),
        subject: z.string().min(1).max(240).optional(),
        body: z.string().min(1).max(8_000).optional(),
        clearFields: z
          .array(
            z.enum([
              "brandId",
              "creatorId",
              "campaignId",
              "emailTemplateId",
              "recipientName",
              "recipientEmail",
            ]),
          )
          .optional(),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.updateEmailDraftInternal,
            {
              workspaceId,
              draftId: input.draftId as Id<"aiDrafts">,
              audience: input.audience,
              brandId: input.brandId as Id<"brands"> | undefined,
              creatorId: input.creatorId as Id<"creators"> | undefined,
              campaignId: input.campaignId as Id<"campaigns"> | undefined,
              emailTemplateId: input.emailTemplateId as
                | Id<"emailTemplates">
                | undefined,
              recipientName: input.recipientName,
              recipientEmail: input.recipientEmail,
              subject: input.subject,
              body: input.body,
              clearFields: input.clearFields,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not update the email draft."),
          };
        }
      },
    }),

    archiveEmailDraft: createTool({
      description: "Archive an email draft in the active workspace.",
      inputSchema: z.object({
        draftId: z.string().min(1),
      }),
      execute: async (ctx: ToolCtx, input) => {
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.archiveEmailDraftInternal,
            {
              workspaceId,
              draftId: input.draftId as Id<"aiDrafts">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not archive the email draft."),
          };
        }
      },
    }),

    deleteEmailDraft: createTool({
      description:
        "Delete an email draft from the active workspace. Requires confirm: true after explicit user confirmation.",
      inputSchema: z.object({
        draftId: z.string().min(1),
        confirm: z.literal(true),
      }),
      execute: async (ctx: ToolCtx, input) => {
        if (input.confirm !== true) {
          return {
            ok: false,
            error:
              "Explicit confirmation is required before deleting an email draft.",
          };
        }
        try {
          return await ctx.runMutation(
            internal.crmAgentTools.deleteEmailDraftInternal,
            {
              workspaceId,
              draftId: input.draftId as Id<"aiDrafts">,
            },
          );
        } catch (error) {
          return {
            ok: false,
            error: extractToolError(error, "Could not delete the email draft."),
          };
        }
      },
    }),
  };

  if (!supermemoryApiKey) {
    return baseTools;
  }

  const rawSearchMemory = searchMemoriesTool(supermemoryApiKey, {
    namespace: workspaceId,
  });
  const rawAddMemory = addMemoryTool(supermemoryApiKey, {
    namespace: workspaceId,
  });

  return {
    ...baseTools,
    searchWorkspaceMemory: createTool({
      description:
        "Search saved institutional knowledge for this workspace: brand rules, tone preferences, creator constraints, pricing guardrails, and past decisions.",
      inputSchema: z.object({
        informationToGet: z.string().min(2).max(300),
        limit: z.number().int().min(1).max(10).optional(),
      }),
      execute: async (_ctx: ToolCtx, input, options) => {
        if (!rawSearchMemory.execute) {
          return { success: false, results: [] };
        }
        try {
          const result = await rawSearchMemory.execute(
            {
              informationToGet: input.informationToGet,
              includeFullDocs: false,
              limit: input.limit ?? 5,
            },
            {
              toolCallId: options.toolCallId,
              messages: options.messages,
              context: options.context,
              abortSignal: options.abortSignal,
            },
          );
          if ("success" in result && !result.success) {
            return {
              success: false,
              message: "Workspace memory is temporarily unavailable.",
              results: [],
            };
          }
          return result;
        } catch {
          return {
            success: false,
            message: "Workspace memory is temporarily unavailable.",
            results: [],
          };
        }
      },
    }),
    saveWorkspaceMemory: createTool({
      description:
        "Save a durable agency preference, brand guideline, creator constraint, or decision so it is remembered in future conversations in this workspace.",
      inputSchema: z.object({
        memory: z.string().min(3).max(1_000),
      }),
      execute: async (_ctx: ToolCtx, input, options) => {
        if (!rawAddMemory.execute) {
          return { success: false, message: "Workspace memory is unavailable." };
        }
        try {
          const result = await rawAddMemory.execute(
            { memory: input.memory },
            {
              toolCallId: options.toolCallId,
              messages: options.messages,
              context: options.context,
              abortSignal: options.abortSignal,
            },
          );
          if ("success" in result && !result.success) {
            return {
              success: false,
              message: "Could not save memory right now.",
            };
          }
          return { success: true, message: "Saved to workspace memory." };
        } catch {
          return {
            success: false,
            message: "Could not save memory right now.",
          };
        }
      },
    }),
  };
}
