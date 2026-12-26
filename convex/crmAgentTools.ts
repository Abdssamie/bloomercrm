import { createTool, type ToolCtx } from "@convex-dev/agent";
import { FirecrawlClient, type SearchResult } from "@firecrawl/firecrawl-convex";
import { addMemoryTool, searchMemoriesTool } from "@supermemory/tools/ai-sdk";
import { ConvexError, v } from "convex/values";
import { z } from "zod";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import {
  findVerifiedBrandEmail,
  lookupBrandMetaAds,
  lookupInstagramProfile,
  lookupTikTokProfile,
  lookupYouTubeChannel,
} from "./lib/treg";
import {
  aiDraftAudienceValidator,
  aiDraftStatusValidator,
  brandStatusValidator,
  campaignStatusValidator,
  contractStatusValidator,
  creatorCategoryValidator,
  creatorPlatformValidator,
  creatorStatusValidator,
  dealWorkflowStatusValidator,
  emailTemplateAudienceValidator,
  invoiceStatusValidator,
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

function isSafeHttpUrl(raw: string | undefined): raw is string {
  if (!raw) {
    return false;
  }
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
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
      model: "gemini-2.5-flash",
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

// ============================================================================
// Tool factory (workspaceId and userId are strictly closed over server-side)
// ============================================================================

export function createCrmTools(params: {
  workspaceId: Id<"workspaces">;
  userId: Id<"users">;
  supermemoryApiKey?: string;
}) {
  const { workspaceId, userId, supermemoryApiKey } = params;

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
        } catch {
          return {
            ok: false,
            error: "Could not create the task with the provided details.",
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
