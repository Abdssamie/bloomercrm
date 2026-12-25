import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  applyClearFields,
  omitUndefined,
  requireWorkspaceMember,
} from "./lib/auth";
import {
  addressValidator,
  creatorCategoryValidator,
  creatorPlatformValidator,
  creatorStatusValidator,
} from "./lib/validators";

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(creatorStatusValidator),
    platform: v.optional(creatorPlatformValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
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
              idx.eq("workspaceId", args.workspaceId).eq("platform", args.platform!),
            )
        : ctx.db
            .query("creators")
            .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const search = query({
  args: {
    workspaceId: v.id("workspaces"),
    term: v.string(),
    status: v.optional(creatorStatusValidator),
    platform: v.optional(creatorPlatformValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
    return await ctx.db
      .query("creators")
      .withSearchIndex("search_display_name", (q) => {
        let builder = q
          .search("displayName", args.term)
          .eq("workspaceId", args.workspaceId);
        if (args.status) {
          builder = builder.eq("status", args.status);
        }
        if (args.platform) {
          builder = builder.eq("platform", args.platform);
        }
        return builder;
      })
      .take(limit);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const creator = await ctx.db.get("creators", args.creatorId);
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Creator not found" });
    }
    return creator;
  },
});

export const create = mutation({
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
    await requireWorkspaceMember(ctx, args.workspaceId);
    const displayName = args.displayName.trim();
    if (!displayName) {
      throw new ConvexError({ code: "VALIDATION", message: "Creator display name is required" });
    }

    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
      }
    }

    return await ctx.db.insert("creators", {
      workspaceId: args.workspaceId,
      displayName,
      legalName: args.legalName,
      contactEmail: args.contactEmail,
      profileUrl: args.profileUrl,
      platform: args.platform ?? "instagram",
      categories: args.categories ?? [],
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
      status: args.status ?? "collected",
      emailTemplateId: args.emailTemplateId,
      notes: args.notes,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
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
    clearFields: v.optional(
      v.array(
        v.union(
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
        ),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const creator = await ctx.db.get("creators", args.creatorId);
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Creator not found" });
    }

    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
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
          message: "Creator display name cannot be empty",
        });
      }
      patch.displayName = trimmed;
    }

    await ctx.db.patch("creators", args.creatorId, patch);
    return args.creatorId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const creator = await ctx.db.get("creators", args.creatorId);
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Creator not found" });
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
        message: "Delete or reassign deals linked to this creator first",
      });
    }

    await ctx.db.delete("creators", args.creatorId);
    return args.creatorId;
  },
});
