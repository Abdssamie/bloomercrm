## Context

Bloomshine Revenue Ops is a multi-tenant influencer marketing agency CRM running on Next.js 16 (App Router, Turbopack), React 19.2.4, Tailwind v4 (OKLCH theme), shadcn/ui, Convex (`^1.51.2`), and WorkOS AuthKit. `react-joyride@3.2.0` officially supports React 16.8 through 19.

First-time users and judges signing in currently see empty tables and charts with no interactive walkthrough.

## Goals / Non-Goals

**Goals:**
- Provide a one-click, isolated Demo Sandbox (`isDemo: true`) populated with realistic interconnected fictional agency data including an active Brand Shortlist Portal.
- Allow idempotent seeding of an empty workspace and safe reset strictly restricted to demo workspaces.
- Deliver a theme-native OKLCH `react-joyride` v3 product tour with zero hydration warnings, zero `setState`-in-`useEffect`, persisted completion state, and anytime replay from `SiteHeader`.

**Non-Goals:**
- Unauthenticated public dashboard access (WorkOS AuthKit continues to protect workspace routes; only `/portal/[slug]` remains unauthenticated).
- Seeding real personal names, email addresses, or secrets.
- Invoking paid external APIs (Firecrawl/Treg/AI) during fixture seeding.

## Decisions

### 1. Dedicated Demo Workspace + Empty-Workspace Seeder (`convex/demoSandbox.ts`)
- **Decision:** Add optional `isDemo: v.optional(v.boolean())` on `workspaces`. Implement three authorized mutations sharing a `seedWorkspaceFixtures(ctx, workspaceId, userId)` helper:
  - `createDemoWorkspace`: authenticated via `requireUser`; creates a fresh `"Bloomshine Demo Agency"` workspace with `isDemo: true`, adds the caller as `"owner"`, seeds fixtures, and returns `{ workspaceId, portalPath }`.
  - `seedCurrentWorkspace`: gated by `requireWorkspaceAdmin`; verifies bounded `.first()` checks across `brands`, `campaigns`, and `deals` are empty and throws `CONFLICT` if data exists.
  - `resetDemoWorkspace`: gated by `requireWorkspaceAdmin`; strictly verifies `workspace.isDemo === true`, deletes workspace-scoped records in bounded batches (cleaning up any attached `_storage` blobs), and re-runs `seedWorkspaceFixtures`.
- **Alternative considered:** Resetting any workspace the user asks to reset. Rejected to guarantee real agency data can never be wiped accidentally.

### 2. Fixture Realism & Portal Readiness
- **Decision:** Compute relative ISO dates from `Date.now()` inside the mutation (e.g., overdue invoice due 12 days ago, active campaign window spanning today, upcoming task due dates) so dashboard KPIs and overdue alerts remain meaningful regardless of demo date. Use strictly fictional `@example.com` emails, compute deal margins via `computeAgencyMargin`, and enable `portalEnabled: true`, `portalSlug`, and a generated high-entropy `portalToken` on the flagship seeded campaign so the public Brand Shortlist Portal works immediately.

### 3. React 19–Native Joyride (`react-joyride@^3.2.0`) & Custom OKLCH Tooltip
- **Decision:** Gate `<Joyride />` rendering behind a module-scoped `useSyncExternalStore` client-mount gate (`getServerSnapshot = () => false`), matching `components/reui/kanban.tsx`. Supply a custom `tooltipComponent` (`components/onboarding/tour-tooltip.tsx`) styled with Tailwind v4 OKLCH tokens (`bg-card`, `text-card-foreground`, `border-border`, `bg-primary`) displaying step counter (`Step X of Y`), title, concise description, Skip, Back, and Next/Finish buttons without emojis.

### 4. SSR-Safe Completion Storage & Event-Driven Control
- **Decision:** Store `bloomshine:product-tour-completed:v1` in `localStorage` via `useSyncExternalStore` (matching `components/workspace-context.tsx`). Never auto-call `setState` inside `useEffect`; start the tour strictly from user actions (Overview Quick Start CTA, post-launch of Demo Sandbox, or `SiteHeader` replay button) and process Joyride `callback` events inside an event handler.

### 5. Cross-Route Resilience & Landmarks
- **Decision:** Annotate stable UI landmarks with `data-tour` attributes (`workspace-switcher`, `sidebar-nav`, `command-search`, `overview-kpis`, `demo-banner`, `nav-campaigns`, `nav-deals`, `nav-templates`, `tour-replay`). When starting the tour from another route, navigate to `/` first or gracefully skip missing page-specific targets.

## Risks / Trade-offs

- **[Risk] Accidental wipe of a real workspace** → `resetDemoWorkspace` strictly enforces `workspace.isDemo === true` and `requireWorkspaceAdmin`; `seedCurrentWorkspace` rejects non-empty workspaces.
- **[Risk] React 19 hydration or portal mismatch with Joyride** → Pin `react-joyride@^3.2.0` and render client-only via `useSyncExternalStore`.
- **[Risk] Mobile offcanvas sidebar hiding nav targets** → Keep tour steps resilient when targets are hidden or collapsed on small viewports.
- **[Risk] Interrupting returning users** → Never force-open the tour automatically on every page load; offer a calm Quick Start card on empty Overview and an on-demand header button.

## Migration Plan

Single additive optional field `workspaces.isDemo` on `convex/schema.ts`. Zero backfill required; existing workspaces remain non-demo (`isDemo` undefined/false).
