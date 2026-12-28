import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { authKit } from "./auth";
import { seedWorkspaceFixtures } from "./demoSandbox";
import {
  applyClearFields,
  omitUndefined,
  requireIdentity,
  requireUser,
  requireWorkspaceAdmin,
  requireWorkspaceMember,
  slugify,
} from "./lib/auth";
import {
  CUSTOM_VARIABLE_KEY_REGEX,
  MAX_CUSTOM_VARIABLES,
} from "./lib/emailTemplates";
import {
  workspaceCustomVariableValidator,
  workspaceRoleValidator,
  type WorkspaceCustomVariable,
} from "./lib/validators";

async function generateUniqueSlug(
  ctx: Parameters<typeof requireUser>[0],
  name: string,
): Promise<string> {
  const base = slugify(name);
  const existing = await ctx.db
    .query("workspaces")
    .withIndex("by_slug", (q) => q.eq("slug", base))
    .unique();
  if (!existing) {
    return base;
  }
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
}

function nonEmptyTrimmed(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

function isPlaceholderName(value: string): boolean {
  return value === "" || value === "Team Member";
}

export const syncCurrentUser = mutation({
  args: {
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();
    const existing = await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", identity.subject))
      .unique();

    const authUser = await authKit.getAuthUser(ctx);
    const authUserName = [authUser?.firstName, authUser?.lastName]
      .filter(Boolean)
      .join(" ")
      .trim();

    const email =
      nonEmptyTrimmed(authUser?.email) ||
      nonEmptyTrimmed(identity.email) ||
      nonEmptyTrimmed(args.email) ||
      nonEmptyTrimmed(existing?.email);

    const candidateName =
      nonEmptyTrimmed(authUserName) ||
      nonEmptyTrimmed(authUser?.name) ||
      nonEmptyTrimmed(identity.name) ||
      nonEmptyTrimmed(args.name);

    const existingName = nonEmptyTrimmed(existing?.name);
    const name = !isPlaceholderName(candidateName)
      ? candidateName
      : !isPlaceholderName(existingName)
        ? existingName
        : email || "Team Member";

    const avatarUrl =
      nonEmptyTrimmed(authUser?.profilePictureUrl) ||
      nonEmptyTrimmed(identity.pictureUrl) ||
      nonEmptyTrimmed(args.avatarUrl) ||
      nonEmptyTrimmed(existing?.avatarUrl) ||
      undefined;

    if (existing) {
      await ctx.db.patch("users", existing._id, {
        email,
        name,
        avatarUrl,
        updatedAt: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("users", {
      authId: identity.subject,
      email,
      name,
      avatarUrl,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }
    const user = await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", identity.subject))
      .unique();
    if (!user) {
      return [];
    }

    const memberships = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(50);

    const results: Array<{ workspace: Doc<"workspaces">; role: Doc<"workspaceMembers">["role"] }> = [];
    for (const membership of memberships) {
      const workspace = await ctx.db.get("workspaces", membership.workspaceId);
      if (workspace) {
        results.push({ workspace, role: membership.role });
      }
    }
    return results;
  },
});

export const get = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const { membership } = await requireWorkspaceMember(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    if (!workspace) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Workspace not found" });
    }
    return { workspace, role: membership.role };
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    currencyCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const trimmedName = args.name.trim();
    if (!trimmedName) {
      throw new ConvexError({ code: "VALIDATION", message: "Workspace name is required" });
    }

    const now = Date.now();
    const slug = await generateUniqueSlug(ctx, trimmedName);
    const workspaceId = await ctx.db.insert("workspaces", {
      name: trimmedName,
      slug,
      currencyCode: (args.currencyCode ?? "EUR").toUpperCase(),
      ownerUserId: user._id,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("workspaceMembers", {
      workspaceId,
      userId: user._id,
      role: "owner",
      joinedAt: now,
    });

    await seedWorkspaceFixtures(ctx, workspaceId, user._id);

    return workspaceId;
  },
});

export const ensureDefault = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const existingMembership = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .first();

    if (existingMembership) {
      return existingMembership.workspaceId;
    }

    const now = Date.now();
    const defaultName = `${user.name.split(" ")[0] || "Agency"} Workspace`;
    const slug = await generateUniqueSlug(ctx, defaultName);
    const workspaceId = await ctx.db.insert("workspaces", {
      name: defaultName,
      slug,
      currencyCode: "EUR",
      ownerUserId: user._id,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("workspaceMembers", {
      workspaceId,
      userId: user._id,
      role: "owner",
      joinedAt: now,
    });

    await seedWorkspaceFixtures(ctx, workspaceId, user._id);

    return workspaceId;
  },
});

export const update = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.optional(v.string()),
    currencyCode: v.optional(v.string()),
    emailSignature: v.optional(v.string()),
    customVariables: v.optional(v.array(workspaceCustomVariableValidator)),
    clearFields: v.optional(v.array(v.literal("emailSignature"))),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);

    let normalizedName: string | undefined;
    if (args.name !== undefined) {
      const trimmed = args.name.trim();
      if (!trimmed) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Workspace name cannot be empty",
        });
      }
      normalizedName = trimmed;
    }

    let normalizedCurrency: string | undefined;
    if (args.currencyCode !== undefined) {
      const trimmed = args.currencyCode.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(trimmed)) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Currency code must be a 3-letter ISO code (e.g. EUR, USD).",
        });
      }
      normalizedCurrency = trimmed;
    }

    let normalizedSignature: string | undefined;
    if (args.emailSignature !== undefined) {
      if (args.emailSignature.length > 2_000) {
        throw new ConvexError({
          code: "VALIDATION",
          message: "Email signature must be 2,000 characters or fewer.",
        });
      }
      const trimmed = args.emailSignature.trim();
      normalizedSignature = trimmed || undefined;
    }

    let normalizedCustomVariables: WorkspaceCustomVariable[] | undefined;
    if (args.customVariables !== undefined) {
      if (args.customVariables.length > MAX_CUSTOM_VARIABLES) {
        throw new ConvexError({
          code: "VALIDATION",
          message: `You can define up to ${MAX_CUSTOM_VARIABLES} custom variables.`,
        });
      }
      const seenKeys = new Set<string>();
      normalizedCustomVariables = args.customVariables.map((entry) => {
        const key = entry.key.trim();
        const label = entry.label.trim();
        const value = entry.value.trim();

        if (!CUSTOM_VARIABLE_KEY_REGEX.test(key)) {
          throw new ConvexError({
            code: "VALIDATION",
            message: `Invalid variable key "${key}". Use lowercase letters, numbers, and underscores starting with a letter (max 32 characters).`,
          });
        }
        if (seenKeys.has(key)) {
          throw new ConvexError({
            code: "VALIDATION",
            message: `Duplicate custom variable key "${key}".`,
          });
        }
        if (!label || label.length > 64) {
          throw new ConvexError({
            code: "VALIDATION",
            message: `Custom variable "${key}" requires a label (1–64 characters).`,
          });
        }
        if (value.length > 500) {
          throw new ConvexError({
            code: "VALIDATION",
            message: `Value for "${key}" must be 500 characters or fewer.`,
          });
        }
        seenKeys.add(key);
        return { key, label, value };
      });
    }

    const patch: Partial<Doc<"workspaces">> = applyClearFields<
      Doc<"workspaces">,
      "emailSignature"
    >(
      omitUndefined({
        name: normalizedName,
        currencyCode: normalizedCurrency,
        emailSignature: normalizedSignature,
        customVariables: normalizedCustomVariables,
        updatedAt: Date.now(),
      }),
      args.clearFields,
    );

    await ctx.db.patch("workspaces", args.workspaceId, patch);
    return args.workspaceId;
  },
});

