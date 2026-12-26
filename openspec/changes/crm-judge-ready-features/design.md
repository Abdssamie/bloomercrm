## Context

Bloomshine Revenue Ops is built on Next.js 16 (App Router, Turbopack, `proxy.ts`), React 19, TypeScript (strict), Tailwind v4 (OKLCH theme), shadcn/ui, ReUI (`Kanban`, `Frame`), Convex (`^1.51.2`), WorkOS AuthKit, and Composio (`@composio/convex`).

The core CRUD schema and views already exist (`brands`, `creators`, `campaigns`, `deals`, `contracts`, `tasks`, `emailTemplates`, `pdfTemplates`). This design connects those entities into complete agency revenue-operations workflows and adds AI research/drafting with Firecrawl. Demo seed data is intentionally deferred to a follow-up change.

## Goals / Non-Goals

**Goals:**
- Deliver a public, real-time Brand Shortlist Portal (`/portal/[slug]?token=...`) that never exposes internal agency economics (`creatorPayout`, `agencyMargin`, internal notes).
- Deliver a connected Campaign Detail workspace (`/campaigns/[id]`) with server-computed budget and margin rollups and portal link management.
- Upgrade Email Templates into a split-pane studio with clickable merge-variable chips, unknown-placeholder warnings, and live preview using real or sample CRM context (reusing the safe UX pattern from `bloomshine-crm/apps/pdf-editor` without copying its Cloudflare/Gotenberg runtime).
- Add a Deal Pipeline Kanban view (reusing `components/reui/kanban.tsx` and `components/reui/frame.tsx`) and live Convex full-text search inside `⌘K`.
- Add a Firecrawl-backed AI Agent for review-and-apply Brand/Creator enrichment and persisted email drafts (`aiDrafts`) that can be copied, opened with `mailto:`, or sent later via Composio.

**Non-Goals:**
- Demo dashboard / one-click sample workspace seeding (deferred until after these features ship).
- Silent AI overwrites of Brand/Creator records or autonomous email sending without explicit human confirmation.
- Copying `~/Projects/bloomshine-crm/apps/pdf-editor` (Cloudflare Worker + Vite + TanStack Router + Gotenberg).
- Full inbox thread sync or multi-turn autonomous chat agents.

## Decisions

### 1. Public Brand Shortlist Portal Security (`campaigns.portalEnabled` + `portalToken`)
- **Decision:** Add optional `portalEnabled: v.optional(v.boolean())` and `portalToken: v.optional(v.string())` on `campaigns`, indexed by `by_portal_slug` (`["portalSlug"]`). The public route `/portal/[slug]?token=...` calls `portal.getBySlug` and `portal.submitDecision` (no auth required), both verifying `campaign.portalEnabled === true`, non-empty `portalToken`, and matching `args.token`. Add `/portal(.*)` to `unauthenticatedPaths` in `proxy.ts`.
- **Projection rule:** `portal.getBySlug` explicitly constructs a safe DTO containing campaign title/objective/currency/dates, brand name/website, and for each deal: `dealId`, `name`, `workflowStatus`, `shortlistStatus`, `brandPrice`, `deliverablesSummary`, `timelines`, `usageRights`, `brandFeedback`, and creator public metrics (`displayName`, `platform`, `profileUrl`, `categories`, `country`, `followers`, `averageViews`, `engagementRate`, `cpm`, `mediaKitUrl`). It **never** returns `creatorPayout`, `agencyMargin`, `contactEmail`, `shippingAddress`, `invoiceStorageId`, or `notes`.
- **Alternative considered:** Auth-gated brand accounts via WorkOS. Rejected for MVP because brands resist creating logins just to approve a creator shortlist, and a revocable token link gives agencies instant frictionless sharing with rotation.
- **Alternative considered:** Slug-only access without a token. Rejected because predictable slugs like `summer-launch` expose client deal pricing.

