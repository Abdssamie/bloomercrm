import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import {
  applyClearFields,
  omitUndefined,
  requireWorkspaceMember,
} from "./lib/auth";
import {
  aiDraftAudienceValidator,
  aiDraftSourceValidator,
  aiDraftStatusValidator,
} from "./lib/validators";

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(aiDraftStatusValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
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

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email draft not found" });
    }
    return draft;
  },
});

export const create = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    audience: aiDraftAudienceValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    subject: v.string(),
    body: v.string(),
    sources: v.optional(v.array(aiDraftSourceValidator)),
    model: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireWorkspaceMember(ctx, args.workspaceId);
    const subject = args.subject.trim();
    const body = args.body.trim();
    if (!subject || !body) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Draft subject and body are required",
      });
    }

    if (args.brandId) {
      const brand = await ctx.db.get("brands", args.brandId);
      if (!brand || brand.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
      }
    }
    if (args.creatorId) {
      const creator = await ctx.db.get("creators", args.creatorId);
      if (!creator || creator.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Creator not found" });
      }
    }
    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
      }
    }
    if (args.emailTemplateId) {
      const template = await ctx.db.get("emailTemplates", args.emailTemplateId);
      if (!template || template.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Email template not found",
        });
      }
    }

    return await ctx.db.insert("aiDrafts", {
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
      sources: args.sources,
      model: args.model,
      createdByUserId: user._id,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    subject: v.optional(v.string()),
    body: v.optional(v.string()),
    clearFields: v.optional(
      v.array(v.union(v.literal("recipientName"), v.literal("recipientEmail"))),
    ),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email draft not found" });
    }

    const patch: Partial<Doc<"aiDrafts">> = applyClearFields(
      omitUndefined({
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
          message: "Draft subject cannot be empty",
        });
      }
      patch.subject = trimmed;
    }
    if (patch.body !== undefined) {
      const trimmed = patch.body.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Draft body cannot be empty",
        });
      }
      patch.body = trimmed;
    }

    await ctx.db.patch("aiDrafts", args.draftId, patch);
    return args.draftId;
  },
});

export const markSent = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email draft not found" });
    }
    const now = Date.now();
    await ctx.db.patch("aiDrafts", args.draftId, {
      status: "sent",
      sentAt: now,
      updatedAt: now,
    });
    return args.draftId;
  },
});

export const archive = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email draft not found" });
    }
    await ctx.db.patch("aiDrafts", args.draftId, {
      status: "archived",
      updatedAt: Date.now(),
    });
    return args.draftId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email draft not found" });
    }
    await ctx.db.delete("aiDrafts", args.draftId);
    return args.draftId;
  },
});

// Internal helpers used by convex/aiAgent.ts actions (preserving workspace auth checks).

export const getBrandForEnrichment = internalQuery({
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

export const getCreatorForEnrichment = internalQuery({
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

export const getDraftContext = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
  },
  handler: async (ctx, args) => {
    const { user } = await requireWorkspaceMember(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);

    const brand = args.brandId ? await ctx.db.get("brands", args.brandId) : null;
    if (args.brandId && (!brand || brand.workspaceId !== args.workspaceId)) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Brand not found" });
    }

    const creator = args.creatorId
      ? await ctx.db.get("creators", args.creatorId)
      : null;
    if (args.creatorId && (!creator || creator.workspaceId !== args.workspaceId)) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Creator not found" });
    }

    const campaign = args.campaignId
      ? await ctx.db.get("campaigns", args.campaignId)
      : null;
    if (args.campaignId && (!campaign || campaign.workspaceId !== args.workspaceId)) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }

    const emailTemplate = args.emailTemplateId
      ? await ctx.db.get("emailTemplates", args.emailTemplateId)
      : null;
    if (
      args.emailTemplateId &&
      (!emailTemplate || emailTemplate.workspaceId !== args.workspaceId)
    ) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Email template not found",
      });
    }

    return {
      userId: user._id,
      workspaceName: workspace?.name ?? "Bloomshine Revenue Ops",
      currencyCode: workspace?.currencyCode ?? "EUR",
      brand,
      creator,
      campaign,
      emailTemplate,
    };
  },
});

export const getDraftForSend = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const draft = await ctx.db.get("aiDrafts", args.draftId);
    if (!draft || draft.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email draft not found" });
    }
    return draft;
  },
});

export const insertDraftInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    audience: aiDraftAudienceValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    subject: v.string(),
    body: v.string(),
    sources: v.optional(v.array(aiDraftSourceValidator)),
    model: v.optional(v.string()),
    createdByUserId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("aiDrafts", {
      workspaceId: args.workspaceId,
      audience: args.audience,
      brandId: args.brandId,
      creatorId: args.creatorId,
      campaignId: args.campaignId,
      emailTemplateId: args.emailTemplateId,
      recipientName: args.recipientName,
      recipientEmail: args.recipientEmail,
      subject: args.subject,
      body: args.body,
      status: "draft",
      sources: args.sources,
      model: args.model,
      createdByUserId: args.createdByUserId,
      updatedAt: Date.now(),
    });
  },
});

export const markDraftSentInternal = internalMutation({
  args: {
    draftId: v.id("aiDrafts"),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.patch("aiDrafts", args.draftId, {
      status: "sent",
      sentAt: now,
      updatedAt: now,
    });
  },
});
