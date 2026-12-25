import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  applyClearFields,
  omitUndefined,
  requireWorkspaceMember,
} from "./lib/auth";
import { taskPriorityValidator, taskStatusValidator } from "./lib/validators";

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.optional(taskStatusValidator),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const q = args.dealId
      ? ctx.db
          .query("tasks")
          .withIndex("by_workspace_deal", (idx) =>
            idx.eq("workspaceId", args.workspaceId).eq("dealId", args.dealId!),
          )
      : args.campaignId
        ? ctx.db
            .query("tasks")
            .withIndex("by_workspace_campaign", (idx) =>
              idx.eq("workspaceId", args.workspaceId).eq("campaignId", args.campaignId!),
            )
        : args.status
          ? ctx.db
              .query("tasks")
              .withIndex("by_workspace_status", (idx) =>
                idx.eq("workspaceId", args.workspaceId).eq("status", args.status!),
              )
          : ctx.db
              .query("tasks")
              .withIndex("by_workspace", (idx) => idx.eq("workspaceId", args.workspaceId));

    return await q.order("desc").paginate(args.paginationOpts);
  },
});

export const get = query({
  args: {
    workspaceId: v.id("workspaces"),
    taskId: v.id("tasks"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const task = await ctx.db.get("tasks", args.taskId);
    if (!task || task.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Task not found" });
    }
    return task;
  },
});

export const create = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
    assigneeUserId: v.optional(v.id("users")),
    title: v.string(),
    status: v.optional(taskStatusValidator),
    priority: v.optional(taskPriorityValidator),
    dueDate: v.optional(v.string()),
    body: v.optional(v.string()),
    clearFields: v.optional(
      v.array(
        v.union(
          v.literal("campaignId"),
          v.literal("dealId"),
          v.literal("assigneeUserId"),
          v.literal("dueDate"),
          v.literal("body"),
        ),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError({ code: "VALIDATION", message: "Task title is required" });
    }

    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
      }
    }

    if (args.dealId) {
      const deal = await ctx.db.get("deals", args.dealId);
      if (!deal || deal.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
      }
    }

    if (args.assigneeUserId) {
      const member = await ctx.db
        .query("workspaceMembers")
        .withIndex("by_workspace_user", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("userId", args.assigneeUserId!),
        )
        .unique();
      if (!member) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Assignee is not in this workspace" });
      }
    }

    return await ctx.db.insert("tasks", {
      workspaceId: args.workspaceId,
      campaignId: args.campaignId,
      dealId: args.dealId,
      assigneeUserId: args.assigneeUserId,
      title,
      status: args.status ?? "todo",
      priority: args.priority ?? "normal",
      dueDate: args.dueDate,
      body: args.body,
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    taskId: v.id("tasks"),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
    assigneeUserId: v.optional(v.id("users")),
    title: v.optional(v.string()),
    status: v.optional(taskStatusValidator),
    priority: v.optional(taskPriorityValidator),
    dueDate: v.optional(v.string()),
    body: v.optional(v.string()),
    clearFields: v.optional(
      v.array(
        v.union(
          v.literal("campaignId"),
          v.literal("dealId"),
          v.literal("assigneeUserId"),
          v.literal("dueDate"),
          v.literal("body"),
        ),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const task = await ctx.db.get("tasks", args.taskId);
    if (!task || task.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Task not found" });
    }

    if (args.campaignId) {
      const campaign = await ctx.db.get("campaigns", args.campaignId);
      if (!campaign || campaign.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Campaign not found" });
      }
    }

    if (args.dealId) {
      const deal = await ctx.db.get("deals", args.dealId);
      if (!deal || deal.workspaceId !== args.workspaceId) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Deal not found" });
      }
    }

    if (args.assigneeUserId) {
      const member = await ctx.db
        .query("workspaceMembers")
        .withIndex("by_workspace_user", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("userId", args.assigneeUserId!),
        )
        .unique();
      if (!member) {
        throw new ConvexError({ code: "NOT_FOUND", message: "Assignee is not in this workspace" });
      }
    }

    const patch: Partial<Doc<"tasks">> = applyClearFields(
      omitUndefined({
        campaignId: args.campaignId,
        dealId: args.dealId,
        assigneeUserId: args.assigneeUserId,
        title: args.title,
        status: args.status,
        priority: args.priority,
        dueDate: args.dueDate,
        body: args.body,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim();
      if (!trimmed) {
        throw new ConvexError({ code: "VALIDATION", message: "Task title cannot be empty" });
      }
      patch.title = trimmed;
    }

    await ctx.db.patch("tasks", args.taskId, patch);
    return args.taskId;
  },
});

export const remove = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    taskId: v.id("tasks"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const task = await ctx.db.get("tasks", args.taskId);
    if (!task || task.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Task not found" });
    }
    await ctx.db.delete("tasks", args.taskId);
    return args.taskId;
  },
});
