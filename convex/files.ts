import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireWorkspaceMember } from "./lib/auth";

export const generateUploadUrl = mutation({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    return await ctx.storage.generateUploadUrl();
  },
});

export const attachInvoiceFile = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }

    const now = Date.now();
    await ctx.db.patch("deals", args.dealId, {
      invoiceStorageId: args.storageId,
      invoiceGeneratedAt: now,
      invoiceStatus: deal.invoiceStatus === "not_needed" || deal.invoiceStatus === "draft"
        ? "generated"
        : deal.invoiceStatus,
      updatedAt: now,
    });
    return args.dealId;
  },
});

export const attachContractFile = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
    storageId: v.id("_storage"),
    kind: v.union(v.literal("draft"), v.literal("signed")),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
    }

    const now = Date.now();
    if (args.kind === "signed") {
      await ctx.db.patch("contracts", args.contractId, {
        signedStorageId: args.storageId,
        status: "signed",
        signedAt: now,
        updatedAt: now,
      });
      await ctx.db.patch("deals", contract.dealId, {
        workflowStatus: "contract_signed",
        updatedAt: now,
      });
    } else {
      await ctx.db.patch("contracts", args.contractId, {
        draftStorageId: args.storageId,
        updatedAt: now,
      });
    }

    return args.contractId;
  },
});
