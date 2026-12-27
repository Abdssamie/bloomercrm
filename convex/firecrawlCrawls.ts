import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { FirecrawlClient } from "@firecrawl/firecrawl-convex";
import { addMemoryTool } from "@supermemory/tools/ai-sdk";
import { generateText } from "ai";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  action,
  env,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { requireWorkspaceMember } from "./lib/auth";
import { captureConvexException } from "./lib/sentry";
import {
  firecrawlCrawlStatusValidator,
  firecrawlCrawlTargetTypeValidator,
  type FirecrawlCrawlStatus,
} from "./lib/validators";

const firecrawl = new FirecrawlClient(components.firecrawl);

const GEMINI_MODEL_ID = "gemini-3-flash-preview";
const DEFAULT_LIST_LIMIT = 15;
const MAX_LIST_LIMIT = 25;
export const DEFAULT_CRAWL_PAGES = 10;
export const MAX_CRAWL_PAGES = 25;
export const MAX_CONCURRENT_ACTIVE_CRAWLS = 2;
const SUMMARY_MAX_PAGES = 15;
const SUMMARY_CHARS_PER_PAGE = 1_100;
const SUMMARY_TOTAL_MAX_CHARS = 14_000;
const PAGE_EXCERPT_CHARS = 1_200;
const MAX_PATHS_COUNT = 10;
const MAX_PATH_LENGTH = 120;

const crawlContextValidator = v.object({
  workspaceId: v.optional(v.id("workspaces")),
  userId: v.optional(v.id("users")),
  brandId: v.optional(v.id("brands")),
  creatorId: v.optional(v.id("creators")),
  threadId: v.optional(v.string()),
});

export function isSafeHttpUrl(raw: string | undefined): raw is string {
  if (!raw) {
    return false;
  }
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function clampCrawlLimit(limit: number | undefined): number {
  return Math.min(
    Math.max(Math.round(limit ?? DEFAULT_CRAWL_PAGES), 1),
    MAX_CRAWL_PAGES,
  );
}

function sanitizePathList(paths: string[] | undefined): string[] | undefined {
  if (!paths || paths.length === 0) {
    return undefined;
  }
  const cleaned = paths
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry.length <= MAX_PATH_LENGTH)
    .slice(0, MAX_PATHS_COUNT);
  return cleaned.length > 0 ? cleaned : undefined;
}

function mergeCrawlWithLiveState(
  row: Doc<"firecrawlCrawls">,
  live: Awaited<ReturnType<FirecrawlClient["getCrawl"]>>,
) {
  return {
    _id: row._id,
    workspaceId: row.workspaceId,
    userId: row.userId,
    crawlId: row.crawlId,
    jobId: live?.jobId ?? row.jobId,
    url: row.url,
    targetType: row.targetType,
    brandId: row.brandId,
    creatorId: row.creatorId,
    threadId: row.threadId,
    status: (live?.status ?? row.status) as FirecrawlCrawlStatus,
    pageCount: live?.pageCount ?? row.pageCount,
    total: live?.total ?? row.total,
    creditsUsed: live?.creditsUsed ?? row.creditsUsed,
    unstored: live?.unstored ?? row.unstored,
    summary: row.summary,
    error: live?.error ?? row.error,
    createdAt: row.createdAt,
    updatedAt: Math.max(row.updatedAt, live?.updatedAt ?? 0),
    completedAt: live?.completedAt ?? row.completedAt,
  };
}

function buildFallbackDigest(
  url: string,
  pages: Array<{ url: string; title?: string; excerpt: string }>,
): string {
  const lines = [
    `Site scan summary for ${url} (${pages.length} page${pages.length === 1 ? "" : "s"} analyzed):`,
  ];
  for (const page of pages.slice(0, 8)) {
    const label = page.title?.trim() || page.url;
    lines.push(`- ${label}: ${page.url}`);
  }
  return lines.join("\n").slice(0, 2_000);
}

// ============================================================================
// Public workspace-authorized queries, mutations & actions
// ============================================================================

