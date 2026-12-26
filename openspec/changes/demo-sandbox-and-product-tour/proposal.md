## Why

First-time users and Build Break judges signing into Bloomshine Revenue Ops currently land on an empty workspace with zero deals, charts, shortlist portals, or templates, and have no guided walkthrough showing how the revenue-operations workflows connect. Adding a one-click Demo Sandbox (with realistic interconnected agency data and an active Brand Shortlist Portal) paired with an interactive `react-joyride` product tour lets anyone experience the full platform in under 30 seconds.

## What Changes

- **One-Click Demo Sandbox (`convex/demoSandbox.ts`):**
  - Add optional `isDemo: v.optional(v.boolean())` on `workspaces` in `convex/schema.ts`.
  - Add workspace-authorized Convex mutations:
    - `createDemoWorkspace`: creates a dedicated `"Bloomshine Demo Agency"` workspace (`isDemo: true`), seeds realistic interconnected agency records, and returns the new `workspaceId` (plus the pre-enabled flagship campaign's live `/portal/<slug>?token=<token>` path).
    - `seedCurrentWorkspace`: idempotently seeds an empty active workspace (requiring `requireWorkspaceAdmin`, refusing if records already exist to avoid duplication).
    - `resetDemoWorkspace`: clears and re-seeds records only when `workspace.isDemo === true` and caller is admin/owner (also cleaning up any attached storage blobs).
  - Seeded dataset uses strictly fictional `@example.com` data (zero real personal emails or secrets): 4 brands, 6 creators across Instagram/TikTok/YouTube, 3 campaigns (including 1 active campaign with Brand Shortlist Portal enabled + high-entropy token), 7 deals spanning all 7 Kanban workflow stages with mixed shortlist statuses (`brand_approved` + feedback, `proposed`, `rejected`) and invoice statuses (`paid`, `sent`, `overdue`, `generated`), 3 contracts, 5 tasks, 3 merge-variable email templates, and 2 AI email drafts.
- **Interactive React Joyride Onboarding Guide & Product Tour (`react-joyride@^3.2.0`):**
  - Install `react-joyride` (`^3.2.0`, officially supporting React 19) via `pnpm`.
  - Build a custom OKLCH-themed Joyride tooltip (`components/onboarding/tour-tooltip.tsx`) matching shadcn/ui light and dark modes (no jarring default inline styles, no emojis).
  - Build a client-only, SSR-safe `ProductTourProvider` (`components/onboarding/product-tour.tsx`) mounted in `BaseLayout`, tracking completion state in `localStorage` via `useSyncExternalStore` (never calling `setState` inside `useEffect`).
  - Annotate key dashboard landmarks with stable `data-tour="..."` attributes (Workspace Switcher, Sidebar Navigation, `⌘K` Command Search, Overview KPIs & Charts, Campaigns/Portal, Deals Kanban, Templates/Drafts, and Tour Replay trigger in `SiteHeader`).
  - Provide a "Quick Start" banner on an empty Overview (`/`) offering **Load demo data**, **Launch demo sandbox**, and **Start product tour**, plus a persistent header replay button and Settings demo reset control.

## Capabilities

### New Capabilities
- `demo-sandbox`: One-click creation, idempotent empty-workspace seeding, and safe reset of a dedicated demo agency workspace populated with realistic fictional brands, creators, campaigns (including a live Brand Shortlist Portal), deals, contracts, tasks, email templates, and drafts.
- `product-tour-onboarding`: Interactive `react-joyride` v3 onboarding guide with custom OKLCH shadcn tooltip, `useSyncExternalStore`-persisted completion state, empty-state launch CTA, and anytime replay from `SiteHeader`.

### Modified Capabilities
<!-- No existing openspec/specs/ entries exist yet. -->

## Impact

- **Dependency (`pnpm`):** `react-joyride@^3.2.0` (peerDeps `react: 16.8 - 19`).
- **Convex backend:** `convex/schema.ts` (optional `isDemo` on `workspaces`), new `convex/demoSandbox.ts`.
- **Next.js UI:** new `components/onboarding/product-tour.tsx`, `components/onboarding/tour-tooltip.tsx`, `components/onboarding/tour-steps.ts`; updates to `components/layouts/base-layout.tsx`, `components/site-header.tsx`, `components/app-sidebar.tsx`, `components/dashboard/overview-view.tsx`, `components/settings/settings-view.tsx`, `components/workspace-switcher.tsx`.
- **Docs:** Update `hackathon.md` once implemented.
