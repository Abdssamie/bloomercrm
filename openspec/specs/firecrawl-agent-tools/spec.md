# firecrawl-agent-tools Specification

## Purpose
TBD - created by archiving change firecrawl-agent-crawls. Update Purpose after archive.
## Requirements
### Requirement: Fast site URL discovery via mapSite
The system SHALL expose a `mapSite` tool in `convex/crmAgentTools.ts` calling `firecrawl.map` with optional `search` keyword filtering and a bounded URL limit, rejecting non-HTTP(S) URLs.

#### Scenario: Copilot discovers ambassador and press pages on a brand domain
- **WHEN** a user asks the Copilot to find partnership, press, or product pages on a brand website
- **THEN** `mapSite` returns a bounded list of discovered HTTP(S) URLs from that domain without starting a full crawl

### Requirement: Structured page extraction via extractStructuredPage
The system SHALL expose an `extractStructuredPage` tool calling Firecrawl v2 `firecrawl.scrape` with `{ type: "json", prompt }` and `"summary"` formats (and optional `"branding"` format), returning structured findings to the Copilot without silently modifying CRM records.

#### Scenario: Copilot extracts creator media-kit or brand storefront details
- **WHEN** a user asks the Copilot to extract structured deliverables, positioning, or product categories from a specific URL
- **THEN** `extractStructuredPage` returns validated JSON fields and summary text grounded in that page without overwriting existing CRM data

### Requirement: Agent-initiated durable crawl tools
The system SHALL expose `startSiteCrawl`, `getSiteCrawlStatus`, and `cancelSiteCrawl` in `createCrmTools` (receiving the active `threadId` from `createScopedAgent`), capping `limit` to `1..25` pages (default `10`), limiting each workspace to at most 2 concurrent `"scraping"` crawls, and returning user-friendly errors without API-key, env-var, or server-implementation copy.

#### Scenario: Copilot starts a bounded multi-page crawl linked to the chat thread
- **WHEN** a user asks the Copilot to run a full site audit of a brand or creator website
- **THEN** `startSiteCrawl` verifies workspace concurrency limits, starts a Firecrawl crawl linked to the workspace and active `threadId`, persists ownership in `firecrawlCrawls`, and returns the crawl identifier and initial status

#### Scenario: Concurrency cap reached
- **WHEN** a workspace already has 2 crawls in `"scraping"` status and `startSiteCrawl` is invoked
- **THEN** the tool refuses to start a third crawl and returns a clear user-friendly message instructing the user to wait or cancel an active crawl

