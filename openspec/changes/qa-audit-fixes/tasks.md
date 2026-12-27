## 1. Dependencies & App Icon Asset

- [x] 1.1 Install `react-markdown` and `remark-gfm` via `pnpm add react-markdown remark-gfm` (reuse standard Markdown packages instead of hand-rolling a parser).
- [x] 1.2 Add `app/icon.svg` (and verify `/favicon.ico` does not 404; add `app/favicon.ico` if direct requests still 404) with a crisp Bloomshine monogram so page loads produce zero favicon 404 console errors.

## 2. Backend Profile Sync & Signer-Aware Default Contract Template

- [x] 2.1 Update `convex/workspaces.ts` `syncCurrentUser` to resolve `email`, `name`, and `avatarUrl` from `authKit.getAuthUser(ctx)` first, then JWT `identity`, then optional display-metadata fallback args (strictly keyed to `requireIdentity(ctx).subject`, never trusting client `userId` or role) and never overwrite a real name with `"Team Member"`.
- [x] 2.2 Update `components/workspace-context.tsx` to pass optional display-metadata fallbacks (`email`, `name`, `avatarUrl`) from WorkOS `useAuth().user` when calling `syncCurrentUser`, and update `components/nav-user.tsx` to use truthy fallback (`||` instead of `??`) so empty string `""` never masks `user.email`.
- [x] 2.3 Update `convex/lib/documentTemplates.ts` (and its caller when no custom template is assigned) to provide signer-aware default contract templates (`creator` shows Creator Payout only; `brand` shows Brand Price only), while preserving both variables for custom admin-authored templates.

## 3. Shared Helpers (`CopilotMarkdown` & `CurrencySelect`)

- [x] 3.1 Create `components/ai/copilot-markdown.tsx` wrapping `react-markdown` + `remark-gfm` with OKLCH-styled headings, bold/italic, lists, blockquotes, inline code, fenced code blocks, GFM tables, and safe external links (`target="_blank" rel="noopener noreferrer"`, blocking unsafe schemes).
- [x] 3.2 Create `components/crm/currency-select.tsx` wrapping shadcn `Select` with common ISO 4217 currency codes (`EUR`, `USD`, `GBP`, `CAD`, `AUD`, `CHF`, `SEK`, `NOK`, `DKK`, `JPY`) while preserving any existing custom currency code.

## 4. AI Copilot & Document Preview Fixes

- [x] 4.1 Wire `CopilotMarkdown` into assistant message bubbles in `components/ai/copilot-drawer.tsx`, keep user messages plain text, format recent chat/history timestamps explicitly in `en-US`, and strengthen composer `InputGroup` border contrast in both light and dark modes.
- [x] 4.2 Update `components/crm/document-preview-dialog.tsx` to prevent auto-focusing inside the sandboxed `<iframe>` via `onOpenAutoFocus` (focusing the Print button or `DialogContent` with `tabIndex={-1}`) so `Escape` closes the dialog reliably, and refine `DialogFooter` responsive spacing so the hint does not wrap onto 3 narrow lines.

## 5. Desktop Tables, Kanban Contrast & Accessibility

- [x] 5.1 Update `components/brands/brands-view.tsx` to consolidate secondary row actions (`Copy email`, `Research & enrich`, `Draft email`, `Delete`) into a compact `DropdownMenu` beside `Edit` and tighten column truncation so all columns and actions fit comfortably within `1440×900` with zero horizontal clipping.
- [x] 5.2 Update `components/reui/kanban.tsx` to support locking column reordering (`sortable={false}` / decoupled prop) without applying `opacity-50` dimming across the column and cards, keeping `disabled` for true disabled state.
- [x] 5.3 Update `components/deals/deals-view.tsx` to: (a) switch `<KanbanColumn>` to non-dimmed locked column order and slightly narrower column width (`w-[256px]`), (b) consolidate List-view secondary row actions (`Preview invoice`, `Delete`) into a `DropdownMenu` beside `Edit` with tighter column widths so `Invoice` and `Actions` fit within `1440×900`, (c) truncate long `Campaign *` select text cleanly before the chevron, and (d) display active workspace currency code instead of hardcoded `(EUR)`.
- [x] 5.4 Update `components/contracts/contracts-view.tsx` to keep only the primary next workflow button (`Mark sent` or `Mark signed`), `Preview` icon, and a `DropdownMenu` (`MoreHorizontal`) with remaining actions (`Mark signed` while Draft, `Decline`, `Void`, `Edit`, `Delete`), eliminating 3-row cell wrapping; remove the duplicate `New contract` button in the empty state.
- [x] 5.5 Update `components/tasks/tasks-view.tsx` to: (a) eliminate nested `<button>` elements inside `TaskKanbanCard` (use non-button wrapper with drag handle / title trigger + sibling `DropdownMenuTrigger`), (b) add `aria-label` to `All campaigns`, `All deals`, and inline List-view `Status` comboboxes, (c) keep `+ New task` pinned top-right on a single toolbar row in List view at `1440×900`, and (d) add `*` to the required `Title *` label.
- [x] 5.6 Add explicit `aria-label` attributes for collapsed icon-rail mode in `components/nav-main.tsx`, `components/workspace-switcher.tsx`, and `components/nav-user.tsx`.

