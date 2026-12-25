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
  emailTemplateAudienceValidator,
  emailTemplateStageValidator,
} from "./lib/validators";

const clearableEmailTemplateFieldValidator = v.literal("notes");

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    audience: v.optional(emailTemplateAudienceValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const audience = args.audience;
    const q = audience
      ? ctx.db
          .query("emailTemplates")
          .withIndex("by_workspace_audience", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("audience", audience),
          )
      : ctx.db
          .query("emailTemplates")
          .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("emailTemplates"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const template = await ctx.db.get("emailTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
    }
    return template;
  },
});

export const create = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
    subject: v.string(),
    body: v.string(),
    audience: emailTemplateAudienceValidator,
    stage: v.optional(emailTemplateStageValidator),
    isActive: v.optional(v.boolean()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError({ code: "VALIDATION", message: "Template name is required" });
    }
    return await ctx.db.insert("emailTemplates", {
      workspaceId: args.workspaceId,
      name,
      subject: args.subject.trim(),
      body: args.body,
      audience: args.audience,
      stage: args.stage ?? "outreach",
      isActive: args.isActive ?? true,
      notes: args.notes,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("emailTemplates"),
    name: v.optional(v.string()),
    subject: v.optional(v.string()),
    body: v.optional(v.string()),
    audience: v.optional(emailTemplateAudienceValidator),
    stage: v.optional(emailTemplateStageValidator),
    isActive: v.optional(v.boolean()),
    notes: v.optional(v.string()),
    clearFields: v.optional(v.array(clearableEmailTemplateFieldValidator)),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const template = await ctx.db.get("emailTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
    }

    const patch: Partial<Doc<"emailTemplates">> = applyClearFields<
      Doc<"emailTemplates">,
      "notes"
    >(
      omitUndefined({
        name: args.name,
        subject: args.subject,
        body: args.body,
        audience: args.audience,
        stage: args.stage,
        isActive: args.isActive,
        notes: args.notes,
        updatedAt: Date.now(),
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

    await ctx.db.patch("emailTemplates", args.templateId, patch);
    return args.templateId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    templateId: v.id("emailTemplates"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const template = await ctx.db.get("emailTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
    }

    const now = Date.now();
    while (true) {
      const linkedBrands = await ctx.db
        .query("brands")
        .withIndex("by_workspace_email_template", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("emailTemplateId", args.templateId),
        )
        .take(50);
      if (linkedBrands.length === 0) {
        break;
      }
      for (const brand of linkedBrands) {
        await ctx.db.patch("brands", brand._id, {
          emailTemplateId: undefined,
          updatedAt: now,
        });
      }
    }

    while (true) {
      const linkedCreators = await ctx.db
        .query("creators")
        .withIndex("by_workspace_email_template", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("emailTemplateId", args.templateId),
        )
        .take(50);
      if (linkedCreators.length === 0) {
        break;
      }
      for (const creator of linkedCreators) {
        await ctx.db.patch("creators", creator._id, {
          emailTemplateId: undefined,
          updatedAt: now,
        });
      }
    }

    await ctx.db.delete("emailTemplates", args.templateId);
    return args.templateId;
  },
});
