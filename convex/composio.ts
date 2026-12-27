import { Composio } from "@composio/convex";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { action, env, internalQuery, query } from "./_generated/server";
import { captureConvexException } from "./lib/sentry";

const EMAIL_TOOLKITS = ["gmail", "outlook"] as const;
const emailToolkitValidator = v.union(v.literal("gmail"), v.literal("outlook"));

const allowedCallbackOrigins = env.COMPOSIO_ALLOWED_CALLBACK_ORIGINS
  ? env.COMPOSIO_ALLOWED_CALLBACK_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  : ["http://localhost:3000"];

export const composio = new Composio(components.composio, {
  apiKey: env.COMPOSIO_API_KEY,
  webhookSecret: env.COMPOSIO_WEBHOOK_SECRET,
  allowedCallbackOrigins,
  identify: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity ? { userId: identity.subject } : null;
  },
});

export const {
  syncConnection,
  syncUserConnections,
  listConnections,
  disconnectAccount,
  listTriggerEvents,
} = composio.api();

function assertAllowedCallbackUrl(callbackUrl: string | undefined) {
  if (!callbackUrl) {
    return;
  }
  let parsed: URL;
  try {
    parsed = new URL(callbackUrl);
  } catch {
    throw new ConvexError({
      code: "INVALID_ARGUMENT",
      message: "Callback URL must be a valid HTTP(S) URL",
    });
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new ConvexError({
      code: "INVALID_ARGUMENT",
      message: "Callback URL must use http: or https:",
    });
  }
  const allowed = allowedCallbackOrigins.some(
    (origin) => origin === parsed.origin || origin === `${parsed.origin}/`,
  );
  if (!allowed) {
    throw new ConvexError({
      code: "INVALID_ARGUMENT",
      message: "Callback URL origin is not allowed",
    });
  }
}

export const connectEmailAccount = action({
  args: {
    provider: emailToolkitValidator,
    callbackUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError({
        code: "UNAUTHENTICATED",
        message: "Authentication required",
      });
    }

    assertAllowedCallbackUrl(args.callbackUrl);

    try {
      return await composio.createConnectLink(ctx, {
        userId: identity.subject,
        toolkit: args.provider,
        callbackUrl: args.callbackUrl,
        config: {
          toolkits: [...EMAIL_TOOLKITS],
        },
      });
    } catch (error) {
      await captureConvexException(error, {
        action: "connectEmailAccount",
        partner: "composio",
        tags: { provider: args.provider },
      });
      throw error;
    }
  },
});

export const listEmailConnections = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const connections = await composio.listConnections(ctx, {
      userId: identity.subject,
    });

    return connections.filter(
      (connection) =>
        connection.toolkitSlug === "gmail" ||
        connection.toolkitSlug === "outlook",
    );
  },
});

export const listEmailConnectionsInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const connections = await composio.listConnections(ctx, {
      userId: identity.subject,
    });

    return connections.filter(
      (connection) =>
        connection.toolkitSlug === "gmail" ||
        connection.toolkitSlug === "outlook",
    );
  },
});
