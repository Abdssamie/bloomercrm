import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  applyClearFields,
  omitUndefined,
  requireWorkspaceMember,
} from "./lib/auth";
import { campaignStatusValidator } from "./lib/validators";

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

    return await ctx.db.insert("campaigns", {
      workspaceId: args.workspaceId,
      brandId: args.brandId,
      title,
      objective: args.objective,
      briefUrl: args.briefUrl,
      portalSlug: args.portalSlug,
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
