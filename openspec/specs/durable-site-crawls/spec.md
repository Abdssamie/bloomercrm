# durable-site-crawls Specification

## Purpose
TBD - created by archiving change firecrawl-agent-crawls. Update Purpose after archive.
## Requirements
### Requirement: Workspace-isolated crawl ownership and reactive progress
The system SHALL store every crawl in an app-owned `firecrawlCrawls` table (`workspaceId`, `userId`, `crawlId`, `jobId`, `url`, `targetType`, optional `brandId`/`creatorId`/`threadId`, `status`, `pageCount`, `total`, `creditsUsed`, `unstored`, `summary`, `error`, timestamps) indexed by `by_workspace`, `by_crawl_id`, `by_workspace_brand`, `by_workspace_creator`, and `by_workspace_thread`. All public queries, cancel actions, and delete mutations SHALL verify `requireWorkspaceMember` and matching `workspaceId`.

#### Scenario: Cross-workspace crawl access denied
- **WHEN** a user requests pages, cancels, or deletes a crawl whose `firecrawlCrawls.workspaceId` differs from their active workspace
- **THEN** the system rejects the request with a `FORBIDDEN` or `NOT_FOUND` error and returns no page data

### Requirement: Automatic webhook vs poll mode and completion callback
The system SHALL select `"webhook"` mode when `FIRECRAWL_WEBHOOK_SECRET` is configured and `"poll"` mode otherwise, and SHALL register an `onCrawlComplete` internal mutation that updates `firecrawlCrawls` and schedules `summarizeCompletedCrawl` to save a concise digest on `firecrawlCrawls.summary` and persist workspace-namespaced takeaways in Supermemory (`namespace: workspaceId`) when available.

#### Scenario: Completed crawl synthesizes digest and feeds workspace memory
- **WHEN** a durable crawl finishes with status `"completed"`
- **THEN** `onCrawlComplete` records completion counts, schedules `summarizeCompletedCrawl` over a bounded set of stored pages, saves the digest on `firecrawlCrawls.summary`, and stores takeaways in Supermemory scoped strictly to `workspaceId` when configured

### Requirement: Reactive crawl progress strip in Copilot Drawer
The system SHALL render a compact `CrawlProgressStrip` inside `components/ai/copilot-drawer.tsx` subscribing reactively via `useQuery(api.firecrawlCrawls.listByWorkspace, ...)` with zero polling, displaying `pageCount / total` progress, status badge, a **Cancel** control while scraping, a **"Summarize in chat"** action when completed, and friendly `TOOL_LABELS` for all new Firecrawl tools inside `Trace` rows. UI copy SHALL contain zero API-key, env-var, or server-implementation references.

#### Scenario: Live crawl progress and one-click chat summary
- **WHEN** a user triggers a site crawl from the Copilot drawer
- **THEN** the progress strip updates live as pages arrive, allows cancelling while active, and sends a grounded summary request into the active chat thread when **"Summarize in chat"** is clicked