export const listByWorkspace = query({
  args: {
    workspaceId: v.id("workspaces"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const limit = Math.min(
      Math.max(Math.round(args.limit ?? DEFAULT_LIST_LIMIT), 1),
      MAX_LIST_LIMIT,
    );
    const rows = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .order("desc")
      .take(limit);

    return await Promise.all(
      rows.map(async (row) => {
        const live = await firecrawl.getCrawl(ctx, row.crawlId);
        return mergeCrawlWithLiveState(row, live);
      }),
    );
  },
});

export const getCrawlWithPages = query({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
    paginationOpts: v.optional(paginationOptsValidator),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row || row.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Site scan not found or you do not have access to it.",
      });
    }

    const [live, pageResult] = await Promise.all([
      firecrawl.getCrawl(ctx, row.crawlId),
      firecrawl.listPages(ctx, {
        crawlId: row.crawlId,
        paginationOpts: args.paginationOpts ?? {
          numItems: 15,
          cursor: null,
        },
      }),
    ]);

    return {
      crawl: mergeCrawlWithLiveState(row, live),
      pages: pageResult.page.map((page) => ({
        _id: page._id,
        url: page.url,
        title:
          typeof page.metadata?.title === "string"
            ? page.metadata.title
            : undefined,
        description:
          typeof page.metadata?.description === "string"
            ? page.metadata.description
            : undefined,
        excerpt: (
          page.summary ??
          page.markdown ??
          (typeof page.metadata?.description === "string"
            ? page.metadata.description
            : "")
        ).slice(0, PAGE_EXCERPT_CHARS),
        truncated: page.truncated,
        scrapedAt: page.scrapedAt,
      })),
      isDone: pageResult.isDone,
      continueCursor: pageResult.continueCursor,
    };
  },
});

export const cancelCrawl = action({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
  },
  handler: async (ctx, args): Promise<{ cancelled: boolean; status: FirecrawlCrawlStatus }> => {
    const record = await ctx.runQuery(
      internal.firecrawlCrawls.authorizeCrawlAccessInternal,
      {
        workspaceId: args.workspaceId,
        crawlId: args.crawlId,
      },
    );

    if (record.status !== "scraping") {
      return { cancelled: false, status: record.status };
    }

    try {
      await firecrawl.cancelCrawl(ctx, args.crawlId);
      await ctx.runMutation(internal.firecrawlCrawls.markCrawlStatusInternal, {
        crawlId: args.crawlId,
        status: "cancelled",
        completedAt: Date.now(),
      });
      return { cancelled: true, status: "cancelled" };
    } catch (error) {
      await captureConvexException(error, {
        action: "firecrawlCrawls.cancelCrawl",
        partner: "firecrawl",
        workspaceId: args.workspaceId,
      });
      throw new ConvexError({
        code: "CRAWL_CANCEL_FAILED",
        message: "Could not cancel this site scan right now. Please try again.",
      });
    }
  },
});

export const deleteCrawl = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row || row.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Site scan not found or you do not have access to it.",
      });
    }

    await ctx.db.delete("firecrawlCrawls", row._id);
    const live = await firecrawl.getCrawl(ctx, args.crawlId);
    if (live) {
      await firecrawl.deleteCrawl(ctx, args.crawlId);
    }
    return { deleted: true };
  },
});

// ============================================================================
// Internal queries, mutations & actions (closed-over workspaceId from agent)
// ============================================================================

export const authorizeCrawlAccessInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row || row.workspaceId !== args.workspaceId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Site scan not found or you do not have access to it.",
      });
    }

    const live = await firecrawl.getCrawl(ctx, row.crawlId);
    return mergeCrawlWithLiveState(row, live);
  },
});

export const getCrawlForWorkspaceInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row || row.workspaceId !== args.workspaceId) {
      return null;
    }

    const live = await firecrawl.getCrawl(ctx, row.crawlId);
    return mergeCrawlWithLiveState(row, live);
  },
});

export const getCrawlWithPagesInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
    pageLimit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row || row.workspaceId !== args.workspaceId) {
      return null;
    }

    const numItems = Math.min(Math.max(Math.round(args.pageLimit ?? 10), 1), 20);
    const [live, pageResult] = await Promise.all([
      firecrawl.getCrawl(ctx, row.crawlId),
      firecrawl.listPages(ctx, {
        crawlId: row.crawlId,
        paginationOpts: { numItems, cursor: null },
      }),
    ]);

    return {
      crawl: mergeCrawlWithLiveState(row, live),
      pages: pageResult.page.map((page) => ({
        url: page.url,
        title:
          typeof page.metadata?.title === "string"
            ? page.metadata.title
            : undefined,
        excerpt: (
          page.summary ??
          page.markdown ??
          (typeof page.metadata?.description === "string"
            ? page.metadata.description
            : "")
        ).slice(0, PAGE_EXCERPT_CHARS),
        truncated: page.truncated,
      })),
    };
  },
});

