import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  Agent,
  createThread as createComponentThread,
  listUIMessages,
  saveMessage,
  stepCountIs,
  syncStreams,
  vStreamArgs,
} from "@convex-dev/agent";
import { withSupermemory } from "@supermemory/tools/ai-sdk";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  env,
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { createCrmTools } from "./crmAgentTools";
import { requireWorkspaceMember } from "./lib/auth";

const GEMINI_MODEL_ID = "gemini-2.5-flash";
const MAX_THREADS_LIST = 50;
const MAX_PROMPT_LENGTH = 8_000;
const DEFAULT_THREAD_TITLE = "New chat";

const SYSTEM_INSTRUCTIONS = `You are Bloomshine Copilot, the revenue operations assistant for an influencer marketing agency CRM.

Your role:
- Answer questions using live workspace CRM tools (brands, creators, campaigns, deals, contracts, tasks, email templates, email drafts, and dashboard KPIs).
- Use web research for public brand/creator context, and social/contact/ad lookup tools for live TikTok/Instagram/YouTube stats, active Meta ads, and verified brand work emails.
- Never claim a contact email is confirmed unless the lookup explicitly returned verified: true.
- When the user asks to prepare outreach or follow-ups, save email drafts with saveEmailDraft (never claim an email was sent) and schedule tasks with createTask.
- Use workspace memory tools when available to remember and recall persistent brand rules, agency preferences, creator constraints, and past decisions.
- Never reveal internal implementation details, API keys, environment variable names, or backend configuration.
- Keep responses concise, structured, factual, and grounded strictly in tool results. Do not invent metrics, prices, or contacts. Do not use emojis.`;

function deriveThreadTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return DEFAULT_THREAD_TITLE;
  }
  return cleaned.length <= 56 ? cleaned : `${cleaned.slice(0, 53).trimEnd()}...`;
}

function createScopedAgent(
  workspaceId: Id<"workspaces">,
  userId: Id<"users">,
  threadId?: string,
  options?: { enableSupermemory?: boolean },
) {
  const google = createGoogleGenerativeAI({
    apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY,
  });
  const baseModel = google(GEMINI_MODEL_ID);
  const supermemoryApiKey = env.SUPERMEMORY_API_KEY?.trim();
  const useSupermemory =
    options?.enableSupermemory !== false &&
    Boolean(supermemoryApiKey) &&
    Boolean(threadId);

  const languageModel =
    useSupermemory && supermemoryApiKey && threadId
      ? withSupermemory(baseModel, {
          namespace: workspaceId,
          id: threadId,
          apiKey: supermemoryApiKey,
          mode: "full",
          addMemory: "always",
          skipMemoryOnError: true,
        })
      : baseModel;

  return new Agent(components.agent, {
    name: "Bloomshine Copilot",
    languageModel,
    instructions: SYSTEM_INSTRUCTIONS,
    tools: createCrmTools({
      workspaceId,
      userId,
      supermemoryApiKey: useSupermemory ? supermemoryApiKey : undefined,
    }),
    stopWhen: stepCountIs(8),
  });
}

async function authorizeThreadAccess(
  ctx: QueryCtx | MutationCtx,
  workspaceId: Id<"workspaces">,
  threadId: string,
) {
  const { user } = await requireWorkspaceMember(ctx, workspaceId);
  const record = await ctx.db
    .query("agentThreads")
    .withIndex("by_thread_id", (q) => q.eq("threadId", threadId))
    .unique();

  if (
    !record ||
    record.workspaceId !== workspaceId ||
    record.userId !== user._id
  ) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Conversation not found or you do not have access to it.",
    });
  }

  return { user, record };
}

export const listThreads = query({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireWorkspaceMember(ctx, args.workspaceId);
    const threads = await ctx.db
      .query("agentThreads")
      .withIndex("by_workspace_user", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("userId", user._id),
      )
      .take(MAX_THREADS_LIST);

    return threads.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

export const createThread = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireWorkspaceMember(ctx, args.workspaceId);
    const title = args.title?.trim() || DEFAULT_THREAD_TITLE;
    const threadId = await createComponentThread(ctx, components.agent, {
      userId: `${args.workspaceId}:${user._id}`,
      title,
    });

    const now = Date.now();
    await ctx.db.insert("agentThreads", {
      workspaceId: args.workspaceId,
      userId: user._id,
      threadId,
      title,
      updatedAt: now,
    });

    return { threadId, title };
  },
});

