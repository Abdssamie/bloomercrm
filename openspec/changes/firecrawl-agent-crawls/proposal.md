## Why

Bloomshine Copilot (`convex/crmAgent.ts`) currently only uses basic single-page markdown scrape and shallow web search via `researchWeb`. Agency workflows frequently need deeper brand and creator research — discovering ambassador/press/product pages across an entire site, extracting structured product/rate/branding schemas from media kits and storefronts, and running durable multi-page crawls whose progress streams live into the Copilot drawer and feeds workspace memory.

## What Changes

- **Enhanced Firecrawl v2 Agent Tools (`convex/crmAgentTools.ts`):**
  - Add `mapSite` using `firecrawl.map` for fast domain URL discovery (with optional `search` keyword filter such as `"ambassador"`, `"press"`, `"products"` and bounded `limit`).
  - Add `extractStructuredPage` using Firecrawl v2 `firecrawl.scrape` with `{ type: "json", prompt }` + `"summary"` formats (and optional `"branding"` format) for clean extraction of product catalogs, brand positioning, or creator media-kit details.
  - Add `startSiteCrawl`, `getSiteCrawlStatus`, and `cancelSiteCrawl` tools so the Copilot can kick off durable multi-page crawls (`limit` capped to 25 pages per crawl), inspect stored page excerpts, and cancel active runs.
  - Update `SYSTEM_INSTRUCTIONS` in `convex/crmAgent.ts` so the Copilot knows when to use `mapSite` → `extractStructuredPage` vs `startSiteCrawl` vs `researchWeb`.
- **Tenant-Isolated Durable Crawls & Completion Pipeline (`convex/schema.ts`, `convex/firecrawlCrawls.ts`):**
  - Add an app-owned `firecrawlCrawls` ownership table (`workspaceId`, `userId`, `crawlId`, `jobId`, `url`, `targetType`, `brandId`, `creatorId`, `threadId`, `status`, `pageCount`, `total`, `creditsUsed`, `unstored`, `summary`, `error`, `createdAt`, `updatedAt`, `completedAt`) indexed by `by_workspace`, `by_crawl_id`, `by_workspace_brand`, `by_workspace_creator`, and `by_workspace_thread`.
  - Add workspace-authorized queries/mutations/actions (`listByWorkspace`, `getCrawlWithPages`, `cancelCrawl`, `deleteCrawl`) verifying `requireWorkspaceMember` and `firecrawlCrawls` ownership before calling `FirecrawlClient` (`getCrawl`, `listPages`, `cancelCrawl`, `deleteCrawl`).
  - Wire an `onCrawlComplete` internal mutation callback that updates `firecrawlCrawls` status/counts and schedules a post-crawl synthesis action to generate a concise multi-page digest and persist key takeaways into workspace-scoped Supermemory (`namespace: workspaceId`) when configured.
- **Copilot Drawer Integration (`components/ai/copilot-drawer.tsx`):**
  - Add friendly `TOOL_LABELS` for `mapSite`, `extractStructuredPage`, `startSiteCrawl`, `getSiteCrawlStatus`, and `cancelSiteCrawl` inside `Trace` rows.
  - Add a compact reactive **Active & Recent Site Crawls** panel (`components/ai/crawl-progress-strip.tsx`) inside `CopilotDrawer` subscribing via `useQuery(api.firecrawlCrawls.listByWorkspace, ...)` with zero polling, showing live `pageCount / total` progress, status badge, **Cancel** action while scraping, and a one-click **"Summarize in chat"** action once completed.
  - Keep UI copy 100% product-focused with zero API-key, env-var, or server-implementation references.

## Capabilities

### New Capabilities
- `firecrawl-agent-tools`: Fast site URL mapping (`mapSite`), Firecrawl v2 structured JSON/summary extraction (`extractStructuredPage`), and agent-driven durable crawl tools (`startSiteCrawl`, `getSiteCrawlStatus`, `cancelSiteCrawl`) integrated into `convex/crmAgentTools.ts` and `convex/crmAgent.ts`.
- `durable-site-crawls`: Workspace-owned `firecrawlCrawls` tracking table, authorized reactive crawl/page queries, `onCrawlComplete` post-crawl synthesis + Supermemory indexing, and live progress controls inside `components/ai/copilot-drawer.tsx`.

### Modified Capabilities
<!-- No existing openspec/specs/ entries exist yet; strictly additive to crm-ai-agent-copilot. -->

## Impact

- **Dependencies:** Zero new npm dependencies (`@firecrawl/firecrawl-convex` is already installed and mounted in `convex/convex.config.ts`).
- **Convex backend:** `convex/schema.ts` (`firecrawlCrawls` table), new `convex/firecrawlCrawls.ts`, updates to `convex/crmAgentTools.ts` and `convex/crmAgent.ts`.
- **Next.js UI:** new `components/ai/crawl-progress-strip.tsx`, updates to `components/ai/copilot-drawer.tsx`.
- **Docs:** Update `hackathon.md` Firecrawl partner evidence once implemented.
