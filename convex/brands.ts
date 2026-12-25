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
  brandStatusValidator,
  replyStatusValidator,
} from "./lib/validators";

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(brandStatusValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const q = args.status
      ? ctx.db
          .query("brands")
          .withIndex("by_workspace_status", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
          )
      : ctx.db
          .query("brands")
          .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const search = query({
  args: {
    workspaceId: v.id("workspaces"),
    term: v.string(),
    status: v.optional(brandStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
    return await ctx.db
      .query("brands")
      .withSearchIndex("search_name", (q) => {
        const base = q.search("name", args.term).eq("workspaceId", args.workspaceId);
        return args.status ? base.eq("status", args.status) : base;
      })
      .take(limit);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
    }
    return brand;
  },
});

export const create = mutation({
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
    await requireWorkspaceMember(ctx, args.workspaceId);
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({ code: "VALIDATION", message: "Brand name is required" });
    }

    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
      }
    }

    return await ctx.db.insert("brands", {
      workspaceId: args.workspaceId,
      name,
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
      status: args.status ?? "prospect",
      replyStatus: args.replyStatus ?? "not_contacted",
      emailTemplateId: args.emailTemplateId,
      notes: args.notes,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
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
    lastInteractionAt: v.optional(v.number()),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
    clearFields: v.optional(
      v.array(
        v.union(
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
        ),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
    }

    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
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
        lastInteractionAt: args.lastInteractionAt,
        emailTemplateId: args.emailTemplateId,
        notes: args.notes,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new ConvexError({ code: "VALIDATION", message: "Brand name cannot be empty" });
      }
      patch.name = trimmed;
    }

    await ctx.db.patch("brands", args.brandId, patch);
    return args.brandId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const brand = await ctx.db.get("brands", args.brandId);
    if (!brand || brand.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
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
        message: "Delete or reassign campaigns belonging to this brand first",
      });
    }

    await ctx.db.delete("brands", args.brandId);
    return args.brandId;
  },
});