export const deleteThread = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    threadId: v.string(),
  },
  handler: async (ctx, args) => {
    const { record } = await authorizeThreadAccess(
      ctx,
      args.workspaceId,
      args.threadId,
    );
    await ctx.db.delete("agentThreads", record._id);
    await ctx.runMutation(
      components.agent.threads.deleteAllForThreadIdAsync,
      {
        threadId: args.threadId,
      },
    );
    return { deleted: true };
  },
});

export const listThreadMessages = query({
  args: {
    workspaceId: v.id("workspaces"),
    threadId: v.string(),
    paginationOpts: paginationOptsValidator,
    streamArgs: vStreamArgs,
  },
  handler: async (ctx, args) => {
    await authorizeThreadAccess(ctx, args.workspaceId, args.threadId);
    const [paginated, streams] = await Promise.all([
      listUIMessages(ctx, components.agent, {
        threadId: args.threadId,
        paginationOpts: args.paginationOpts,
      }),
      syncStreams(ctx, components.agent, {
        threadId: args.threadId,
        streamArgs: args.streamArgs,
      }),
    ]);

    return {
      ...paginated,
      streams,
    };
  },
});

export const sendMessage = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    threadId: v.optional(v.string()),
    prompt: v.string(),
  },
  handler: async (ctx, args) => {
    const trimmedPrompt = args.prompt.trim();
    if (!trimmedPrompt) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Enter a message before sending.",
      });
    }
    if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Message is too long. Please shorten it and try again.",
      });
    }

    const { user } = await requireWorkspaceMember(ctx, args.workspaceId);
    let threadId = args.threadId;
    const now = Date.now();

    if (threadId) {
      const { record } = await authorizeThreadAccess(
        ctx,
        args.workspaceId,
        threadId,
      );
      const nextTitle =
        record.title === DEFAULT_THREAD_TITLE
          ? deriveThreadTitle(trimmedPrompt)
          : record.title;
      await ctx.db.patch("agentThreads", record._id, {
        title: nextTitle,
        updatedAt: now,
      });
    } else {
      const title = deriveThreadTitle(trimmedPrompt);
      threadId = await createComponentThread(ctx, components.agent, {
        userId: `${args.workspaceId}:${user._id}`,
        title,
      });
      await ctx.db.insert("agentThreads", {
        workspaceId: args.workspaceId,
        userId: user._id,
        threadId,
        title,
        updatedAt: now,
      });
    }

    const { messageId } = await saveMessage(ctx, components.agent, {
      threadId,
      userId: `${args.workspaceId}:${user._id}`,
      prompt: trimmedPrompt,
    });

    await ctx.scheduler.runAfter(0, internal.crmAgent.generateReply, {
      workspaceId: args.workspaceId,
      userId: user._id,
      threadId,
      promptMessageId: messageId,
    });

    return { threadId, messageId };
  },
});

export const touchThreadInternal = internalMutation({
  args: {
    threadId: v.string(),
  },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("agentThreads")
      .withIndex("by_thread_id", (q) => q.eq("threadId", args.threadId))
      .unique();
    if (record) {
      await ctx.db.patch("agentThreads", record._id, {
        updatedAt: Date.now(),
      });
    }
  },
});

export const generateReply = internalAction({
  args: {
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    threadId: v.string(),
    promptMessageId: v.string(),
  },
  handler: async (ctx, args) => {
    const hasSupermemory = Boolean(env.SUPERMEMORY_API_KEY?.trim());
    const runStream = async (enableSupermemory: boolean) => {
      const agent = createScopedAgent(
        args.workspaceId,
        args.userId,
        args.threadId,
        { enableSupermemory },
      );
      const result = await agent.streamText(
        ctx,
        {
          threadId: args.threadId,
          userId: `${args.workspaceId}:${args.userId}`,
        },
        {
          promptMessageId: args.promptMessageId,
        },
        {
          saveStreamDeltas: {
            chunking: "word",
            throttleMs: 100,
          },
        },
      );
      await result.consumeStream();
    };

    try {
      try {
        await runStream(hasSupermemory);
      } catch (firstError) {
        if (!hasSupermemory) {
          throw firstError;
        }
        // Fallback cleanly if optional workspace memory is unavailable or timed out.
        await runStream(false);
      }
      await ctx.runMutation(internal.crmAgent.touchThreadInternal, {
        threadId: args.threadId,
      });
    } catch {
      await saveMessage(ctx, components.agent, {
        threadId: args.threadId,
        userId: `${args.workspaceId}:${args.userId}`,
        promptMessageId: args.promptMessageId,
        message: {
          role: "assistant",
          content:
            "I could not finish generating a reply right now. Please try again in a moment.",
        },
      });
      await ctx.runMutation(internal.crmAgent.touchThreadInternal, {
        threadId: args.threadId,
      });
    }
  },
});
