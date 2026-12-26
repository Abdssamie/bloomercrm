## Context

Bloomshine Revenue Ops is built on Next.js 16 (App Router, Turbopack, `proxy.ts`), React 19, TypeScript (strict), Tailwind v4 (OKLCH theme), shadcn/ui (`new-york`, Radix), Convex (`^1.51.2`), WorkOS AuthKit (`@convex-dev/workos-authkit`), Composio (`@composio/convex`), and Firecrawl (`@firecrawl/firecrawl-convex`).

All core CRM workflows and Brand Shortlist Portals exist, and the user requested a CRM-wide AI Agent powered by `@convex-dev/agent`, their own Google Gemini API key (`@ai-sdk/google`, NOT Convex AI Gateway), **Supermemory** (`@supermemory/tools`), and **Treg** (`https://treg.to/call/<id>`), surfaced as a right-side slide-over drawer built with shadcn AI Elements (`https://ui.shadcn.com/docs/ai-elements`).

## Goals / Non-Goals

**Goals:**
- Deliver a tenant-isolated CRM AI Agent using `@convex-dev/agent` and `@ai-sdk/google` (`gemini-2.5-flash`) with real-time websocket streaming and bounded read/safe-write tools across all CRM tables.
- Persist cross-session workspace memory via `@supermemory/tools` strictly scoped by `workspaceId` namespace with graceful fallback when unconfigured.
- Integrate cost-capped Treg HTTP lookups (`https://treg.to/call/<id>`, `X-Treg-Route-Max-Cost: 0.05`) for TikTok/Instagram/YouTube creator profiles, verified brand work emails (`_treg.verification.verdict === "valid"`), and active Meta Ad Library ads — inside both the AI Agent and Brand/Creator review-and-apply enrichment.
- Provide a right-side slide-over Copilot drawer accessible from every authenticated dashboard route (`SiteHeader`, `⌘J` + button), built with shadcn AI Elements Radix patterns (`Message`, `MessageScroller`, `Bubble`, `Trace`, `InputGroup`, `Suggestion`).
- Keep UI copy clean and product-focused with zero references to API keys, env vars, or server implementation details.

**Non-Goals:**
- Using Convex AI Gateway (user explicitly chose their own Google Gemini API key via `@ai-sdk/google`).
- Autonomous email sending or silent CRM record overwrites without explicit human confirmation.
- Replacing existing CRM CRUD views, tables, or the Brand Shortlist Portal.
- Unbounded table scans or bulk paid Treg loops across all rows.

## Decisions