### 2. Server-Computed Campaign Rollups (`campaigns.getDetail`)
- **Decision:** Add `campaigns.getDetail` (gated by `requireWorkspaceMember`) returning the campaign, brand, bounded deals (with creator display data), bounded tasks, and server-computed rollup totals:
  - `totalBudget`, `committedBrandPrice` (sum of `brandPrice`), `remainingBudget` (`totalBudget - committedBrandPrice`), `budgetUtilizationPct`
  - `projectedAgencyMargin` (sum of `agencyMargin` across non-rejected deals), `paidAgencyMargin` (sum of `agencyMargin` where `invoiceStatus === "paid"`), `overdueInvoiceTotal`
  - `shortlistCounts` (`proposed`, `brand_approved`, `rejected`)
- **Rationale:** Computing rollups server-side keeps budget and margin numbers consistent with `computeAgencyMargin` and avoids duplicating math across views.

### 3. Email Template Studio (`convex/lib/emailTemplates.ts`)
- **Decision:** Mirror the pure-TS architecture of `convex/lib/documentTemplates.ts` (zero Convex/Node imports) with:
  - Allowlisted merge variables: `today`, `brand.name`, `brand.contactName`, `brand.industry`, `brand.website`, `creator.displayName`, `creator.platform`, `creator.followers`, `creator.engagementRate`, `campaign.title`, `campaign.objective`, `deal.name`, `deal.deliverablesSummary`, `totals.brandPrice`.
  - `Object.hasOwn` lookup traversal (no prototype chain access).
  - `extractTemplatePlaceholders`, `findUnknownEmailPlaceholders`, and `renderEmailTemplate` (returns plain text `subject` and `body` for email/mailto/drafts without executing HTML).
  - In `components/templates/email-templates-tab.tsx`, provide a responsive split-pane editor (form + clickable placeholder chips + live preview pane that can toggle between sample data and an actual Brand/Creator/Campaign from `workspaceData.getOptions`).
- **Rationale:** `bloomshine-crm/apps/pdf-editor` was inspected and confirmed to be a standalone Cloudflare Worker + Gotenberg PDF editor, not an email editor. Reusing its split-pane UX pattern directly inside Next.js keeps the repo modular and dependency-free.

### 4. Deal Pipeline Kanban & Live `⌘K` Search
- **Decision:**
  - Add a **Kanban / List** view toggle to `components/deals/deals-view.tsx`, reusing `components/reui/kanban.tsx` and `components/reui/frame.tsx` (`FramePanel` compact cards). Columns map to `DEAL_WORKFLOW_STATUSES`. Dropping a card calls `deals.updateWorkflowStatus` with optimistic local reordering and error rollback via toast.
  - Add `convex/search.ts` (`globalSearch`, gated by `requireWorkspaceMember`) that runs bounded `.withSearchIndex(...).take(5)` queries in parallel against `brands.search_name`, `creators.search_display_name`, and `campaigns.search_title` when query length ≥ 2. Wire into `components/command-search.tsx` with debounced query input and direct navigation (`/brands`, `/creators`, `/campaigns/[id]`).
- **Rationale:** Reuses existing ReUI primitives and already-defined Convex search indexes with zero new dependencies.

