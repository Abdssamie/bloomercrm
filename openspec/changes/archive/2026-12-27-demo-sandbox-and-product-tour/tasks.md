## 1. Dependencies & Schema

- [x] 1.1 Install `react-joyride` (`^3.2.0`) via `pnpm`.
- [x] 1.2 Update `convex/schema.ts` to add optional `isDemo: v.optional(v.boolean())` on `workspaces`.

## 2. Demo Sandbox Backend (`convex/demoSandbox.ts`)

- [x] 2.1 Implement fictional fixture seeder (`seedWorkspaceFixtures`) creating 4 brands, 6 creators across Instagram/TikTok/YouTube, 3 campaigns (1 flagship campaign with `portalEnabled: true`, unique `portalSlug`, and high-entropy `portalToken`), 7 deals spanning all 7 Kanban workflow stages with mixed shortlist and invoice statuses (using `computeAgencyMargin` and relative ISO dates), 3 contracts, 5 tasks, 3 merge-variable email templates, and 2 AI drafts using strictly `@example.com` fictional data.
- [x] 2.2 Implement workspace-authorized mutations: `createDemoWorkspace`, `seedCurrentWorkspace` (requiring `requireWorkspaceAdmin` and refusing non-empty workspaces with `CONFLICT`), and `resetDemoWorkspace` (strictly requiring `workspace.isDemo === true` and `requireWorkspaceAdmin`, cleaning up attached `_storage` blobs before re-seeding).

## 3. Demo Sandbox UI Controls

- [x] 3.1 Add a clean Quick Start panel on an empty Overview (`/`) in `components/dashboard/overview-view.tsx` offering **Load sample data**, **Launch demo sandbox**, and **Start product tour**, and show a subtle `Demo` badge in `components/workspace-switcher.tsx` when `workspace.isDemo` is `true`.
- [x] 3.2 Add **Launch demo sandbox** and **Reset demo data** (visible only when `activeWorkspace.isDemo` is `true`) controls in `components/settings/settings-view.tsx`.

## 4. React Joyride Product Tour UI

- [x] 4.1 Create `components/onboarding/tour-steps.ts` defining concise, emoji-free workflow steps targeting stable `data-tour` attributes.
- [x] 4.2 Create custom OKLCH shadcn tooltip in `components/onboarding/tour-tooltip.tsx` supporting light and dark modes, step counter, Skip, Back, and Next/Finish actions.
- [x] 4.3 Create `components/onboarding/product-tour.tsx` (`ProductTourProvider` + `useProductTour` hook) using `useSyncExternalStore` for SSR-safe mount gating and `localStorage` completion tracking (zero `setState` in `useEffect`), and mount it in `components/layouts/base-layout.tsx`.
- [x] 4.4 Add `data-tour` attributes across `components/workspace-switcher.tsx`, `components/app-sidebar.tsx`, `components/site-header.tsx`, and `components/dashboard/overview-view.tsx`, plus a **Product tour** replay button in `components/site-header.tsx`.

## 5. Verification & Build Break Log

- [x] 5.1 Run `npx convex codegen && pnpm typecheck && pnpm lint && npx next build` and confirm zero errors or warnings.
- [x] 5.2 Smoke-check Demo Sandbox creation, empty-workspace seeding, non-empty seed refusal, non-demo reset refusal, live seeded Brand Shortlist Portal access, and React Joyride tour rendering in light and dark modes without hydration errors.
- [x] 5.3 Update `hackathon.md` from checked-in evidence (keeping zero personal emails/secrets and passing the redaction scan).
