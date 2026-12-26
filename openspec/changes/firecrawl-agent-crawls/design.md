## Context

`@firecrawl/firecrawl-convex@0.1.1` is already installed and mounted in `convex/convex.config.ts` with `httpPrefix: "/firecrawl/"`, `FIRECRAWL_API_KEY`, and optional `FIRECRAWL_WEBHOOK_SECRET`. Meanwhile, the ongoing `crm-ai-agent-copilot` change provides `convex/crmAgent.ts` (`createScopedAgent` running Gemini `gemini-2.5-flash` via `@convex-dev/agent` and Supermemory scoped by `namespace: workspaceId`), `convex/crmAgentTools.ts` (currently exposing basic `researchWeb` with single-page markdown scrape and search), and `components/ai/copilot-drawer.tsx` (right slide-over drawer with `TOOL_LABELS` and collapsible `Trace` disclosures).

This change elevates Firecrawl inside that exact Copilot architecture — adding fast domain mapping, v2 structured JSON/summary extraction, and tenant-isolated durable multi-page crawls with reactive progress and automatic Supermemory synthesis.

## Goals / Non-Goals

**Goals:**
- Expose Firecrawl `map` (`mapSite`), v2 structured JSON/summary `scrape` (`extractStructuredPage`), and durable `startCrawl` / `getCrawl` / `listPages` / `cancelCrawl` as tenant-safe tools in `convex/crmAgentTools.ts`.
- Track every crawl in a workspace-owned `firecrawlCrawls` table so components remain strictly tenant-isolated.
- Auto-select `"webhook"` vs `"poll"` mode safely so crawls work on both cloud deployments and local Convex dev.
- Synthesize completed crawls via `onCrawlComplete` into `firecrawlCrawls.summary` and persist key takeaways into workspace-scoped Supermemory (`namespace: workspaceId`).
- Display live reactive crawl progress, Cancel, and "Summarize in chat" controls directly inside `components/ai/copilot-drawer.tsx` with zero polling and zero API-key/server copy.

**Non-Goals:**
- Unbounded whole-internet crawls (strictly cap `limit <= 25` pages per crawl and max 2 concurrent active crawls per workspace).
- Adding a separate vector database table (reuses Supermemory when configured and Firecrawl component's stored `pages` table).
- Exposing webhook secrets, API keys, env var names, or credit internals in UI copy.

## Decisions

### 1. Workspace Crawl Ownership Table (`firecrawlCrawls`)
- **Decision:** Because `@firecrawl/firecrawl-convex` cannot read `ctx.auth`, every crawl started by the Copilot or UI writes an app-owned `firecrawlCrawls` document keyed by `crawlId`, `workspaceId`, `userId`, and optional `brandId`, `creatorId`, and `threadId`. Every query, cancel, and delete wrapper calls `requireWorkspaceMember(ctx, workspaceId)` and checks `record.workspaceId === workspaceId` before delegating to `FirecrawlClient`.
- **Rationale:** Matches the exact `agentThreads` ownership pattern used by `convex/crmAgent.ts`.

### 2. Webhook vs Poll Mode Selection
- **Decision:** Pass `mode: env.FIRECRAWL_WEBHOOK_SECRET ? "webhook" : "poll"` to `firecrawl.startCrawl`.
- **Rationale:** Local Convex deployments cannot receive Firecrawl webhooks over the public internet, so defaulting to `"poll"` when `FIRECRAWL_WEBHOOK_SECRET` is absent ensures durable crawls work identically in dev and production.

### 3. Crawl Cost & Size Guardrails
- **Decision:** Clamp crawl `limit` to `1..25` (default `10`), set `onlyMainContent: true`, validate URLs with `isSafeHttpUrl` (`http:` / `https:` only), and enforce a maximum of 2 concurrent `"scraping"` crawls per workspace before invoking `firecrawl.startCrawl`.
- **Rationale:** Protects Firecrawl credits, prevents runaway crawls, and keeps post-crawl synthesis concise and fast.

### 4. Seamless Copilot Integration (`convex/crmAgentTools.ts` & `convex/crmAgent.ts`)
- **Decision:** Extend `createCrmTools` to accept optional `threadId` and pass it from `createScopedAgent(workspaceId, userId, threadId)` in `convex/crmAgent.ts` so `startSiteCrawl` automatically links initiated crawls to the active conversation. Update `SYSTEM_INSTRUCTIONS` so Gemini chooses the right tier (`researchWeb` for quick facts, `mapSite` → `extractStructuredPage` for targeted pages/media kits, `startSiteCrawl` for multi-page site audits).

### 5. Post-Crawl `onCrawlComplete` Synthesis + Supermemory Indexing (`convex/firecrawlCrawls.ts`)
- **Decision:** Wire an `onCrawlComplete` internal mutation callback that patches `firecrawlCrawls` (`status`, `pageCount`, `unstored`, `error`, `completedAt`) and, on `"completed"`, schedules `internal.firecrawlCrawls.summarizeCompletedCrawl`. That internal action reads bounded crawled pages (`firecrawl.listPages`, up to 15 pages, safely truncated), produces a concise digest saved to `firecrawlCrawls.summary`, and—when `SUPERMEMORY_API_KEY` is configured—stores the workspace-tagged insight in Supermemory (`namespace: workspaceId`) so subsequent Copilot conversations recall it automatically.

### 6. Live Reactive Strip in `CopilotDrawer` (`components/ai/crawl-progress-strip.tsx`)
- **Decision:** Subscribe via `useQuery(api.firecrawlCrawls.listByWorkspace, ...)` inside a compact collapsible strip rendered in `CopilotDrawer`. Show live `pageCount / total` progress, status badge, **Cancel** button while `"scraping"`, and **"Summarize in chat"** action once `"completed"` (which invokes the drawer's existing `sendMessage` flow with a prompt grounded in that `crawlId`). Register friendly `TOOL_LABELS` for all 5 new tools in `components/ai/copilot-drawer.tsx`.

## Risks / Trade-offs

- **[Risk] Local dev crawls stalling in webhook mode** → Automatically select `mode: "poll"` when `FIRECRAWL_WEBHOOK_SECRET` is unset.
- **[Risk] Runaway crawl credits or slow synthesis** → Cap `limit <= 25`, limit concurrent active crawls to 2 per workspace, and truncate page markdown before summarizing.
- **[Risk] Cross-workspace crawl or page disclosure** → Gate every `getCrawl`, `listPages`, `cancelCrawl`, and `deleteCrawl` wrapper through `firecrawlCrawls` ownership verification + `requireWorkspaceMember`.
- **[Risk] Oversized crawled pages (>1MB)** → Rely on `@firecrawl/firecrawl-convex`'s built-in UTF-8 budgeting (`truncated` / `unstored` flags) and display only clean page counts in UI.

## Migration Plan

Additive `firecrawlCrawls` table in `convex/schema.ts` and additive tools/UI inside the ongoing Copilot stack. Zero breaking changes to existing `crmAgent` threads, `researchWeb`, or enrichment flows.
