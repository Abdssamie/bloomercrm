import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import {
  applyClearFields,
  omitUndefined,
  requireWorkspaceMember,
  slugify,
} from "./lib/auth";
import { campaignStatusValidator } from "./lib/validators";

const DETAIL_DEALS_LIMIT = 200;
const DETAIL_TASKS_LIMIT = 100;

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function generatePortalToken(): string {
  const partA = crypto.randomUUID().replaceAll("-", "");
  const partB = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  return `${partA}${partB}`;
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

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.optional(v.id("brands")),
    status: v.optional(campaignStatusValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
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
            .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const search = query({
  args: {
    workspaceId: v.id("workspaces"),
    term: v.string(),
    status: v.optional(campaignStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
    return await ctx.db
      .query("campaigns")
      .withSearchIndex("search_title", (q) => {
        const base = q.search("title", args.term).eq("workspaceId", args.workspaceId);
        return args.status ? base.eq("status", args.status) : base;
      })
      .take(limit);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }
    const brand = await ctx.db.get("brands", campaign.brandId);
    return { campaign, brand };
  },
});

export const getDetail = query({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }

    const [brand, rawDeals, rawTasks] = await Promise.all([
      ctx.db.get("brands", campaign.brandId),
      ctx.db
        .query("deals")
        .withIndex("by_workspace_campaign", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
        )
        .order("desc")
        .take(DETAIL_DEALS_LIMIT + 1),
      ctx.db
        .query("tasks")
        .withIndex("by_workspace_campaign", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
        )
        .order("desc")
        .take(DETAIL_TASKS_LIMIT + 1),
    ]);

    const dealsTruncated = rawDeals.length > DETAIL_DEALS_LIMIT;
    const tasksTruncated = rawTasks.length > DETAIL_TASKS_LIMIT;
    const boundedDeals = rawDeals.slice(0, DETAIL_DEALS_LIMIT);
    const boundedTasks = rawTasks.slice(0, DETAIL_TASKS_LIMIT);

    const deals = await Promise.all(
      boundedDeals.map(async (deal) => {
        const creator = await ctx.db.get("creators", deal.creatorId);
        return {
          ...deal,
          creator: creator
            ? {
                _id: creator._id,
                displayName: creator.displayName,
                platform: creator.platform,
                followers: creator.followers,
                engagementRate: creator.engagementRate,
                cpm: creator.cpm,
                profileUrl: creator.profileUrl,
              }
            : null,
        };
      }),
    );

    const tasks = await Promise.all(
      boundedTasks.map(async (task) => {
        const assignee = task.assigneeUserId
          ? await ctx.db.get("users", task.assigneeUserId)
          : null;
        return {
          ...task,
          assignee: assignee
            ? {
                _id: assignee._id,
                name: assignee.name,
                email: assignee.email,
              }
            : null,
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

    for (const deal of boundedDeals) {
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

    committedBrandPrice = roundCurrency(committedBrandPrice);
    projectedAgencyMargin = roundCurrency(projectedAgencyMargin);
    paidAgencyMargin = roundCurrency(paidAgencyMargin);
    overdueInvoiceTotal = roundCurrency(overdueInvoiceTotal);

    const totalBudget = campaign.totalBudget;
    const remainingBudget =
      totalBudget !== undefined
        ? roundCurrency(totalBudget - committedBrandPrice)
        : undefined;
    const budgetUtilizationPct =
      totalBudget !== undefined && totalBudget > 0
        ? Math.round((committedBrandPrice / totalBudget) * 1000) / 10
        : 0;

    return {
      campaign,
      brand,
      deals,
      tasks,
      rollups: {
        totalBudget,
        committedBrandPrice,
        remainingBudget,
        budgetUtilizationPct,
        projectedAgencyMargin,
        paidAgencyMargin,
        overdueInvoiceTotal,
        shortlistCounts,
        totalDeals: boundedDeals.length,
        openTasks: boundedTasks.filter((t) => t.status !== "done").length,
      },
      truncated: dealsTruncated || tasksTruncated,
    };
  },
});

export const enablePortal = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }

    const portalSlug = await resolveUniquePortalSlug(
      ctx,
      campaign.portalSlug?.trim() || campaign.title,
      campaign._id,
    );
    const portalToken = campaign.portalToken?.trim() || generatePortalToken();

    await ctx.db.patch("campaigns", campaign._id, {
      portalSlug,
      portalToken,
      portalEnabled: true,
      updatedAt: Date.now(),
    });

    return {
      portalSlug,
      portalToken,
      portalEnabled: true,
    };
  },
});

export const disablePortal = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }

    await ctx.db.patch("campaigns", campaign._id, {
      portalEnabled: false,
      updatedAt: Date.now(),
    });

    return { portalEnabled: false };
  },
});

export const rotatePortalToken = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }

    const portalSlug = await resolveUniquePortalSlug(
      ctx,
      campaign.portalSlug?.trim() || campaign.title,
      campaign._id,
    );
    const portalToken = generatePortalToken();

    await ctx.db.patch("campaigns", campaign._id, {
      portalSlug,
      portalToken,
      portalEnabled: true,
      updatedAt: Date.now(),
    });

    return {
      portalSlug,
      portalToken,
      portalEnabled: true,
    };
  },
});

export const create = mutation({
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
    await requireWorkspaceMember(ctx, args.workspaceId);
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError({ code: "VALIDATION", message: "Campaign title is required" });
    }

    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
    }

    const portalSlug = args.portalSlug?.trim()
      ? await resolveUniquePortalSlug(ctx, args.portalSlug)
      : undefined;

    return await ctx.db.insert("campaigns", {
      workspaceId: args.workspaceId,
      brandId: args.brandId,
      title,
      objective: args.objective,
      briefUrl: args.briefUrl,
      portalSlug,
      totalBudget: args.totalBudget,
      currencyCode: (args.currencyCode ?? "EUR").toUpperCase(),
      startDate: args.startDate,
      endDate: args.endDate,
      status: args.status ?? "drafting",
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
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
    clearFields: v.optional(
      v.array(
        v.union(
          v.literal("objective"),
          v.literal("briefUrl"),
          v.literal("portalSlug"),
          v.literal("totalBudget"),
          v.literal("startDate"),
          v.literal("endDate"),
        ),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }

    if (args.brandId) {
      const brand = await ctx.db.get("brands", args.brandId);
      if (!brand || brand.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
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
        throw new ConvexError({ code: "VALIDATION", message: "Campaign title cannot be empty" });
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
    return args.campaignId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const campaign = await ctx.db.get("campaigns", args.campaignId);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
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
        message: "Delete or reassign deals belonging to this campaign first",
      });
    }

    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_workspace_campaign", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId),
      )
      .take(100);

    for (const task of tasks) {
      await ctx.db.patch("tasks", task._id, { campaignId: undefined, updatedAt: Date.now() });
    }

    await ctx.db.delete("campaigns", args.campaignId);
    return args.campaignId;
  },
});
