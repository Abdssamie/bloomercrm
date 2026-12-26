## 1. Schema & Crawl Ownership Backend

- [ ] 1.1 Update `convex/schema.ts` to add the `firecrawlCrawls` table (`workspaceId`, `userId`, `crawlId`, `jobId`, `url`, `targetType`, `brandId`, `creatorId`, `threadId`, `status`, `pageCount`, `total`, `creditsUsed`, `unstored`, `summary`, `error`, `createdAt`, `updatedAt`, `completedAt`) with `by_workspace`, `by_crawl_id`, `by_workspace_brand`, `by_workspace_creator`, and `by_workspace_thread` indexes.
- [ ] 1.2 Create `convex/firecrawlCrawls.ts` with workspace-authorized `listByWorkspace`, `getCrawlWithPages`, `cancelCrawl`, `deleteCrawl`, plus `startCrawlInternal`, `onCrawlComplete` internal mutation, and scheduled `summarizeCompletedCrawl` internal action (saving a concise digest to `firecrawlCrawls.summary` and persisting key takeaways into workspace-scoped Supermemory when configured).

## 2. Copilot Agent Tool Integration

- [ ] 2.1 Update `createCrmTools` in `convex/crmAgentTools.ts` to accept optional `threadId` and add `mapSite` (`firecrawl.map`), `extractStructuredPage` (Firecrawl v2 `scrape` with `{ type: "json", prompt }` + `"summary"` + optional `"branding"`), `startSiteCrawl` (capped to 1–25 pages, max 2 concurrent active crawls per workspace, auto `webhook`/`poll` mode), `getSiteCrawlStatus`, and `cancelSiteCrawl`.
- [ ] 2.2 Update `convex/crmAgent.ts` (`createScopedAgent` and `SYSTEM_INSTRUCTIONS`) to pass `threadId` to `createCrmTools` and instruct the Copilot on when to choose `researchWeb`, `mapSite` → `extractStructuredPage`, or durable `startSiteCrawl`.

## 3. Copilot Drawer UI Integration

- [ ] 3.1 Create `components/ai/crawl-progress-strip.tsx` subscribing reactively to `api.firecrawlCrawls.listByWorkspace` (zero polling, no `setState` in `useEffect`), rendering live `pageCount / total` progress, status badge, **Cancel** button while scraping, and **"Summarize in chat"** action when completed (zero API-key, env-var, or server copy).
- [ ] 3.2 Update `components/ai/copilot-drawer.tsx` to register `TOOL_LABELS` for `mapSite`, `extractStructuredPage`, `startSiteCrawl`, `getSiteCrawlStatus`, and `cancelSiteCrawl`, mount `<CrawlProgressStrip />` wired to the drawer's `sendMessage` handler, and add a starter suggestion showcasing site mapping/crawling.

## 4. Verification & Build Break Log

- [ ] 4.1 Run `npx convex codegen && pnpm typecheck && pnpm lint && npx next build` and confirm zero errors or warnings.
- [ ] 4.2 Smoke-check cross-workspace crawl access denial, `mapSite` / `extractStructuredPage` / `startSiteCrawl` tool execution inside the Copilot drawer, reactive progress updates, and zero API-key or server references in UI copy.
- [ ] 4.3 Update `hackathon.md` Firecrawl partner evidence and working-tree/commit entry once implemented, passing the redaction scan.
