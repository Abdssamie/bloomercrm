import { AuthKit, type AuthFunctions } from "@convex-dev/workos-authkit";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { env, query } from "./_generated/server";
import { getCurrentUserDoc } from "./lib/auth";

const authFunctions: AuthFunctions = internal.auth;

export const authKit = new AuthKit<DataModel>(components.workOSAuthKit, {
  authFunctions,
  clientId: env.WORKOS_CLIENT_ID,
  apiKey: env.WORKOS_API_KEY,
  webhookSecret: env.WORKOS_WEBHOOK_SECRET,
  actionSecret: env.WORKOS_ACTION_SECRET,
});

function formatUserName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  email: string,
): string {
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();
  return fullName || email;
}

export const { authKitEvent } = authKit.events({
  "user.created": async (ctx, event) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", event.data.id))
      .unique();

    const name = formatUserName(
      event.data.firstName,
      event.data.lastName,
      event.data.email,
    );

    if (existing) {
      await ctx.db.patch("users", existing._id, {
        email: event.data.email,
        name,
        avatarUrl: event.data.profilePictureUrl ?? undefined,
        updatedAt: now,
      });
      return;
    }

    await ctx.db.insert("users", {
      authId: event.data.id,
      email: event.data.email,
      name,
      avatarUrl: event.data.profilePictureUrl ?? undefined,
      createdAt: now,
      updatedAt: now,
    });
  },

  "user.updated": async (ctx, event) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", event.data.id))
      .unique();

    if (!existing) {
      console.warn(`WorkOS user.updated for unknown user: ${event.data.id}`);
      return;
    }

    const name = formatUserName(
      event.data.firstName,
      event.data.lastName,
      event.data.email,
    );

    await ctx.db.patch("users", existing._id, {
      email: event.data.email,
      name,
      avatarUrl: event.data.profilePictureUrl ?? undefined,
      updatedAt: Date.now(),
    });
  },

  "user.deleted": async (ctx, event) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", event.data.id))
      .unique();

    if (!existing) {
      console.warn(`WorkOS user.deleted for unknown user: ${event.data.id}`);
      return;
    }

    const memberships = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_user", (q) => q.eq("userId", existing._id))
      .take(100);

    for (const membership of memberships) {
      await ctx.db.delete("workspaceMembers", membership._id);
    }

    await ctx.db.delete("users", existing._id);
  },
});

export const { backfillUsers } = authKit.utils();

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    return await getCurrentUserDoc(ctx);
  },
});

export const getAuthKitUser = query({
  args: {},
  handler: async (ctx) => {
    return await authKit.getAuthUser(ctx);
  },
});