export const listMembers = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const memberships = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(100);

    const members: Array<{
      membershipId: Doc<"workspaceMembers">["_id"];
      userId: Doc<"users">["_id"];
      name: string;
      email: string;
      avatarUrl?: string;
      role: Doc<"workspaceMembers">["role"];
      joinedAt: number;
    }> = [];

    for (const membership of memberships) {
      const user = await ctx.db.get("users", membership.userId);
      if (user) {
        members.push({
          membershipId: membership._id,
          userId: user._id,
          name: user.name,
          email: user.email,
          avatarUrl: user.avatarUrl,
          role: membership.role,
          joinedAt: membership.joinedAt,
        });
      }
    }

    return members;
  },
});

export const updateMemberRole = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    membershipId: v.id("workspaceMembers"),
    role: workspaceRoleValidator,
  },
  handler: async (ctx, args) => {
    await requireWorkspaceAdmin(ctx, args.workspaceId);
    const membership = await ctx.db.get("workspaceMembers", args.membershipId);
    if (!membership || membership.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Membership not found" });
    }
    if (membership.role === "owner" && args.role !== "owner") {
      throw new ConvexError({ code: "VALIDATION", message: "Cannot demote the workspace owner" });
    }
    await ctx.db.patch("workspaceMembers", args.membershipId, { role: args.role });
    return args.membershipId;
  },
});
