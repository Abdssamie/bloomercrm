import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { omitUndefined, requireWorkspaceMember } from "./lib/auth";
import { emailTemplateAudienceValidator } from "./lib/validators";

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    audience: v.optional(emailTemplateAudienceValidator),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const q = args.audience
      ? ctx.db
          .query("emailTemplates")
          .withIndex("by_workspace_audience", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("audience", args.audience!),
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
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const template = await ctx.db.get("emailTemplates", args.templateId);
    if (!template || template.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Email template not found" });
    }

    const patch: Partial<Doc<"emailTemplates">> = omitUndefined({
      name: args.name,
      subject: args.subject,
      body: args.body,
      audience: args.audience,
      updatedAt: Date.now(),
    });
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
    await ctx.db.delete("emailTemplates", args.templateId);
    return args.templateId;
  },
});
