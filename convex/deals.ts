import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  computeAgencyMargin,
  omitUndefined,
  requireWorkspaceMember,
} from "./lib/auth";
import {
  dealWorkflowStatusValidator,
  invoiceStatusValidator,
  shortlistStatusValidator,
} from "./lib/validators";

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.optional(v.id("campaigns")),
    creatorId: v.optional(v.id("creators")),
    workflowStatus: v.optional(dealWorkflowStatusValidator),
    invoiceStatus: v.optional(invoiceStatusValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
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
        : args.workflowStatus
          ? ctx.db
              .query("deals")
              .withIndex("by_workspace_workflow", (idx) =>
                idx
                  .eq("workspaceId", args.workspaceId)
                  .eq("workflowStatus", args.workflowStatus!),
              )
          : args.invoiceStatus
            ? ctx.db
                .query("deals")
                .withIndex("by_workspace_invoice_status", (idx) =>
                  idx
                    .eq("workspaceId", args.workspaceId)
                    .eq("invoiceStatus", args.invoiceStatus!),
                )
            : ctx.db
                .query("deals")
                .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }
    const [campaign, creator] = await Promise.all([
      ctx.db.get("campaigns", deal.campaignId),
      ctx.db.get("creators", deal.creatorId),
    ]);
    const brand = campaign ? await ctx.db.get("brands", campaign.brandId) : null;
    const invoiceUrl = deal.invoiceStorageId
      ? await ctx.storage.getUrl(deal.invoiceStorageId)
      : null;
    return { deal, campaign, brand, creator, invoiceUrl };
  },
});

export const create = mutation({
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
    shortlistStatus: v.optional(shortlistStatusValidator),
    workflowStatus: v.optional(dealWorkflowStatusValidator),
    deliverablesSummary: v.optional(v.string()),
    timelines: v.optional(v.string()),
    paymentTerms: v.optional(v.string()),
    usageRights: v.optional(v.string()),
    exclusivity: v.optional(v.string()),
    revisionPolicy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({ code: "VALIDATION", message: "Deal name is required" });
    }

    const [campaign, creator] = await Promise.all([
      ctx.db.get("campaigns", args.campaignId),
      ctx.db.get("creators", args.creatorId),
    ]);
    if (!campaign || campaign.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
    }
    if (!creator || creator.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Creator not found" });
    }

    const agencyMargin = computeAgencyMargin(args.brandPrice, args.creatorPayout);

    return await ctx.db.insert("deals", {
      workspaceId: args.workspaceId,
      campaignId: args.campaignId,
      creatorId: args.creatorId,
      name,
      brandPrice: args.brandPrice,
      creatorPayout: args.creatorPayout,
      agencyMargin,
      invoiceNumber: args.invoiceNumber,
      invoiceStatus: args.invoiceStatus ?? "not_needed",
      invoiceDueDate: args.invoiceDueDate,
      shortlistStatus: args.shortlistStatus ?? "proposed",
      workflowStatus: args.workflowStatus ?? "drafting",
      deliverablesSummary: args.deliverablesSummary,
      timelines: args.timelines,
      paymentTerms: args.paymentTerms,
      usageRights: args.usageRights,
      exclusivity: args.exclusivity,
      revisionPolicy: args.revisionPolicy,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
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
    workflowStatus: v.optional(dealWorkflowStatusValidator),
    deliverablesSummary: v.optional(v.string()),
    timelines: v.optional(v.string()),
    paymentTerms: v.optional(v.string()),
    usageRights: v.optional(v.string()),
    exclusivity: v.optional(v.string()),
    revisionPolicy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }

    const nextBrandPrice =
      args.brandPrice !== undefined ? args.brandPrice : deal.brandPrice;
    const nextCreatorPayout =
      args.creatorPayout !== undefined ? args.creatorPayout : deal.creatorPayout;

    const patch: Partial<Doc<"deals">> = omitUndefined({
      name: args.name,
      brandPrice: args.brandPrice,
      creatorPayout: args.creatorPayout,
      invoiceNumber: args.invoiceNumber,
      invoiceStatus: args.invoiceStatus,
      invoiceDueDate: args.invoiceDueDate,
      invoicePaidAt: args.invoicePaidAt,
      shortlistStatus: args.shortlistStatus,
      workflowStatus: args.workflowStatus,
      deliverablesSummary: args.deliverablesSummary,
      timelines: args.timelines,
      paymentTerms: args.paymentTerms,
      usageRights: args.usageRights,
      exclusivity: args.exclusivity,
      revisionPolicy: args.revisionPolicy,
      agencyMargin: computeAgencyMargin(nextBrandPrice, nextCreatorPayout),
      updatedAt: Date.now(),
    });

    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new ConvexError({ code: "VALIDATION", message: "Deal name cannot be empty" });
      }
      patch.name = trimmed;
    }

    await ctx.db.patch("deals", args.dealId, patch);
    return args.dealId;
  },
});

export const updateWorkflowStatus = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    workflowStatus: dealWorkflowStatusValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }
    await ctx.db.patch("deals", args.dealId, {
      workflowStatus: args.workflowStatus,
      updatedAt: Date.now(),
    });
    return args.dealId;
  },
});

export const updateInvoiceStatus = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    invoiceStatus: invoiceStatusValidator,
    invoicePaidAt: v.optional(v.string()),
    invoiceDueDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }

    const patch: Partial<Doc<"deals">> = {
      invoiceStatus: args.invoiceStatus,
      updatedAt: Date.now(),
    };
    if (args.invoiceDueDate !== undefined) {
      patch.invoiceDueDate = args.invoiceDueDate;
    }
    if (args.invoiceStatus === "paid") {
      patch.invoicePaidAt = args.invoicePaidAt ?? new Date().toISOString().slice(0, 10);
    } else if (args.invoicePaidAt !== undefined) {
      patch.invoicePaidAt = args.invoicePaidAt;
    }

    await ctx.db.patch("deals", args.dealId, patch);
    return args.dealId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }

    const contracts = await ctx.db
      .query("contracts")
      .withIndex("by_workspace_deal", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId),
      )
      .take(50);

    for (const contract of contracts) {
      await ctx.db.delete("contracts", contract._id);
    }

    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_workspace_deal", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId),
      )
      .take(100);

    for (const task of tasks) {
      await ctx.db.patch("tasks", task._id, { dealId: undefined, updatedAt: Date.now() });
    }

    await ctx.db.delete("deals", args.dealId);
    return args.dealId;
  },
});