### 5. UI Component Reuse (ReUI First)
- **Decision:** Before hand-rolling any new UI primitive during implementation, search [https://reui.io/components](https://reui.io/components) (installing via `https://reui.io/r/styles/radix-nova/<name>.json` and adapting `radix-ui` → `@radix-ui/react-slot` and `cn` → `@/lib/utils`) and reuse existing `components/reui/*` (`kanban.tsx`, `frame.tsx`) and `components/ui/*` primitives.
- **Rationale:** Matches repo guidelines in `AGENTS.md` and keeps visual language consistent across the portal, campaign detail rollups, email studio, drafts, and Kanban pipeline.

### 6. AI Enrichment & Email Drafting Agent (`convex/aiAgent.ts` + `aiDrafts`)
- **Decision:**
  - Declare optional env vars in `convex/convex.config.ts`:
    - `FIRECRAWL_API_KEY: v.optional(v.string())`
    - `AI_API_KEY: v.optional(v.string())`
    - `AI_BASE_URL: v.optional(v.string())` (defaults to `https://api.openai.com/v1`)
    - `AI_MODEL: v.optional(v.string())` (defaults to `gpt-4o-mini`)
  - Use standard `fetch` inside Convex `"use node"` or standard `action` functions against the Firecrawl REST API (`/v1/search` and `/v1/scrape`) and an OpenAI-compatible `/chat/completions` endpoint.
  - **Enrichment flow (`enrichBrand` / `enrichCreator`):** Action searches/scrapes public web info via Firecrawl, extracts structured suggestions via the LLM (with a deterministic heuristic fallback from Firecrawl metadata when `AI_API_KEY` is absent), and returns a **preview diff** (`{ field, currentValue, suggestedValue, sourceUrl }[]`). The UI shows checkboxes so the user explicitly applies chosen fields via the normal `brands.update` / `creators.update` mutations.
  - **Drafting flow (`generateEmailDraft`):** Action gathers Brand/Creator/Campaign context, optional active `emailTemplate`, and optional Firecrawl research snippet, generates `{ subject, body }`, and persists it to the new `aiDrafts` table (`status: "draft" | "sent" | "archived"`, `recipientEmail`, `subject`, `body`, `sources[]`, linked IDs). If `AI_API_KEY` is missing, it falls back to rendering the selected/default email template cleanly so the flow still works locally.
  - **Send-later workflow:** On the Drafts tab (`/templates?tab=drafts` or `/drafts`), users can edit, copy, open `mailto:`, archive, or trigger `sendDraftViaComposio` (when a Gmail/Outlook account is connected via Composio; marks status `"sent"`).
- **Alternative considered:** Installing `@mendable/firecrawl-js` and Vercel AI SDK. Direct `fetch` keeps the Convex bundle lean, avoids version churn, and lets any OpenAI-compatible provider (OpenAI, OpenRouter, Gemini compat, Groq) work via env vars.
- **Alternative considered:** Storing AI drafts in `emailTemplates`. Rejected because templates are reusable boilerplate, whereas drafts are per-recipient instances with research sources and lifecycle status.

## Risks / Trade-offs

- **[Risk] Missing Firecrawl / AI keys in local dev or fresh deploy** → Both env vars are `v.optional(v.string())`. Actions return clear, calm configuration errors or deterministic fallbacks (template rendering for drafts; clear setup notice for Firecrawl search) without crashing the app.
- **[Risk] Public portal token leakage or brute force** → Require a high-entropy random token (`crypto.randomUUID()` / base64url) stored on the campaign, support one-click **Rotate Link** and **Disable Portal** in Campaign Detail, and validate token on both query and mutation.
- **[Risk] Hallucinated or stale AI enrichment overwriting real CRM data** → Enrichment **never** mutates records automatically. Users review side-by-side suggested values with Firecrawl source URLs and selectively apply them.
- **[Risk] Firecrawl latency / external failures** → Enforce per-request timeouts (`AbortSignal.timeout(15_000)`), cap search results to 5 pages, and truncate scraped markdown before passing to the LLM to control latency and token usage.
- **[Risk] Unbounded queries on campaign rollups or portal** → Bound reads (`.order("desc").take(200)`) and expose a `truncated` boolean on `campaigns.getDetail` if caps are hit.

## Migration Plan

All schema additions (`campaigns.portalEnabled`, `campaigns.portalToken`, `deals.brandFeedback`, and the new `aiDrafts` table + indexes) are additive and backward-compatible. No data backfill is required. Existing campaigns default to `portalEnabled: false` until enabled from Campaign Detail.
