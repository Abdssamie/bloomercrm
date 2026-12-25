import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  applyClearFields,
  canAdvanceDealWorkflow,
  omitUndefined,
  requireWorkspaceMember,
} from "./lib/auth";
import {
  contractSignerTypeValidator,
  contractStatusValidator,
  contractTypeValidator,
} from "./lib/validators";

const clearableContractFieldValidator = v.union(
  v.literal("signerName"),
  v.literal("signerEmail"),
  v.literal("version"),
  v.literal("notes"),
);

const terminalContractStatusValidator = v.union(
  v.literal("declined"),
  v.literal("voided"),
  v.literal("failed"),
);

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    dealId: v.optional(v.id("deals")),
    status: v.optional(contractStatusValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const dealId = args.dealId;
    const status = args.status;
    const q = dealId
      ? ctx.db
          .query("contracts")
          .withIndex("by_workspace_deal", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("dealId", dealId),
          )
      : status
        ? ctx.db
            .query("contracts")
            .withIndex("by_workspace_status", (idx) =>
              idx.eq("workspaceId", args.workspaceId).eq("status", status),
            )
        : ctx.db
            .query("contracts")
            .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
    }
    const [draftUrl, signedUrl] = await Promise.all([
      contract.draftStorageId ? ctx.storage.getUrl(contract.draftStorageId) : null,
      contract.signedStorageId ? ctx.storage.getUrl(contract.signedStorageId) : null,
    ]);
    return { contract, draftUrl, signedUrl };
  },
});

export const create = mutation({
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
    await requireWorkspaceMember(ctx, args.workspaceId);
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError({ code: "VALIDATION", message: "Contract title is required" });
    }

    const deal = await ctx.db.get("deals", args.dealId);
    if (!deal || deal.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
    }

    return await ctx.db.insert("contracts", {
      workspaceId: args.workspaceId,
      dealId: args.dealId,
      title,
      contractType: args.contractType ?? "light_agreement",
      status: "draft",
      signerType: args.signerType ?? "creator",
      signerName: args.signerName,
      signerEmail: args.signerEmail,
      version: args.version ?? "1.0",
      notes: args.notes,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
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
    clearFields: v.optional(v.array(clearableContractFieldValidator)),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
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
        throw new ConvexError({ code: "VALIDATION", message: "Contract title cannot be empty" });
      }
      patch.title = trimmed;
    }

    await ctx.db.patch("contracts", args.contractId, patch);
    return args.contractId;
  },
});

export const markSent = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
    }
    if (contract.status !== "draft") {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Only draft contracts can be marked as sent",
      });
    }
    const now = Date.now();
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
    return args.contractId;
  },
});

export const markSigned = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
    }
    if (contract.status !== "draft" && contract.status !== "sent") {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Only draft or sent contracts can be marked as signed",
      });
    }
    const now = Date.now();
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
    return args.contractId;
  },
});

export const setTerminalStatus = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
    status: terminalContractStatusValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
    }
    if (contract.status === "signed") {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Signed contracts cannot be changed to declined, voided, or failed",
      });
    }
    await ctx.db.patch("contracts", args.contractId, {
      status: args.status,
      updatedAt: Date.now(),
    });
    return args.contractId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    contractId: v.id("contracts"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const contract = await ctx.db.get("contracts", args.contractId);
    if (!contract || contract.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Contract not found" });
    }
    if (contract.draftStorageId) {
      await ctx.storage.delete(contract.draftStorageId);
    }
    if (contract.signedStorageId) {
      await ctx.storage.delete(contract.signedStorageId);
    }
    await ctx.db.delete("contracts", args.contractId);
    return args.contractId;
  },
});