### 1. Model & Agent Architecture (`@convex-dev/agent` + `@ai-sdk/google`)
- **Decision:** Register `@convex-dev/agent/convex.config` in `convex/convex.config.ts` and declare `GOOGLE_GENERATIVE_AI_API_KEY` (required for the Gemini agent; set from the user's shell `GEMINI_API_KEY` without exposing it). Instantiate `createGoogleGenerativeAI({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })("gemini-2.5-flash")` inside `convex/crmAgent.ts`.
- **Tenant & thread ownership:** Because Convex components cannot read `ctx.auth`, add an app-owned `agentThreads` table in `convex/schema.ts` (`workspaceId`, `userId`, `threadId`, `title`, `updatedAt`) indexed by `by_workspace_user` (`["workspaceId", "userId"]`) and `by_thread_id` (`["threadId"]`). Every public query/mutation calls `requireWorkspaceMember(ctx, workspaceId)` and checks thread ownership. Tool closures receive the verified `workspaceId` and `userId` from the authenticated context — never trusting model-supplied tenant identifiers.
- **Alternative considered:** Convex AI Gateway (`convexGateway`). Rejected because the user explicitly wants to use their own Google Gemini API key.
- **Alternative considered:** Mastra (`@convex-dev/mastra`). Rejected because it duplicates `@convex-dev/agent` orchestration.

### 2. Streaming & Persistence Pattern
- **Decision:** `crmAgent.sendMessage` mutation validates workspace membership and thread ownership, saves the user prompt via the Agent component, updates `agentThreads.updatedAt` (and derives a concise title on the first turn), and schedules `internal.crmAgent.generateReply` via `ctx.scheduler.runAfter(0, ...)`. The scheduled action executes `agent.streamText(..., { saveStreamDeltas: true })` with `maxSteps: 8`. Clients subscribe via `useUIMessages` from `@convex-dev/agent/react` backed by `listUIMessages` + `syncStreams`.
- **Rationale:** Matches `@convex-dev/agent` best practices for resilient websocket streaming without custom SSE routes or action-timeout drops on the client.

### 3. Full CRM Toolset (`convex/crmAgentTools.ts`)
- **Decision:** Build bounded `internalQuery` / `internalMutation` helpers (`.withIndex(...)`, `.withSearchIndex(...)`, `.take(50)`) backing `createTool` definitions with `zod` input schemas:
  - **Analytics & Search:** `getDashboardSummary` (pipeline value, expected margin, overdue revenue, open tasks, entity counts), `searchCrm` (full-text search across brands, creators, campaigns).
  - **Read Tools:** `listBrands`, `listCreators`, `listCampaigns`, `getCampaignDetail` (server-computed budget/margin/shortlist rollups & deals), `listDeals` (workflow/invoice/shortlist filters, brand price, creator payout, agency margin, brand feedback), `listContracts`, `listTasks`, `listEmailTemplates`, `listEmailDrafts`.
  - **External Research Tools:** `researchWeb` (reuses `FirecrawlClient(components.firecrawl)` `search` + `scrape`).
  - **Treg Tools:** `lookupCreatorSocialProfile` (`treg.tiktok.user.profile`, `treg.instagram.user.profile`, `treg.youtube.channel.videos`), `findVerifiedBrandEmail` (`treg.people.email.find` + `treg.people.email.verify`), `lookupBrandMetaAds` (`treg.meta-ads.library.advertiser`).
  - **Memory Tools:** `searchWorkspaceMemory`, `saveWorkspaceMemory` (when `SUPERMEMORY_API_KEY` is configured).
  - **Safe Write Tools:** `saveEmailDraft` (persists to `aiDrafts` for review/copy/mailto/Composio sending — never auto-sends), `createTask` (creates campaign/deal-linked follow-up tasks).
- **Rationale:** Gives the agent comprehensive read visibility across every CRM table plus high-leverage external research and safe creation actions without risking destructive overwrites.

### 4. Workspace Memory via Supermemory (`@supermemory/tools`)
- **Decision:** Declare `SUPERMEMORY_API_KEY: v.optional(v.string())` in `convex/convex.config.ts`. Scope every read/write strictly with `namespace: workspaceId` (and thread `id: threadId` when using `withSupermemory(model, { namespace: workspaceId, id: threadId })`). Add explicit timeout/error catching so a Supermemory failure or missing key never blocks agent replies.
- **Rationale:** Structured Convex tables store live metrics and deals; Supermemory stores unstructured institutional knowledge (client preferences, brand voice, negotiation guardrails, rejected angles) across conversations.

### 5. Treg Structured Social, Lead & Ad Client (`convex/lib/treg.ts`)
- **Decision:** Declare `TREG_TOKEN: v.optional(v.string())` in `convex/convex.config.ts`. Build a focused HTTP helper calling `POST https://treg.to/call/<id>` with:
  - `X-Treg-Token: env.TREG_TOKEN`
  - `X-Treg-Route-Max-Cost: "0.05"` (configurable ceiling per call)
  - `AbortSignal.timeout(15_000)`
  - Strict verification rule: only treat an email returned by `treg.people.email.find` / `treg.people.email.verify` as verified when `_treg.verification.verdict === "valid"`; unverified/catch-all/risky addresses are never marked confirmed or silently saved.
  - Reuse these helpers in both `convex/crmAgentTools.ts` and `convex/aiAgent.ts` (`enrichBrand` and `enrichCreator`) so the existing review-and-apply enrichment sheet combines Firecrawl open-web data with real social profile stats, verified decision-maker emails, and live Meta Ad Library context.
- **Alternative considered:** Installing an external Treg SDK or CLI wrapper. Rejected because Convex actions run without shell access and Treg exposes a clean, documented JSON proxy over HTTP.

### 6. Right Slide-Over Copilot Drawer (`components/ai/copilot-drawer.tsx`)
- **Decision:** Install/adapt official shadcn AI Elements Radix patterns (`pnpm dlx shadcn@latest add message message-scroller bubble trace input-group` — adapting imports to this repo's Radix + Tailwind v4 setup). Mount a right-side `Sheet` triggered from `components/site-header.tsx` (compact Copilot button next to `ModeToggle` plus `⌘J` keyboard shortcut; keyboard listener only in `useEffect`). Include:
  - Thread selector dropdown, "New chat" button, and delete thread action.
  - Starter `Suggestion` prompt chips tailored to influencer revenue ops (e.g., overdue invoices, creator matching, campaign margin audit, brand research & draft).
  - Streamed `Message` + `Bubble` turns inside `MessageScroller` with auto-anchor while streaming.
  - Collapsible `Trace` rows displaying tool-call labels and summaries cleanly (no raw secrets or internal server text).
  - `InputGroup` multi-line prompt composer with Enter-to-send / Shift+Enter newline.
- **Rationale:** Keeps the agent accessible on top of any active CRM page (`/campaigns/[id]`, `/deals`, `/brands`, `/creators`) without navigating away from context.

## Risks / Trade-offs

- **[Risk] Cross-workspace data or memory leakage** → Enforce `requireWorkspaceMember` + `agentThreads` ownership checks before every query/action; inject `workspaceId` inside server closures; namespace all Supermemory calls by `workspaceId`.
- **[Risk] Treg per-call spend or repeated hits** → Always pass `X-Treg-Route-Max-Cost: "0.05"`, forbid bulk loops over CRM tables, and keep `TREG_TOKEN` optional so missing tokens degrade gracefully.
- **[Risk] Unverified or stale contact emails** → Require `_treg.verification.verdict === "valid"` before flagging an email as verified; enrichment always requires explicit user checkbox review before patching CRM records.
- **[Risk] Token / step inflation on broad CRM queries** → Cap tool query results (`.take(50)`), summarize rollups server-side, and limit agent runs to `maxSteps: 8`.
- **[Risk] Gemini or Supermemory transient latency/failures** → Catch optional Supermemory errors cleanly, surface concise user-friendly messages without exposing API keys, env vars, or backend stack traces.

## Migration Plan

All changes are additive: a new `agentThreads` table, `@convex-dev/agent` component tables, optional `SUPERMEMORY_API_KEY` and `TREG_TOKEN` env vars, and `GOOGLE_GENERATIVE_AI_API_KEY` set from the user's Gemini key. Existing CRM routes, data, and Firecrawl/Composio integrations remain backward-compatible.
