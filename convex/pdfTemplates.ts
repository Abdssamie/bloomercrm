import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  applyClearFields,
  omitUndefined,
  requireWorkspaceAdmin,
  requireWorkspaceMember,
} from "./lib/auth";
import {
  DEFAULT_CONTRACT_TEMPLATE,
  DEFAULT_INVOICE_TEMPLATE,
  SAMPLE_CONTRACT_CONTEXT,
  SAMPLE_INVOICE_CONTEXT,
  buildContractVariables,
  buildInvoiceVariables,
  findForbiddenTemplateContent,
  validateTemplateVariables,
} from "./lib/documentTemplates";
import { pdfTemplateKindValidator, type PdfTemplateKind } from "./lib/validators";

function assertTemplateValid(
  kind: PdfTemplateKind,
  htmlSource: string,
  cssSource: string,
): void {
  const sampleVariables =
    kind === "invoice"
      ? buildInvoiceVariables(SAMPLE_INVOICE_CONTEXT)
      : buildContractVariables(SAMPLE_CONTRACT_CONTEXT);
  const forbidden = findForbiddenTemplateContent(htmlSource, cssSource);
  if (forbidden.length > 0) {
    throw new ConvexError({ code: "VALIDATION", message: forbidden.join("; ") });
  }
  try {
    validateTemplateVariables(htmlSource, sampleVariables);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid template placeholders";
    throw new ConvexError({ code: "VALIDATION", message });
  }
}

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    kind: v.optional(pdfTemplateKindValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const kind = args.kind;
    const q = kind
      ? ctx.db
          .query("pdfTemplates")
          .withIndex("by_workspace_kind", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("kind", kind),
          )
      : ctx.db
          .query("pdfTemplates")
          .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("pdfTemplates"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const template = await ctx.db.get("pdfTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Document template not found" });
    }
    const previewUrl = template.previewStorageId
      ? await ctx.storage.getUrl(template.previewStorageId)
      : null;
    return { template, previewUrl };
  },
});

export const getActiveByKind = query({
  args: {
    workspaceId: v.id("workspaces"),
    kind: pdfTemplateKindValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    return await ctx.db
      .query("pdfTemplates")
      .withIndex("by_workspace_kind_active", (q) =>
        q
          .eq("workspaceId", args.workspaceId)
          .eq("kind", args.kind)
          .eq("isActive", true),
      )
      .first();
  },
});

export const create = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
    kind: pdfTemplateKindValidator,
    isActive: v.optional(v.boolean()),
    htmlSource: v.string(),
    cssSource: v.optional(v.string()),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(v.literal("notes"))),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({ code: "VALIDATION", message: "Template name is required" });
    }
    const cssSource = args.cssSource ?? "";
    assertTemplateValid(args.kind, args.htmlSource, cssSource);

    const shouldActivate = args.isActive ?? false;
    const now = Date.now();
    if (shouldActivate) {
      const existingActive = await ctx.db
        .query("pdfTemplates")
        .withIndex("by_workspace_kind_active", (q) =>
          q
            .eq("workspaceId", args.workspaceId)
            .eq("kind", args.kind)
            .eq("isActive", true),
        )
        .take(50);
      for (const item of existingActive) {
        await ctx.db.patch("pdfTemplates", item._id, {
          isActive: false,
          updatedAt: now,
        });
      }
    }

    return await ctx.db.insert("pdfTemplates", {
      workspaceId: args.workspaceId,
      name,
      kind: args.kind,
      isActive: shouldActivate,
      htmlSource: args.htmlSource,
      cssSource,
      notes: args.notes,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("pdfTemplates"),
    name: v.optional(v.string()),
    kind: v.optional(pdfTemplateKindValidator),
    isActive: v.optional(v.boolean()),
    htmlSource: v.optional(v.string()),
    cssSource: v.optional(v.string()),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(v.literal("notes"))),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const template = await ctx.db.get("pdfTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Document template not found" });
    }

    const nextKind = args.kind ?? template.kind;
    const nextHtml = args.htmlSource ?? template.htmlSource;
    const nextCss = args.cssSource ?? template.cssSource;
    assertTemplateValid(nextKind, nextHtml, nextCss);

    const now = Date.now();
    if (args.isActive) {
      const existingActive = await ctx.db
        .query("pdfTemplates")
        .withIndex("by_workspace_kind_active", (q) =>
          q
            .eq("workspaceId", args.workspaceId)
            .eq("kind", nextKind)
            .eq("isActive", true),
        )
        .take(50);
      for (const item of existingActive) {
        if (item._id !== args.templateId) {
          await ctx.db.patch("pdfTemplates", item._id, {
            isActive: false,
            updatedAt: now,
          });
        }
      }
    }

    const patch: Partial<Doc<"pdfTemplates">> = applyClearFields<
      Doc<"pdfTemplates">,
      "notes"
    >(
      omitUndefined({
        name: args.name,
        kind: args.kind,
        isActive: args.isActive,
        htmlSource: args.htmlSource,
        cssSource: args.cssSource,
        notes: args.notes,
        updatedAt: now,
      }),
      args.clearFields,
    );
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new ConvexError({ code: "VALIDATION", message: "Template name cannot be empty" });
      }
      patch.name = trimmed;
    }

    await ctx.db.patch("pdfTemplates", args.templateId, patch);
    return args.templateId;
  },
});