## 6. Forms, Currency, Templates, Portal, Overview, Settings & Tour Polish

- [x] 6.1 Replace free-text currency inputs with `CurrencySelect` in `components/workspace-switcher.tsx` (`Create workspace`), `components/campaigns/campaigns-view.tsx` (`New campaign`), and `components/settings/settings-view.tsx` (`Workspace` tab).
- [x] 6.2 Update `components/creators/creators-view.tsx` to rename the top `Legal & Shipping` `Country` label to `Country of residence` and display the active workspace currency code instead of hardcoded `(EUR)`.
- [x] 6.3 Update `components/crm/draft-email-dialog.tsx` to default `Include live web research` to `false` (opt-in).
- [x] 6.4 Update `components/templates/email-templates-tab.tsx` (`All audiences` `aria-label`), `components/templates/pdf-templates-tab.tsx` (`All kinds` `aria-label`, deduplicate empty-state `Seed defaults` / `New template` CTAs), `components/templates/ai-drafts-tab.tsx` (deduplicate empty-state CTAs, rename `"No AI email drafts yet"` to `"No email drafts yet"`), and `components/templates/pdf-template-editor.tsx` (remove unintended vertical scrollbars/arrows beside `HTML / CSS / Notes` tabs).
- [x] 6.5 Update `components/campaigns/campaign-detail-view.tsx` to show the full absolute portal URL in the read-only share input (using `useSyncExternalStore` for SSR-safe `window.location.origin` — no `setState` in `useEffect`) and make `Linked Deals` titles clickable links to `/deals`.
- [x] 6.6 Update `components/portal/brand-portal-view.tsx` to remove the unintended double horizontal divider above `Approve` / `Reject` buttons inside creator cards.
- [x] 6.7 Update `components/dashboard/overview-view.tsx` to scale the `Invoice Status` bar chart Y-axis dynamically (`Math.max(1, maxCount)` with integer ticks), remove the redundant `Overdue Invoices` tile beside `Overdue Revenue`, and make `Recent Deals` and `Upcoming Tasks` rows clickable links to `/deals` and `/tasks`.
- [x] 6.8 Update `components/settings/settings-view.tsx` (`Account`: capitalize `Role: Owner`, hide `Organization ID` when empty/`None`; `Workspace`: add clean spacing between `Slug:` and `Save changes`), `components/settings/connected-inboxes-tab.tsx` (title-case `Expired`, `"linked to your account yet"`, omit redundant table when only one account is connected or consolidate cleanly), and `components/onboarding/tour-steps.ts` (note that Demo Sandbox is launched from `Settings → Workspace`).

## 7. Verification

- [x] 7.1 Run `pnpm typecheck && pnpm lint && npx next build` and confirm zero errors across app and `convex/`.
- [x] 7.2 Re-run targeted Playwright verification at `1440×900` (light & dark) and `390×844` confirming: Copilot renders formatted Markdown & `en-US` dates; `/brands`, `/deals` (List & Kanban), and `/contracts` fit cleanly with zero clipping and full Kanban contrast; `DocumentPreviewDialog` closes on `Escape`; `Tasks` Kanban has no nested `<button>` and single-row List toolbar; collapsed sidebar icons expose `aria-label`; `Members` and `NavUser` show the user's real email; creator default contract hides Brand Price; zero `404 /favicon.ico` console errors.
