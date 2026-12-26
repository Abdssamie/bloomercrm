## 1. Schema, Config & Shared Helpers

> **UI component rule:** Whenever a task needs a new UI component beyond existing `components/ui/*` and `components/reui/*` (`kanban.tsx`, `frame.tsx`), search https://reui.io/components first and install from `https://reui.io/r/styles/radix-nova/<name>.json` (adapting `radix-ui` → `@radix-ui/react-slot` and `cn` → `@/lib/utils`) rather than hand-rolling custom primitives.

- [x] 1.1 Update `convex/convex.config.ts` to declare optional `FIRECRAWL_API_KEY`, `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` environment variables (and add names-only entries to `.env.example`).
- [x] 1.2 Update `convex/lib/validators.ts` to add `aiDraftStatusValidator` (`"draft" | "sent" | "archived"`) and `aiDraftAudienceValidator` / types as needed.
- [x] 1.3 Update `convex/schema.ts` to add `portalEnabled` (`v.optional(v.boolean())`) and `portalToken` (`v.optional(v.string())`) + `by_portal_slug` index on `campaigns`, `brandFeedback` (`v.optional(v.string())`) on `deals`, and the `aiDrafts` table with workspace/status/brand/creator indexes.
- [x] 1.4 Update `proxy.ts` to add `/portal` / `/portal/(.*)` to `unauthenticatedPaths` so public shortlist portals load without auth.
- [x] 1.5 Create pure-TS `convex/lib/emailTemplates.ts` with allowlisted merge variables, `Object.hasOwn` lookup, `extractTemplatePlaceholders`, `findUnknownEmailPlaceholders`, `SAMPLE_EMAIL_CONTEXT`, and `renderEmailTemplate`.

## 2. Backend Modules (Portal, Campaign Detail, Search, AI Drafts)

- [x] 2.1 Create `convex/portal.ts` with public token-checked `getBySlug` (strictly omitting `creatorPayout`, `agencyMargin`, internal notes, emails, shipping addresses, invoice storage IDs) and `submitDecision` (`brand_approved` / `rejected` + optional `brandFeedback`).
- [x] 2.2 Update `convex/campaigns.ts` to add `getDetail` (server-computed budget/margin/overdue/shortlist rollups, bounded deals and tasks, `truncated` flag), `enablePortal` (auto-generates `portalSlug` + high-entropy `portalToken`), `disablePortal`, and `rotatePortalToken`.
- [x] 2.3 Create `convex/search.ts` with workspace-scoped `globalSearch` querying `brands.search_name`, `creators.search_display_name`, and `campaigns.search_title` with bounded `.take(5)` per entity.
- [x] 2.4 Create `convex/aiDrafts.ts` with workspace-scoped CRUD (`list`, `get`, `create`, `update`, `markSent`, `archive`, `remove`) supporting `clearFields` on update.
- [x] 2.5 Create `convex/aiAgent.ts` with:
  - `enrichBrand` / `enrichCreator` actions calling Firecrawl REST `/v1/search` and `/v1/scrape` (15s timeout, bounded content) + optional OpenAI-compatible structured JSON extraction (heuristic fallback if `AI_API_KEY` absent, calm setup error if `FIRECRAWL_API_KEY` absent) returning reviewable field suggestions with source URLs.
  - `generateEmailDraft` action combining CRM context, optional `emailTemplate`, and optional Firecrawl snippet (falling back to deterministic template rendering if `AI_API_KEY` absent) and persisting to `aiDrafts`.
  - `sendDraftViaComposio` action reusing connected Gmail/Outlook accounts in `convex/composio.ts` when available and marking the draft `sent`.

## 3. Campaign Detail & Live Brand Shortlist Portal UI

- [x] 3.1 Build `app/portal/[slug]/page.tsx` and `components/portal/brand-portal-view.tsx` (wrapped in `<Suspense>` for `useSearchParams()` reading `?token=`) showing campaign brief, creator shortlist cards (stats, CPM, deliverables, brand price), Approve/Reject actions with feedback dialog, and clean error state for disabled/invalid links.
- [x] 3.2 Build `app/campaigns/[id]/page.tsx` and `components/campaigns/campaign-detail-view.tsx` with budget/margin rollup KPIs, utilization bar, linked deals (inline shortlist/workflow actions), linked tasks, and Brand Shortlist Portal controls (enable, copy URL, rotate token, disable).
- [x] 3.3 Update `components/campaigns/campaigns-view.tsx` so campaign titles link to `/campaigns/[id]` and show a quick portal status indicator when enabled.

## 4. Email Template Studio & AI Drafts UI

- [x] 4.1 Upgrade `components/templates/email-templates-tab.tsx` into a split-pane studio with clickable merge-variable chips (inserting into focused subject/body), unknown-placeholder warning banner, and live preview pane toggling between sample data and real Brand/Creator/Campaign records.
- [x] 4.2 Build `components/templates/ai-drafts-tab.tsx` and add a `Drafts` tab to `components/templates/templates-view.tsx` (`?tab=drafts`) with edit, copy, `mailto:` handoff, send via Composio (when connected), mark sent, archive, and delete flows, plus sidebar/command-search links.
- [x] 4.3 Build reusable `components/crm/ai-enrich-sheet.tsx` (review-and-apply diff checkboxes with Firecrawl source URLs + calm setup notice when unconfigured) and `components/crm/draft-email-dialog.tsx` (generate & save to `aiDrafts`), and wire both into `components/brands/brands-view.tsx` and `components/creators/creators-view.tsx`.

## 5. Deal Pipeline Kanban & Live `⌘K` Search

- [x] 5.1 Add a Kanban / List view toggle to `components/deals/deals-view.tsx` reusing `components/reui/kanban.tsx` and `components/reui/frame.tsx` grouped by `dealWorkflowStatus` with compact cards showing deal name, creator/campaign context, `brandPrice`, `agencyMargin`, shortlist status, invoice status, and drag-to-advance persistence with rollback on error.
- [x] 5.2 Update `components/command-search.tsx` to run debounced `api.search.globalSearch` queries when input length ≥ 2 and render grouped Brands, Creators, and Campaigns results alongside static page navigation (including Document Templates, Connected Inboxes, and Email Drafts).

## 6. Verification & Documentation

- [x] 6.1 Run `pnpm typecheck && pnpm lint && npx next build` and confirm zero errors or warnings.
- [x] 6.2 Smoke-check affected routes (`/campaigns`, `/campaigns/[id]`, `/portal/[slug]`, `/deals`, `/templates?tab=email`, `/templates?tab=drafts`, `⌘K`, `/brands`, `/creators`) against the dev server, including invalid/disabled portal token handling and missing Firecrawl/AI key fallbacks.
- [x] 6.3 Update `hackathon.md` from checked-in evidence (adding `firecrawl` to partner stack once implemented and wired) and note optional env vars cleanly without secrets or personal emails.
