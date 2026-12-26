## Why

Bloomshine Revenue Ops currently has a complete multi-tenant Convex data model and CRUD views, but entities remain disconnected and key revenue-operations workflows needed for a compelling Build Break demo are missing: clients cannot review and approve creator shortlists in real time, campaigns lack budget/margin rollups, email templates lack a merge-variable editor and preview, deals lack a pipeline Kanban view, `⌘K` only searches page titles, and there is no AI research/drafting agent powered by Firecrawl. Adding these workflows turns the app from a clean CRUD port into a cohesive, judge-ready influencer agency operations platform.

## What Changes

- **Live Brand Shortlist Portal (`/portal/[slug]`):** Add a public, unauthenticated shareable route keyed by campaign `portalSlug` (plus an optional revocable portal token / enabled toggle) where brands review shortlisted creators with metrics and brand-facing pricing, and approve or reject candidates with optional feedback notes. Server-side projection strictly omits internal fields (`creatorPayout`, `agencyMargin`, internal notes). Decisions sync to the agency's Convex views in real time.
- **Connected Campaign Detail View + Budget/Margin Rollups (`/campaigns/[id]`):** Add a dedicated campaign detail page showing `totalBudget` vs. committed `brandPrice`, remaining budget, projected vs. paid `agencyMargin`, linked deals with inline workflow/shortlist controls, linked tasks, and a shareable Brand Shortlist Portal control (copy link, enable/rotate portal slug).
- **Email Template Studio (merge variables + live preview):** Upgrade the existing email template editor in `/templates` from a plain textarea into a split-pane studio modeled on the *UX pattern* of `~/Projects/bloomshine-crm/apps/pdf-editor` (clickable merge-variable chips + live rendered preview against sample or real Brand/Creator/Campaign records). Note: `bloomshine-crm/apps/pdf-editor` itself is a standalone Cloudflare Worker + Vite + Gotenberg PDF editor, not an email editor, so its source is not copied directly. Safe `Object.hasOwn` variable rendering and plain-text/HTML escaping are reused from `convex/lib/documentTemplates.ts` patterns.
- **Deal Pipeline Kanban + Live `⌘K` Cross-Entity Search:**
  - Add a Kanban/List view toggle to `/deals` reusing `components/reui/kanban.tsx` and `components/reui/frame.tsx` across `dealWorkflowStatus` columns, displaying brand price, server-computed margin, shortlist/invoice status, and drag-to-advance transitions.
  - Wire existing Convex full-text search indexes (`brands.search_name`, `creators.search_display_name`, `campaigns.search_title`) into `components/command-search.tsx` so `⌘K` navigates directly to matching records alongside pages.
- **AI Research & Email Drafting Agent (with Firecrawl):** Add an AI agent panel/workflow backed by Convex actions and persisted `aiDrafts` / enrichment suggestions:
  - **Firecrawl Search & Scrape** (`FIRECRAWL_API_KEY`, optional in env config so the app continues to work before keys are set) enriches Brand and Creator records with structured web findings (industry, description, region, social links, estimated niche/bio). Users explicitly review and apply suggested fields — the agent never silently overwrites CRM records.
  - **Draft Emails** saves generated outreach/follow-up drafts (using CRM context, optional Firecrawl research notes, and active `emailTemplates`) in Convex so the team can edit, copy, open via `mailto:`, or send later via the existing Composio Gmail/Outlook integration.
- **Deferred (explicitly out of scope for this change):** Demo dashboard / one-click sample seed data will be proposed and built after these features are complete.

## Capabilities

### New Capabilities
- `brand-shortlist-portal`: Public real-time brand portal (`/portal/[slug]`) with safe server-side projections (no payout/margin leakage) and live shortlist approve/reject decisions with feedback.
- `campaign-detail`: Connected campaign detail workspace (`/campaigns/[id]`) with budget/margin rollups, linked deals and tasks, and portal link management.
- `email-template-studio`: Split-pane email template editor with clickable merge-variable chips, validation for unknown placeholders, and live preview using sample or workspace records.
- `deal-pipeline-and-search`: ReUI Kanban pipeline view on `/deals` and live Convex full-text cross-entity search inside `⌘K`.
- `ai-enrichment-and-drafting`: Firecrawl-backed Brand/Creator enrichment suggestions (review-and-apply) and persisted email drafts ready to send later via copy, `mailto:`, or Composio.

### Modified Capabilities
<!-- No existing openspec/specs/ entries exist yet. -->

## Impact

- **Convex backend:**
  - `convex/convex.config.ts`: Add optional `FIRECRAWL_API_KEY` and LLM provider env vars (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY` / AI Gateway — decided in `design.md`).
  - `convex/schema.ts`: Add `aiDrafts` table (persisted email drafts linked to brand/creator/campaign/template), optional portal fields on `campaigns` (`portalEnabled`, `portalToken`), and optional `brandFeedback` on `deals`.
  - New modules: `convex/portal.ts`, `convex/search.ts`, `convex/aiAgent.ts`, `convex/lib/emailTemplates.ts`.
  - Updates: `convex/campaigns.ts` (`getDetail` with rollups), `convex/deals.ts` (bounded pipeline query support), `convex/emailTemplates.ts` (unchanged schema + preview helper integration).
- **Next.js App Router & UI:**
  - New routes: `app/portal/[slug]/page.tsx`, `app/campaigns/[id]/page.tsx`, `app/drafts/page.tsx` (or Drafts tab under `/templates`).
  - Updated components: `components/templates/email-templates-tab.tsx`, `components/deals/deals-view.tsx`, `components/campaigns/campaigns-view.tsx`, `components/command-search.tsx`, `components/brands/brands-view.tsx`, `components/creators/creators-view.tsx`.
  - `proxy.ts`: Add `/portal(.*)` to `unauthenticatedPaths` so brand clients can access shared shortlist portals without signing in.
- **Dependencies:** `@mendable/firecrawl-js` (or direct Firecrawl REST `fetch` inside Convex Node action — evaluated in `design.md`) and AI SDK / structured JSON generation (evaluated in `design.md`).
