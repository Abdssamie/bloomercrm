## Why

An end-to-end Playwright functional and UI/UX audit (`qa-bugs-and-quirks.md`) uncovered several high- and medium-severity defects affecting daily agency usability, readability, and accessibility—including raw Markdown output in AI Copilot, clipped/hidden action columns on `1440×900` desktop tables (`Brands`, `Deals`, `Contracts`), washed-out `Deals` Kanban contrast, an `Escape` focus trap in document previews, missing accessible names and invalid nested buttons, a blank user email in `Members` / `NavUser`, and a `404 /favicon.ico` console error on every page load. (The unauthenticated `/` redirect bug found during pre-auth testing was already resolved and verified.) Fixing all remaining findings in one coordinated pass makes the entire workspace crisp, accessible, and commercially polished.

## What Changes

- **AI Copilot readability & polish**
  - Render assistant responses as formatted GitHub-Flavored Markdown (headings, bold/italic, lists, tables, blockquotes, inline/fenced code, safe links) instead of plain text using `react-markdown` and `remark-gfm`.
  - Format Copilot recent chat timestamps in explicit `en-US` locale (matching the rest of the app) instead of browser locale (`27. Dez.`), and strengthen the composer input border contrast.
- **Desktop tables, Kanban boards & navigation efficiency**
  - Consolidate secondary inline row actions into compact `...` (`DropdownMenu`) menus on `/brands`, `/deals` (List view), and `/contracts` so all columns and actions fit comfortably within `1440×900` without horizontal clipping or 3-row wrapping cells.
  - Restore full 100% contrast to `Deals` Kanban columns and cards in both light and dark modes (stop applying `opacity-50` when only column reordering is locked), and slightly narrow column widths so more workflow stages are visible at `1440px`.
  - Keep `+ New task` pinned top-right on a single toolbar row in `/tasks` List view at `1440×900`.
  - Make `Overview` (`Recent Deals`, `Upcoming Tasks`) and `/campaigns/[id]` (`Linked Deals`) rows link cleanly to their destination views.
- **Accessibility, keyboard UX & app icon**
  - Add explicit `aria-label` attributes to every link/button in the collapsed icon rail (`NavMain`, `WorkspaceSwitcher`, `NavUser`).
  - Eliminate invalid nested `<button>` elements inside `Tasks` Kanban cards.
  - Add explicit `aria-label` attributes to unlabeled filter and inline status comboboxes (`Tasks`, `Templates`, `Document templates`).
  - Prevent `DocumentPreviewDialog` from auto-focusing the sandboxed `<iframe>` so `Escape` reliably closes the dialog, and keep the footer hint on a clean horizontal layout without awkward 3-line wrapping.
  - Add `app/icon.svg` (and eliminate the `404 /favicon.ico` console error across every route).
- **Profile sync, templates, currency, forms & commercial polish**
  - Ensure `syncCurrentUser` populates authoritative `email`, `name`, and `avatarUrl` (checking `authKit.getAuthUser(ctx)` with authenticated display-metadata fallback) and fix `NavUser` falsy empty-string fallback so `Members` and `NavUser` always display the real user email and name.
  - Make built-in default contract preview signer-aware so `creator`-signed contracts display Creator Payout without revealing Brand Price, and `brand`-signed contracts display Brand Price without revealing Creator Payout (keeping both variables available for custom admin templates).
  - Introduce a shared ISO currency selector component across `Create workspace`, `New campaign`, and `Settings → Workspace`, and replace hardcoded `(EUR)` labels in `Creators` and `Deals` forms with the active workspace currency code.
  - Deduplicate identical primary CTAs in empty states (`/contracts`, `/templates?tab=drafts`, `/templates?tab=documents`) and update `"No AI email drafts yet"` to `"No email drafts yet"`.
  - Fix minor form and visual defects: `Campaign *` select text truncation in `New deal`, duplicate `"Country"` label in `Creators` (`Legal & Shipping` tab), missing `*` on required `Title *` in `New task`, opt-in default (`false`) for `Include live web research` in `Draft email`, unintended scroll arrows beside `HTML / CSS / Notes` tabs in `PdfTemplateEditor`, relative-only portal URL display in `/campaigns/[id]`, double horizontal divider above `Approve`/`Reject` in `BrandPortalView`, dynamic Y-axis scaling and redundant `Overdue Invoices` streamlining on `Overview`, `Settings` polish (`Role: Owner`, hide `Organization ID: None`, spacing above `Save changes`, `Connected inboxes` `"Expired"` casing / `"account"` copy / remove redundant single-row table), and clearer Product Tour Step 1 copy pointing to `Settings → Workspace`.

## Capabilities

### New Capabilities
- `copilot-markdown-and-locale`: Formatted GFM Markdown rendering, consistent `en-US` date formatting, and clear composer contrast in the Bloomshine Copilot panel.
- `crm-tables-and-kanban`: Clip-free `1440×900` desktop tables with consolidated row action menus, full-contrast `Deals` Kanban columns, single-row `Tasks` List toolbar, and navigable dashboard/campaign summary rows.
- `workspace-accessibility-and-assets`: Icon-rail accessible names, valid non-nested Kanban card DOM, labeled filter/status comboboxes, `Escape`-dismissable `DocumentPreviewDialog`, and a valid app favicon asset.
- `forms-currency-templates-and-settings`: Complete user profile/email sync, signer-aware margin-safe default contract template, shared currency selection and dynamic labels, deduplicated empty states, opt-in web research default, and UI/copy polish across forms, portals, PDF editor, overview charts, settings, and product tour.

### Modified Capabilities
<!-- None — openspec/specs/ currently has no baseline specs. -->

## Impact

- **Dependencies:** Add `react-markdown` and `remark-gfm` via `pnpm add react-markdown remark-gfm` (zero hand-rolled Markdown parsing).
- **App routes & assets:** New `app/icon.svg` (and optional `app/favicon.ico` redirect/asset if needed for direct `/favicon.ico` requests).
- **Frontend components:** `components/ai/copilot-drawer.tsx`, `components/brands/brands-view.tsx`, `components/deals/deals-view.tsx`, `components/contracts/contracts-view.tsx`, `components/tasks/tasks-view.tsx`, `components/creators/creators-view.tsx`, `components/campaigns/campaigns-view.tsx`, `components/campaigns/campaign-detail-view.tsx`, `components/portal/brand-portal-view.tsx`, `components/dashboard/overview-view.tsx`, `components/templates/email-templates-tab.tsx`, `components/templates/pdf-templates-tab.tsx`, `components/templates/ai-drafts-tab.tsx`, `components/templates/pdf-template-editor.tsx`, `components/settings/settings-view.tsx`, `components/settings/connected-inboxes-tab.tsx`, `components/crm/document-preview-dialog.tsx`, `components/crm/draft-email-dialog.tsx`, `components/reui/kanban.tsx`, `components/nav-main.tsx`, `components/nav-user.tsx`, `components/workspace-switcher.tsx`, `components/workspace-context.tsx`, `components/onboarding/tour-steps.ts`, plus small shared helpers (`components/crm/currency-select.tsx`, `components/ai/copilot-markdown.tsx`).
- **Backend modules:** `convex/workspaces.ts` (`syncCurrentUser` profile lookup/fallback for display metadata only — never trusting client `userId` or role) and `convex/lib/documentTemplates.ts` (signer-aware default contract rendering).
- **Verification:** `pnpm typecheck && pnpm lint && npx next build`, plus Playwright re-audit on the affected routes/viewports (`1440×900` light/dark and `390×844` mobile) checking zero `404 /favicon.ico` errors.
