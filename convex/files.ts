import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { canAdvanceDealWorkflow, requireWorkspaceMember } from "./lib/auth";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const ALLOWED_INVOICE_TYPES = new Set([
  "application/pdf",
  "text/html",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_CONTRACT_TYPES = new Set([
  "application/pdf",
  "text/html",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

async function assertValidUpload(
  ctx: MutationCtx,
  storageId: Id<"_storage">,
  allowedTypes: Set<string>,
  label: string,
): Promise<void> {
  const metadata = await ctx.db.system.get("_storage", storageId);
  if (!metadata) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: `Uploaded ${label} file was not found`,
    });
  }
  if (metadata.size > MAX_UPLOAD_BYTES) {
    await ctx.storage.delete(storageId);
    throw new ConvexError({
      code: "VALIDATION",
      message: `${label} file exceeds the 20 MB limit`,
    });
  }
  if (metadata.contentType && !allowedTypes.has(metadata.contentType)) {
    await ctx.storage.delete(storageId);
    throw new ConvexError({
      code: "VALIDATION",
      message: `Unsupported ${label} file type: ${metadata.contentType}`,
    });
  }
}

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

    await assertValidUpload(ctx, args.storageId, ALLOWED_INVOICE_TYPES, "invoice");

    const previousStorageId = deal.invoiceStorageId;
    const now = Date.now();
    await ctx.db.patch("deals", args.dealId, {
      invoiceStorageId: args.storageId,
      invoiceGeneratedAt: now,
      invoiceStatus:
        deal.invoiceStatus === "not_needed" || deal.invoiceStatus === "draft"
          ? "generated"
          : deal.invoiceStatus,
      updatedAt: now,
    });

    if (previousStorageId && previousStorageId !== args.storageId) {
      await ctx.storage.delete(previousStorageId);
    }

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

    await assertValidUpload(ctx, args.storageId, ALLOWED_CONTRACT_TYPES, "contract");

    const now = Date.now();
    if (args.kind === "signed") {
      const previousSignedId = contract.signedStorageId;
      await ctx.db.patch("contracts", args.contractId, {
        signedStorageId: args.storageId,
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
      if (previousSignedId && previousSignedId !== args.storageId) {
        await ctx.storage.delete(previousSignedId);
      }
    } else {
      const previousDraftId = contract.draftStorageId;
      await ctx.db.patch("contracts", args.contractId, {
        draftStorageId: args.storageId,
        updatedAt: now,
      });
      if (previousDraftId && previousDraftId !== args.storageId) {
        await ctx.storage.delete(previousDraftId);
      }
    }

    return args.contractId;
  },
});