export const setActive = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("pdfTemplates"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const template = await ctx.db.get("pdfTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Document template not found" });
    }

    const now = Date.now();
    const existingActive = await ctx.db
      .query("pdfTemplates")
      .withIndex("by_workspace_kind_active", (q) =>
        q
          .eq("workspaceId", args.workspaceId)
          .eq("kind", template.kind)
          .eq("isActive", true),
      )
      .take(50);
    for (const item of existingActive) {
      if (item._id !== args.templateId) {
        await ctx.db.patch("pdfTemplates", item._id, {
          isActive: false,
          updatedAt: now,
        });
      }
    }

    await ctx.db.patch("pdfTemplates", args.templateId, {
      isActive: true,
      updatedAt: now,
    });
    return args.templateId;
  },
});

export const seedDefaults = mutation({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const existing = await ctx.db
      .query("pdfTemplates")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(100);

    const hasInvoice = existing.some((item) => item.name === "Default Invoice");
    const hasContract = existing.some((item) => item.name === "Default Contract");
    const hasActiveInvoice = existing.some(
      (item) => item.kind === "invoice" && item.isActive,
    );
    const hasActiveContract = existing.some(
      (item) => item.kind === "contract" && item.isActive,
    );
    const now = Date.now();
    const created: Array<{ name: string; kind: PdfTemplateKind }> = [];

    if (!hasInvoice) {
      await ctx.db.insert("pdfTemplates", {
        workspaceId: args.workspaceId,
        name: "Default Invoice",
        kind: "invoice",
        isActive: !hasActiveInvoice,
        htmlSource: DEFAULT_INVOICE_TEMPLATE.htmlSource,
        cssSource: DEFAULT_INVOICE_TEMPLATE.cssSource,
        notes: "Built-in invoice template ported from Bloomshine Revenue Ops.",
        updatedAt: now,
      });
      created.push({ name: "Default Invoice", kind: "invoice" });
    }

    if (!hasContract) {
      await ctx.db.insert("pdfTemplates", {
        workspaceId: args.workspaceId,
        name: "Default Contract",
        kind: "contract",
        isActive: !hasActiveContract,
        htmlSource: DEFAULT_CONTRACT_TEMPLATE.htmlSource,
        cssSource: DEFAULT_CONTRACT_TEMPLATE.cssSource,
        notes: "Built-in contract template ported from Bloomshine Revenue Ops.",
        updatedAt: now,
      });
      created.push({ name: "Default Contract", kind: "contract" });
    }

    return { createdCount: created.length, created };
  },
});

export const markPreviewed = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("pdfTemplates"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const template = await ctx.db.get("pdfTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Document template not found" });
    }
    const now = Date.now();
    await ctx.db.patch("pdfTemplates", args.templateId, {
      lastPreviewedAt: now,
      updatedAt: now,
    });
    return args.templateId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("pdfTemplates"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const template = await ctx.db.get("pdfTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Document template not found" });
    }
    if (template.previewStorageId) {
      await ctx.storage.delete(template.previewStorageId);
    }
    await ctx.db.delete("pdfTemplates", args.templateId);
    return args.templateId;
  },
});
