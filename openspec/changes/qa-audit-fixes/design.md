## Context

The Playwright QA audit (`qa-bugs-and-quirks.md`) verified every authenticated route, modal, editor, public portal, AI Copilot, light/dark modes, and mobile (`390×844`). Core Convex workflows, auth gating (fixed previously in `proxy.ts` + `base-layout.tsx`), and commercial copy hygiene all passed. The remaining findings are targeted UI/UX, accessibility, rendering, profile-sync, and consistency defects grouped cleanly across four capabilities.

## Goals / Non-Goals

**Goals:**
- Resolve every High, Medium, Low, and Info item logged in `qa-bugs-and-quirks.md` (excluding the dev-only Next.js DevTools `N` badge).
- Reuse existing standard libraries (`react-markdown` + `remark-gfm`) and existing Radix/shadcn/ReUI primitives (`DropdownMenu`, `Select`, `Dialog`).
- Preserve strict TypeScript (`no any`), multi-tenant auth boundaries, commercial copy rules, and zero `setState`-in-`useEffect` patterns.

**Non-Goals:**
- Re-architecting Convex tables, adding schema migrations, or modifying OpenSpec-unrelated agent tool logic.
- Suppressing the Next.js DevTools floating `N` badge (dev-only tooling).
- Redesigning the visual theme or changing color tokens in `app/globals.css`.

## Decisions

### 1. Markdown rendering in Copilot via `react-markdown` + `remark-gfm`
- **Decision:** Install `react-markdown` and `remark-gfm` and create a small `components/ai/copilot-markdown.tsx` wrapper styled with Tailwind OKLCH tokens.
- **Why:** Avoids hand-rolling a fragile Markdown parser/sanitizer, handles headings, nested lists, GFM tables, inline/fenced code, and safe links out of the box (no `dangerouslySetInnerHTML`, automatic XSS protection).
- **Alternatives considered:** Custom regex parser (rejected — brittle and unsafe); `@tailwindcss/typography` prose plugin (unnecessary extra plugin when explicit component overrides match our compact drawer scale cleanly).

### 2. Fixing `Deals` Kanban dimmed opacity at the `KanbanColumn` primitive
- **Decision:** Inspect `components/reui/kanban.tsx` line 769 (`disabled && "opacity-50"`) and decouple locked column reordering from visual dimming by allowing `<KanbanColumn>` to lock sorting without forcing `opacity-50` across the entire column and its cards (e.g., an optional `allowColumnDrag` / `lockPosition` prop or removing `opacity-50` when `KanbanColumn` is merely non-sortable while keeping pointer drag enabled for `KanbanItem` children).
- **Why:** `deals-view.tsx` passes `disabled` solely to prevent users from dragging workflow stage columns out of order; items inside are still active and draggable. Dimming the whole column broke contrast in both light and dark modes.

### 3. Consolidating table row actions with `DropdownMenu`
- **Decision:** Standardize `/brands`, `/deals` (List view), and `/contracts` around a sleek `Actions` cell pattern: keep at most 1–2 primary inline controls (`Edit` on Brands/Deals; `Preview` + primary next workflow button on Contracts) and place secondary/destructive actions inside a `DropdownMenu` triggered by `MoreHorizontal` with clear `aria-label`.
- **Why:** Directly eliminates horizontal clipping at `1440×900` on Brands and Deals and eliminates 3-row wrapping (~110px rows) on Contracts while matching the already-clean `Tasks` Kanban menu pattern.

### 4. Signer-aware default contract template without breaking custom templates
- **Decision:** In `convex/lib/documentTemplates.ts`, keep `DEFAULT_CONTRACT_TEMPLATE` exported for compatibility/seeding, add `DEFAULT_CREATOR_CONTRACT_TEMPLATE` (shows `{{totals.creatorPayout}}` only) and `DEFAULT_BRAND_CONTRACT_TEMPLATE` (shows `{{totals.brandPrice}}` only), and pick the appropriate default when rendering contracts with no custom template assigned based on `contract.signerType`.
- **Why:** Prevents accidental agency margin disclosure when previewing or printing a default contract, while keeping both variables available when an admin deliberately builds a custom internal template.

