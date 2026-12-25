import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type DbCtx = QueryCtx | MutationCtx;

export async function requireIdentity(ctx: DbCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({ code: "UNAUTHENTICATED", message: "Authentication required" });
  }
  return identity;
}

export async function getCurrentUserDoc(ctx: DbCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }
  return await ctx.db
    .query("users")
    .withIndex("by_auth_id", (q) => q.eq("authId", identity.subject))
    .unique();
}

export async function requireUser(ctx: DbCtx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_auth_id", (q) => q.eq("authId", identity.subject))
    .unique();
  if (!user) {
    throw new ConvexError({
      code: "USER_NOT_SYNCED",
      message: "User profile is not synced yet. Sign in again or run workspace setup.",
    });
  }
  return user;
}

export async function requireWorkspaceMember(
  ctx: DbCtx,
  workspaceId: Id<"workspaces">,
): Promise<{ user: Doc<"users">; membership: Doc<"workspaceMembers"> }> {
  const user = await requireUser(ctx);
  const membership = await ctx.db
    .query("workspaceMembers")
    .withIndex("by_workspace_user", (q) =>
      q.eq("workspaceId", workspaceId).eq("userId", user._id),
    )
    .unique();
  if (!membership) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "You do not have access to this workspace",
    });
  }
  return { user, membership };
}

export async function requireWorkspaceAdmin(
  ctx: DbCtx,
  workspaceId: Id<"workspaces">,
): Promise<{ user: Doc<"users">; membership: Doc<"workspaceMembers"> }> {
  const context = await requireWorkspaceMember(ctx, workspaceId);
  if (context.membership.role !== "owner" && context.membership.role !== "admin") {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Admin or owner role is required for this action",
    });
  }
  return context;
}

export function computeAgencyMargin(
  brandPrice: number | undefined,
  creatorPayout: number | undefined,
): number | undefined {
  if (brandPrice === undefined && creatorPayout === undefined) {
    return undefined;
  }
  return Math.round(((brandPrice ?? 0) - (creatorPayout ?? 0)) * 100) / 100;
}

export function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "workspace";
}

export function omitUndefined<T extends Record<string, unknown>>(
  value: T,
): Partial<T> {
  const result: Partial<T> = {};
  for (const key of Object.keys(value) as Array<keyof T>) {
    if (value[key] !== undefined) {
      result[key] = value[key];
    }
  }
  return result;
}