export const prepareStartCrawlInternal = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
  },
  handler: async (ctx, args) => {
    if (args.brandId) {
      const brand = await ctx.db.get("brands", args.brandId);
      if (!brand || brand.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Brand not found in this workspace.",
        });
      }
    }
    if (args.creatorId) {
      const creator = await ctx.db.get("creators", args.creatorId);
      if (!creator || creator.workspaceId !== args.workspaceId) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Creator not found in this workspace.",
        });
      }
    }

    const recent = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .order("desc")
      .take(MAX_LIST_LIMIT);

    let activeCount = 0;
    for (const row of recent) {
      if (row.status !== "scraping") {
        continue;
      }
      const live = await firecrawl.getCrawl(ctx, row.crawlId);
      if (!live || live.status === "scraping") {
        activeCount += 1;
      }
    }

    return { activeCount };
  },
});

export const recordCrawlStartedInternal = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    crawlId: v.string(),
    jobId: v.optional(v.string()),
    url: v.string(),
    targetType: firecrawlCrawlTargetTypeValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    threadId: v.optional(v.string()),
    total: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("firecrawlCrawls", {
      workspaceId: args.workspaceId,
      userId: args.userId,
      crawlId: args.crawlId,
      jobId: args.jobId,
      url: args.url,
      targetType: args.targetType,
      brandId: args.brandId,
      creatorId: args.creatorId,
      threadId: args.threadId,
      status: "scraping",
      pageCount: 0,
      total: args.total,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const markCrawlStatusInternal = internalMutation({
  args: {
    crawlId: v.string(),
    status: firecrawlCrawlStatusValidator,
    completedAt: v.optional(v.number()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();
    if (!row) {
      return;
    }
    await ctx.db.patch("firecrawlCrawls", row._id, {
      status: args.status,
      updatedAt: Date.now(),
      ...(args.completedAt !== undefined ? { completedAt: args.completedAt } : {}),
      ...(args.error !== undefined ? { error: args.error } : {}),
    });
  },
});

export const startCrawlInternal = internalAction({
  args: {
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    url: v.string(),
    limit: v.optional(v.number()),
    includePaths: v.optional(v.array(v.string())),
    excludePaths: v.optional(v.array(v.string())),
    targetType: v.optional(firecrawlCrawlTargetTypeValidator),
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    threadId: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    ok: true;
    crawlId: string;
    jobId: string;
    url: string;
    status: "scraping";
    limit: number;
  } | {
    ok: false;
    error: string;
  }> => {
    const normalizedUrl = args.url.trim();
    if (!isSafeHttpUrl(normalizedUrl)) {
      return {
        ok: false,
        error: "Please provide a valid HTTP or HTTPS website URL.",
      };
    }

    let prep: { activeCount: number };
    try {
      prep = await ctx.runQuery(
        internal.firecrawlCrawls.prepareStartCrawlInternal,
        {
          workspaceId: args.workspaceId,
          brandId: args.brandId,
          creatorId: args.creatorId,
        },
      );
    } catch {
      return {
        ok: false,
        error: "The linked brand or creator could not be found in this workspace.",
      };
    }

    if (prep.activeCount >= MAX_CONCURRENT_ACTIVE_CRAWLS) {
      return {
        ok: false,
        error:
          "This workspace already has 2 active site scans running. Wait for one to finish or cancel an active scan before starting another.",
      };
    }

    const limit = clampCrawlLimit(args.limit);
    const includePaths = sanitizePathList(args.includePaths);
    const excludePaths = sanitizePathList(args.excludePaths);
    const mode = env.FIRECRAWL_WEBHOOK_SECRET?.trim() ? "webhook" : "poll";

    try {
      const started = await firecrawl.startCrawl(ctx, {
        url: normalizedUrl,
        mode,
        options: {
          limit,
          ...(includePaths ? { includePaths } : {}),
          ...(excludePaths ? { excludePaths } : {}),
          scrapeOptions: {
            formats: ["markdown"],
            onlyMainContent: true,
          },
        },
        onComplete: internal.firecrawlCrawls.onCrawlComplete,
        context: {
          workspaceId: args.workspaceId,
          userId: args.userId,
          brandId: args.brandId,
          creatorId: args.creatorId,
          threadId: args.threadId,
        },
      });

      await ctx.runMutation(internal.firecrawlCrawls.recordCrawlStartedInternal, {
        workspaceId: args.workspaceId,
        userId: args.userId,
        crawlId: started.crawlId,
        jobId: started.jobId,
        url: normalizedUrl,
        targetType: args.targetType ?? "general",
        brandId: args.brandId,
        creatorId: args.creatorId,
        threadId: args.threadId,
        total: limit,
      });

      return {
        ok: true,
        crawlId: started.crawlId,
        jobId: started.jobId,
        url: normalizedUrl,
        status: "scraping",
        limit,
      };
    } catch (error) {
      await captureConvexException(error, {
        action: "firecrawlCrawls.startCrawlInternal",
        partner: "firecrawl",
        workspaceId: args.workspaceId,
      });
      return {
        ok: false,
        error: "Could not start the site scan right now. Please try again shortly.",
      };
    }
  },
});

export const cancelCrawlInternal = internalAction({
  args: {
    workspaceId: v.id("workspaces"),
    crawlId: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ ok: boolean; status?: FirecrawlCrawlStatus; message: string }> => {
    const record = await ctx.runQuery(
      internal.firecrawlCrawls.getCrawlForWorkspaceInternal,
      {
        workspaceId: args.workspaceId,
        crawlId: args.crawlId,
      },
    );
    if (!record) {
      return {
        ok: false,
        message: "Site scan not found in this workspace.",
      };
    }
    if (record.status !== "scraping") {
      return {
        ok: true,
        status: record.status,
        message: `Site scan is already ${record.status}.`,
      };
    }

    try {
      await firecrawl.cancelCrawl(ctx, args.crawlId);
      await ctx.runMutation(internal.firecrawlCrawls.markCrawlStatusInternal, {
        crawlId: args.crawlId,
        status: "cancelled",
        completedAt: Date.now(),
      });
      return {
        ok: true,
        status: "cancelled",
        message: "Site scan cancelled.",
      };
    } catch (error) {
      await captureConvexException(error, {
        action: "firecrawlCrawls.cancelCrawlInternal",
        partner: "firecrawl",
        workspaceId: args.workspaceId,
      });
      return {
        ok: false,
        message: "Could not cancel this site scan right now. Please try again.",
      };
    }
  },
});

export const onCrawlComplete = internalMutation({
  args: {
    crawlId: v.string(),
    jobId: v.optional(v.string()),
    status: v.union(
      v.literal("completed"),
      v.literal("failed"),
      v.literal("cancelled"),
    ),
    pageCount: v.number(),
    unstored: v.optional(v.number()),
    error: v.optional(v.string()),
    context: v.optional(crawlContextValidator),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row) {
      return null;
    }

    const live = await firecrawl.getCrawl(ctx, args.crawlId);
    const now = Date.now();

    await ctx.db.patch("firecrawlCrawls", row._id, {
      status: args.status,
      pageCount: args.pageCount,
      ...(args.jobId !== undefined ? { jobId: args.jobId } : {}),
      ...(live?.total !== undefined ? { total: live.total } : {}),
      ...(live?.creditsUsed !== undefined ? { creditsUsed: live.creditsUsed } : {}),
      ...(args.unstored !== undefined ? { unstored: args.unstored } : {}),
      ...(args.error !== undefined ? { error: args.error } : {}),
      updatedAt: now,
      completedAt: now,
    });

    if (args.status === "completed" && args.pageCount > 0) {
      await ctx.scheduler.runAfter(
        0,
        internal.firecrawlCrawls.summarizeCompletedCrawl,
        { crawlId: args.crawlId },
      );
    }

    return null;
  },
});

export const getCrawlPagesForSummaryInternal = internalQuery({
  args: {
    crawlId: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();

    if (!row || row.summary) {
      return null;
    }

    const pageResult = await firecrawl.listPages(ctx, {
      crawlId: args.crawlId,
      paginationOpts: { numItems: SUMMARY_MAX_PAGES, cursor: null },
    });

    let remaining = SUMMARY_TOTAL_MAX_CHARS;
    const pages: Array<{ url: string; title?: string; excerpt: string }> = [];
    for (const page of pageResult.page) {
      if (remaining <= 150) {
        break;
      }
      const rawContent =
        page.summary ??
        page.markdown ??
        (typeof page.metadata?.description === "string"
          ? page.metadata.description
          : "");
      const excerpt = rawContent
        .trim()
        .slice(0, Math.min(SUMMARY_CHARS_PER_PAGE, remaining));
      pages.push({
        url: page.url,
        title:
          typeof page.metadata?.title === "string"
            ? page.metadata.title
            : undefined,
        excerpt,
      });
      remaining -= excerpt.length;
    }

    return {
      workspaceId: row.workspaceId,
      url: row.url,
      targetType: row.targetType,
      pageCount: row.pageCount,
      pages,
    };
  },
});

export const saveCrawlSummaryInternal = internalMutation({
  args: {
    crawlId: v.string(),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("firecrawlCrawls")
      .withIndex("by_crawl_id", (q) => q.eq("crawlId", args.crawlId))
      .unique();
    if (!row) {
      return;
    }
    await ctx.db.patch("firecrawlCrawls", row._id, {
      summary: args.summary.trim().slice(0, 3_000),
      updatedAt: Date.now(),
    });
  },
});

export const summarizeCompletedCrawl = internalAction({
  args: {
    crawlId: v.string(),
  },
  handler: async (ctx, args) => {
    const payload = await ctx.runQuery(
      internal.firecrawlCrawls.getCrawlPagesForSummaryInternal,
      { crawlId: args.crawlId },
    );

    if (!payload || payload.pages.length === 0) {
      return;
    }

    const digestInput = payload.pages
      .map((page, index) => {
        const heading = page.title ? `${page.title} (${page.url})` : page.url;
        return `[${index + 1}] ${heading}\n${page.excerpt}`;
      })
      .join("\n\n---\n\n");

    let summary = buildFallbackDigest(payload.url, payload.pages);
    const geminiKey = env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();

    if (geminiKey) {
      try {
        const google = createGoogleGenerativeAI({ apiKey: geminiKey });
        const result = await generateText({
          model: google(GEMINI_MODEL_ID),
          system:
            "Summarize crawled website pages for an influencer marketing agency CRM. Return concise, factual bullet points covering positioning, key products or offerings, partnership/ambassador/media-kit pages, contact pathways, and notable audience signals. Keep it under 220 words. Do not invent facts or use emojis.",
          prompt: `Website: ${payload.url}\nTarget type: ${payload.targetType}\nPages analyzed: ${payload.pages.length}\n\n${digestInput}`,
        });
        const generated = result.text.trim();
        if (generated) {
          summary = generated.slice(0, 2_500);
        }
      } catch (error) {
        await captureConvexException(error, {
          action: "firecrawlCrawls.summarizeCompletedCrawl",
          partner: "firecrawl",
          workspaceId: payload.workspaceId,
        });
      }
    }

    await ctx.runMutation(internal.firecrawlCrawls.saveCrawlSummaryInternal, {
      crawlId: args.crawlId,
      summary,
    });

    const supermemoryApiKey = env.SUPERMEMORY_API_KEY?.trim();
    if (supermemoryApiKey) {
      try {
        const addMemory = addMemoryTool(supermemoryApiKey, {
          namespace: payload.workspaceId,
        });
        if (addMemory.execute) {
          const memoryContent = `Site scan (${payload.targetType}) for ${payload.url} (${payload.pageCount} pages):\n${summary}`.slice(
            0,
            2_800,
          );
          await addMemory.execute(
            { memory: memoryContent },
            {
              toolCallId: `crawl-summary-${args.crawlId}`,
              messages: [],
              context: undefined,
            },
          );
        }
      } catch (error) {
        await captureConvexException(error, {
          action: "firecrawlCrawls.persistCrawlMemory",
          partner: "supermemory",
          workspaceId: payload.workspaceId,
        });
      }
    }
  },
});