### 5. `syncCurrentUser` profile resolution with safe server boundaries
- **Decision:** In `convex/workspaces.ts` `syncCurrentUser`, resolve display metadata in priority order: (1) existing `authKit.getAuthUser(ctx)` record (authoritative WorkOS directory data), (2) non-empty JWT `identity` fields, (3) optional sanitized display-metadata args (`email`, `name`, `avatarUrl`) supplied by `WorkspaceProvider` from `useAuth().user`, (4) existing stored non-empty DB fields, (5) `"Team Member"` only as final fallback. Strictly ignore any client-supplied identity/role/userId — document lookup and authorization remain strictly bound to `requireIdentity(ctx).subject`. In `components/nav-user.tsx`, use truthy fallback (`||`) instead of nullish coalescing (`??`) so stored `""` never masks `user.email`.
- **Why:** Root-causes both the blank `Members` Email cell and missing `NavUser` email subtitle without breaking deployments where WorkOS JWT templates omit profile claims.

### 6. `DocumentPreviewDialog` focus & `Escape` handling
- **Decision:** Add `tabIndex={-1}` and `onOpenAutoFocus={(event) => { event.preventDefault(); printButtonRef.current?.focus(); }}` on `DialogContent` in `components/crm/document-preview-dialog.tsx`. Update `DialogFooter` to `flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between` with `shrink-0` on the button group.
- **Why:** Prevents Radix Dialog from pushing focus into the cross-origin/sandboxed `<iframe>` where keydown `Escape` events are isolated from the parent document.

### 7. Shared `CurrencySelect` helper & dynamic currency labels
- **Decision:** Add `components/crm/currency-select.tsx` wrapping the existing shadcn `Select` with common ISO 4217 agency currencies (`EUR`, `USD`, `GBP`, `CAD`, `AUD`, `CHF`, `SEK`, `NOK`, `DKK`, `JPY`), preserving any existing custom currency code on the record if already stored. Pass `activeWorkspace?.currencyCode ?? "EUR"` to `Creators` and `Deals` form labels.
- **Why:** Eliminates invalid free-text currency typos and hardcoded `(EUR)` labels across multi-currency workspaces with minimal code.

### 8. Favicon via Next.js App Router file convention
- **Decision:** Add `app/icon.svg` with a clean Bloomshine monogram **and** check whether direct `/favicon.ico` requests still 404 in Chromium; if Next.js doesn't auto-serve `/favicon.ico` from `app/icon.svg`, also include a minimal `app/favicon.ico` (or verify with Playwright/curl that zero `404 /favicon.ico` errors remain).

### 9. SSR-safe absolute portal URL on `/campaigns/[id]`
- **Decision:** Avoid `setState` in `useEffect` (strict repo rule): use `useSyncExternalStore` with a no-op subscriber and server snapshot `""` to read `window.location.origin` cleanly after hydration, rendering `${origin}${portalPath}` when available and `portalPath` during SSR.

## Risks / Trade-offs

- **[Risk] `react-markdown` bundle size inside client bundle** → Mitigation: Only imported in `components/ai/copilot-markdown.tsx` (used in the Copilot drawer); `react-markdown` + `remark-gfm` are lightweight and standard React libraries.
- **[Risk] Removing `disabled` dimming in `KanbanColumn` could confuse a caller expecting visual disablement** → Mitigation: Keep `disabled` prop semantics intact for real disabled columns and add an explicit `sortable={false}` (or `lockColumnOrder`) prop used by `deals-view.tsx` so reordering is locked with full visual opacity.
- **[Risk] Client-passed fallback `email`/`name` in `syncCurrentUser`** → Mitigation: Restricted strictly to display metadata for the caller's own `users` row keyed by `identity.subject`, never used for authorization, invitations, or ownership checks, and strictly subordinated to `authKit.getAuthUser(ctx)` and JWT claims.
- **[Risk] Consolidating `Brands`/`Deals`/`Contracts` actions into menus changes button locators** → Mitigation: Give every `DropdownMenuTrigger` a clear `aria-label` (e.g., `More actions for ${name}`) and re-verify CRUD + workflow flows with Playwright after implementing.

## Open Questions

None — every defect has a verified root cause in the codebase and a straightforward, low-risk fix.
