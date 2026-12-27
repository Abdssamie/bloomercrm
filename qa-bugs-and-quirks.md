# Bloomshine Revenue Ops — Functional & UI/UX QA Log

- **URL:** `http://localhost:3000`
- **Date:** 2026-12-27
- **Desktop Viewport:** `1440 x 900`
- **Mobile Viewport:** `390 x 844`
- **Screenshots Directory:** `.playwright-mcp/qa-screenshots/`
- **Data Hygiene:** All QA-created records are prefixed with `[QA] ` and removed after verification.

---

## 0. Pre-Auth & Initial Checks

### [FIXED] Unauthenticated `/` rendered dashboard shell instead of redirecting to sign-in
- **Severity:** High
- **Details:** Initially `GET /` returned `HTTP 200` with the full sidebar/header/copilot shell visible around a `Sign in required` card. Removed `"/"` from `unauthenticatedPaths` in `proxy.ts`, added a defense-in-depth auth guard in `components/layouts/base-layout.tsx`, and updated `WorkspaceAuthGate` sizing in `components/crm/empty-state.tsx`.
- **Verification:** `GET /` now returns `HTTP 307` straight to AuthKit sign-in; `/portal/nonexistent-qa-slug` and `/auth-error` remain `HTTP 200`.

### [BUG] Missing `favicon.ico` returns 404 console error
- **Severity:** Low
- **Route(s):** All pages (`/`, `/auth-error`, `/portal/*`)
- **Details:** Browser logs `[ERROR] Failed to load resource: the server responded with a status of 404 (Not Found) @ http://localhost:3000/favicon.ico:1`.
- **Impact:** Adds a console error on every page load and displays a default browser tab icon.

### [OK] `/auth-error` and invalid `/portal/[slug]`
- `/auth-error` renders cleanly with `Try again` (`/sign-in`) and `Back to overview` (`/`).
- `/portal/nonexistent-qa-slug` renders cleanly with `Shortlist portal unavailable`.

---

## 1. Overview (`/`) & Global Shell

- **Screenshots:** `02-overview-light.png`, `02-overview-dark.png`, `02-sidebar-collapsed.png`, `02-command-search.png`, `02-product-tour.png`
- **Overall:** Clean visual hierarchy, crisp typography, well-balanced light & dark modes, smooth theme transition, clean Command Search grouping, polished Product Tour spotlight/tooltip.

### [BUG] Collapsed sidebar icon rail loses accessible names on all buttons/links
- **Severity:** Medium (Accessibility)
- **Location:** `AppSidebar`, `WorkspaceSwitcher`, `NavUser` when collapsed (`collapsible="icon"`)
- **Details:** In the collapsed icon rail accessibility tree, every nav link (`Overview`, `Brands`, ..., `Settings`), `WorkspaceSwitcher`, and `NavUser` renders with **no accessible name** (because the text span is `hidden` and no `aria-label` is set on the icon button/link). Screen readers cannot announce any navigation item when collapsed.

### [QUIRK] `NavUser` renders `"Team Member"` without email line in footer
- **Severity:** Low
- **Location:** `components/nav-user.tsx`
- **Details:** In the expanded sidebar footer, only `"Team Member"` renders (vertically centered beside the avatar) and the accessibility name repeats `"Team Member Team Member"`, with no email subtitle visible.

### [QUIRK] Locale mismatch between Copilot recent chats and Overview dates
- **Severity:** Low
- **Location:** `Overview` (`Dec 27, 2026`) vs `CopilotPanel` (`27. Dez.`)
- **Details:** Overview formats dates in English (`en-US`, e.g., `Due Dec 27, 2026`), whereas Copilot's recent chat history uses the browser's German locale (`27. Dez.`), mixing languages in the same UI.

### [QUIRK] Invoice Status bar chart uses hardcoded Y-axis ceiling of `4`
- **Severity:** Low
- **Location:** Overview → `Invoice Status` card
- **Details:** With a single deal (`count = 1`), the Y-axis still draws ticks `0, 1, 2, 3, 4`, leaving the single bar looking dwarfed at 25% of chart height.

### [QUIRK] Redundant metric between KPI row and summary strip
- **Severity:** Low
- **Location:** Overview dashboard
- **Details:** Top KPI row shows `Overdue Revenue: €0` (`No overdue invoices`) and the secondary strip immediately below repeats `Overdue Invoices: 0`. Also `Recent Deals` and `Upcoming Tasks` items are static non-link rows (no direct click-through to the deal/task).

### [QUIRK] "Create workspace" `Default currency` is a free-text input
- **Severity:** Low
- **Location:** `WorkspaceSwitcher` → `Create workspace` dialog
- **Details:** `Default currency` is a plain text box defaulted to `EUR` instead of a controlled select/combobox, allowing invalid currency codes to be typed.

### [QUIRK] Product Tour Step 1 mentions launching a "demo sandbox" not shown in the switcher
- **Severity:** Low
- **Location:** Product Tour (`Step 1 of 7`)
- **Details:** Tour copy says *"Move between client workspaces or launch a dedicated demo sandbox without mixing live records"*, while the `WorkspaceSwitcher` menu only lists workspaces, `Create workspace`, and `Manage workspace`.

### [QUIRK] Next.js DevTools `N` badge overlaps `WorkspaceSwitcher` icon in dev mode
- **Severity:** Info (Dev-only)
- **Details:** The Next.js DevTools floating `N` badge is positioned at top-left, sitting directly over the `WorkspaceSwitcher` monogram icon in both expanded and collapsed sidebar states (and top-left on `/auth-error` and `/portal/*`). Does not affect production builds.

### [OK] Verified Working
- Light/dark mode toggle (`02-overview-dark.png`) has crisp contrast across cards, charts, borders, and sidebar.
- `Control+k` opens Command Search; searching `"Code"` groups matching Campaigns (with portal globe icon) and Brands cleanly.
- Product Tour Step 1 → Step 2 navigation, spotlight overlay, and `Skip` dismissal work cleanly.

---

## 2. Brands (`/brands`)

- **Screenshots:** `03-brands-list.png`, `03-brand-form.png`, `03-brand-enrich.png`
- **CRUD Verified:** Created `[QA] Test Brand` across both tabs (`Basics`, `Profile & Billing`), verified persistence, cleared `Notes` and confirmed it stayed empty on reopen (`clearFields` works), verified search (`"QA"`) filters accurately, deleted `[QA] Test Brand` via `ConfirmDeleteDialog`.

### [BUG] Brands table overflows horizontally at `1440 x 900`, clipping `Actions` & hiding Delete button
- **Severity:** High (UI / Usability)
- **Location:** `/brands` table (`1440 x 900` desktop with sidebar expanded)
- **Details:** With just 2 rows, the 8-column table exceeds the available content width, clipping the `Actions` header to `"Act"` and pushing the **Delete** (trash) icon completely off-screen behind a thick horizontal scrollbar. Even with sparse data, users cannot see or click Delete without scrolling horizontally.

### [QUIRK] `Include live web research` toggle defaults to ON in `Draft email` dialog
- **Severity:** Low
- **Location:** `DraftEmailDialog` (`/brands` row action)
- **Details:** The `Include live web research` switch starts enabled by default. Users who want a fast template-only draft may unintentionally trigger external web research unless they notice and disable it.

### [QUIRK] Table action icons rely purely on tooltips/aria-labels without overflow menu
- **Severity:** Low
- **Location:** `/brands` table `Actions` column
- **Details:** Showing 5 icon buttons inline (`Copy email`, `Enrich`, `Draft email`, `Edit`, `Delete`) widens the Actions column and makes row overflow worse on desktop. Grouping secondary actions into a `...` menu or keeping the table responsive would prevent clipping.

### [OK] Verified Working
- 2-tab `New brand` / `Edit brand` sheet (`Basics`, `Profile & Billing`) is clean, scannable, and well-grouped.
- `clearFields` works: clearing `Notes` persisted empty on reopen.
- `Enrich` sheet copy is clean commercial language with explicit human-in-the-loop disclaimer (*"Existing CRM records are never overwritten automatically"*).
- `Draft email` dialog copy is clean with zero vendor/internal leaks.
- `ConfirmDeleteDialog` copy warns clearly that brands linked to campaigns cannot be deleted.

---

## 3. Creators (`/creators`)

- **Screenshots:** `04-creators-list.png`, `04-creator-form.png`, `04-creators-populated.png`
- **CRUD Verified:** Inspected all 3 form tabs (`Basics`, `Metrics & Media`, `Legal & Shipping`), created `[QA] Test Creator` (`50K` followers, `€1,200` typical payout, `Tech` category, email), confirmed table display, deleted `[QA] Test Creator` via `ConfirmDeleteDialog`.

### [QUIRK] Duplicate field label `"Country"` on `Legal & Shipping` tab
- **Severity:** Low (UX / Accessibility)
- **Location:** `New creator` / `Edit creator` sheet → `Legal & Shipping` tab
- **Details:** Both the creator's tax/legal `Country` input (paired with `Legal name`) and the `Shipping address` `Country` input share the exact label `"Country"`. Renaming the first to `"Legal country"` or `"Country of residence"` avoids ambiguity and improves screen reader / test selector clarity.

### [QUIRK] Hardcoded `"EUR"` label in `Typical payout (EUR)` and `Rates (EUR)`
- **Severity:** Low
- **Location:** `New creator` / `Edit creator` sheet (`Basics` & `Metrics & Media` tabs)
- **Details:** Labels are hardcoded to `(EUR)` (confirming they read workspace currency dynamically if someone creates a USD workspace).

### [QUIRK] Missing `"Collected"` tooltip/context or default status label
- **Severity:** Info
- **Location:** `/creators` table Status column & form default
- **Details:** Default creator status is `"Collected"` (agency jargon for sourced/scraped prospect), which is slightly less intuitive than `"Sourced"` or `"Prospect"` without a tooltip explaining the status progression.

### [OK] Verified Working
- Table fits cleanly at `1440 x 900` with zero horizontal scroll even with 5 action icons and populated metrics (`50K / —`, `€1,200 / —`, `Tech` badge).
- Progressive disclosure across 3 focused tabs (`Basics`, `Metrics & Media`, `Legal & Shipping`) is clean and easy to scan.

---

## 4. Campaigns (`/campaigns`, `/campaigns/[id]`) & Public Brand Shortlist Portal (`/portal/[slug]`)

- **Screenshots:** `05-campaigns-list.png`, `05-campaign-detail.png`, `05-brand-portal.png`
- **Verified:** Campaigns list & filters, campaign detail KPIs + Brand Shortlist Portal controls + inline Linked Deals dropdowns, live public `/portal/coderabbit-security-feature-launch?token=...` rendering and `Approve` feedback modal (cancelled without mutating live record), created & deleted `[QA] Test Campaign`.

### [QUIRK] Shareable portal URL input displays relative path instead of full URL
- **Severity:** Low (UX)
- **Location:** `/campaigns/[id]` → `Brand Shortlist Portal` card
- **Details:** The visible input displays `/portal/coderabbit-security-feature-launch?token=...` without the origin (`http://localhost:3000` / production domain). Users manually selecting/copying from the box get an unusable relative path.

### [QUIRK] Double horizontal divider line inside Brand Shortlist Portal creator card
- **Severity:** Low (Visual polish)
- **Location:** `/portal/[slug]` creator card (`05-brand-portal.png`)
- **Details:** Directly above the `Approve` / `Reject` buttons, two faint horizontal divider lines render close together, creating an unintended double-border seam.

### [QUIRK] `Currency code` is a free-text input in `New campaign` sheet
- **Severity:** Low
- **Location:** `New campaign` sheet
- **Details:** Same pattern as `Create workspace`: `Currency code` is a plain text box (`EUR`) rather than a controlled select of valid ISO currency codes.

### [QUIRK] Linked deal on `/campaigns/[id]` displays `—` instead of a clickable link to `/deals`
- **Severity:** Low (UX)
- **Location:** `/campaigns/[id]` → `Linked Deals` table
- **Details:** Clicking a deal title or creator name inside `Linked Deals` does not navigate to the deal or creator detail sheet (though `Manage deals` links to `/deals` in the header).

### [OK] Verified Working
- Campaigns table fits cleanly with `Portal live` status pill, copy portal link, edit, and delete actions.
- Campaign detail page has clear budget/margin/overdue/shortlist KPI cards, inline `Shortlist` and `Workflow` dropdowns, and route-aware Copilot suggestions.
- Public Brand Shortlist Portal (`/portal/[slug]`) is clean, responsive, and **strictly excludes** creator payouts, agency margin, and internal notes. `Approve` opens a confirmation dialog with optional feedback note before mutating.

---

## 5. Deals (`/deals`)

- **Screenshots:** `06-deals-kanban-light.png` (actually List view — default), `06-deals-kanban-actual-light.png`, `06-deals-kanban-dark.png`, `06-deal-form.png`
- **CRUD Verified:** Created `[QA] Test Deal` (`Brand price: 5000`, `Creator payout: 3000`) -> live margin showed `€2,000 (40.0%)` and `Use suggested` button appeared after editing the auto-suggested title. Kept `[QA] Test Deal` briefly for Step 7 contract linking, then deleted.

### [BUG] Deals List view severely overflows horizontally at `1440 x 900`, hiding entire `Actions` column off-screen
- **Severity:** High (UI / Usability)
- **Location:** `/deals` List view (default view at `1440 x 900` with sidebar expanded)
- **Details:** `Invoice` clips to `"Invo"` / `"Not"` and the entire **Actions** column (`Preview invoice`, `Edit`, `Delete`) is 100% pushed off-screen behind a horizontal scrollbar, even with just 1 row.

### [BUG] Deals Kanban board renders muted/low-contrast across cards & columns in both Light and Dark mode
- **Severity:** Medium (Visual / Contrast)
- **Location:** `/deals` Kanban view (`06-deals-kanban-actual-light.png`, `06-deals-kanban-dark.png`)
- **Details:** Compared to the sharp contrast of the page header, buttons, and List view, the Kanban columns, card titles, metadata, and badges look noticeably faded/washed-out (likely low-opacity wrapper or muted foreground styling from `Kanban` drag styling / column surfaces).

### [QUIRK] `Campaign *` dropdown text clips into chevron without ellipsis padding
- **Severity:** Low (Visual polish)
- **Location:** `New deal` sheet → `Essentials` tab (`06-deal-form.png`)
- **Details:** Long campaign name (`"CodeRabbit Security Feature Launc"`) touches the right chevron icon inside the select trigger instead of truncating cleanly with right padding.

### [QUIRK] Kanban view only shows ~3.5 columns across `1440 x 900`
- **Severity:** Low
- **Location:** `/deals` Kanban view
- **Details:** Even on a wide 1440px desktop viewport, only 3 full columns plus half of the 4th fit before horizontal scrolling is required. Slightly narrower column widths (`min-w-[260px]`/`w-64`) would reveal more of the pipeline at a glance.

### [OK] Verified Working
- 3-tab `New deal` sheet (`Essentials`, `Terms`, `Invoicing`) uses smart defaults (pre-selected campaign/creator, auto-suggested title with `Use suggested` reset button).
- Live agency margin computes accurately (`€2,000 (40.0%)`) with clean commercial copy (*"Calculated automatically from brand price and creator payout."*).

---

## 6. Contracts (`/contracts`)

- **Screenshots:** `07-contracts-list.png`, `07-contracts-populated.png`, `07-contract-preview.png`
- **CRUD & Workflow Verified:** Created `[QA] Test Contract` linked to `[QA] Test Deal`, opened sandboxed HTML preview dialog (`€5,000.00` brand price, `€3,000.00` creator payout), executed `Mark sent` (`Sent: Dec 27, 2026` + parent deal synced) → `Mark signed` (`Signed: Dec 27, 2026` + parent deal synced), deleted `[QA] Test Contract`.

### [BUG] `Actions` cell in `/contracts` table wraps 7 controls onto 3 stacked rows
- **Severity:** Medium (UI / Layout)
- **Location:** `/contracts` table (`07-contracts-populated.png`)
- **Details:** When a contract is in `Draft` status, all 7 buttons (`Preview`, `Mark sent`, `Mark signed`, `Decline`, `Void`, `Edit`, `Delete`) render inline inside the table cell and wrap awkwardly across 3 rows (~110px row height). Grouping `Decline` / `Void` / `Edit` / `Delete` into a `...` menu would make rows clean and scannable.

### [BUG] `Escape` does not close `DocumentPreviewDialog` when focus is inside the sandboxed iframe
- **Severity:** Medium (UX / Accessibility)
- **Location:** `DocumentPreviewDialog` (`/contracts`)
- **Details:** Because the preview dialog automatically focuses inside the `<iframe>`, pressing `Escape` is swallowed by the iframe and does not dismiss the dialog. Users must click the `Close` button.

### [QUIRK] Contract preview dialog footer hint wraps onto 3 narrow lines
- **Severity:** Low (Visual polish)
- **Location:** `DocumentPreviewDialog` footer (`07-contract-preview.png`)
- **Details:** `"Use Print to save directly as PDF from your browser."` is squeezed into a narrow column next to `Download HTML` and `Print / Save PDF`, wrapping awkwardly onto 3 lines.

### [QUIRK] Default contract template exposes both `Brand Price` and `Creator Payout` together
- **Severity:** Low (Business Logic / UX)
- **Location:** Built-in default contract template (`07-contract-preview.png`)
- **Details:** Both `BRAND PRICE (€5,000.00)` and `CREATOR PAYOUT (€3,000.00)` appear side-by-side in the same agreement. If an agency shares this default contract with a creator or brand without customizing a template, it reveals the agency's margin.

### [QUIRK] Duplicate `New contract` buttons in empty state
- **Severity:** Low (Visual polish)
- **Location:** `/contracts` empty state (`07-contracts-list.png`)
- **Details:** Both the top-right toolbar and the centered empty state card display a prominent primary green `+ New contract` button simultaneously.

### [OK] Verified Working
- `New contract` automatically defaults `Deal *` to the most recent deal (`[QA] Test Deal`).
- Sandboxed HTML iframe preview renders crisply with `Download HTML` and `Print / Save PDF` controls.
- `Mark sent` and `Mark signed` workflow transitions update timestamps, hide invalid transitions, and toast parent deal sync confirmation.

---

## 7. Tasks (`/tasks`)

- **Screenshots:** `08-tasks-list.png` (Kanban), `08-task-form.png`, `08-tasks-table.png` (List)
- **CRUD Verified:** Created `[QA] Test Task`, verified in List view with inline Status dropdown and signal-bar `Priority: Normal` badge, deleted `[QA] Test Task` via `ConfirmDeleteDialog`.

### [BUG] Nested `<button>` elements inside Tasks Kanban cards & unlabeled filter comboboxes
- **Severity:** Medium (Accessibility / Valid HTML)
- **Location:** `/tasks` Kanban view (`r87` snapshot)
- **Details:** Each Kanban card nests a `<button>` wrapper around an inner `<button>` card body around the `"Actions for Test"` `<button>`, which is invalid HTML nesting and degrades keyboard/screen-reader interaction. Additionally, the `All campaigns`, `All deals`, and List-view inline `Status` comboboxes lack `aria-label` attributes.

### [QUIRK] `+ New task` button wraps onto a second left-aligned toolbar row in List view
- **Severity:** Low (Layout polish)
- **Location:** `/tasks` List view at `1440 x 900` (`08-tasks-table.png`)
- **Details:** Adding the `All statuses` dropdown in List view makes the filter row too wide for `1440px`, causing the primary `+ New task` button to wrap onto a second line aligned left instead of staying pinned top-right.

### [QUIRK] `Title` missing `*` required marker & `Due date` uses browser locale (`tt.mm.jjjj`)
- **Severity:** Low (Consistency / Localization)
- **Location:** `New task` sheet (`08-task-form.png`)
- **Details:** Unlike other entity forms (`Name *`, `Display name *`, `Deal name *`, `Title *`), `New task`'s required `Title` omits the `*`. Also the native date input displays German `tt.mm.jjjj` inside the English UI.

### [OK] Verified Working
- Tasks **Kanban** view (`08-tasks-list.png`) is crisp and high-contrast (much cleaner than Deals Kanban!), with clear signal-bar priority badges (`Priority: High`, `Priority: Normal`), `Megaphone` linked campaign chips, `Due today` calendar indicators, and clean `...` menus.
- Tasks **List** table fits comfortably at `1440 x 900` with zero horizontal overflow.

---

## 8. Templates & Email Drafts (`/templates`, `/templates?tab=drafts`, Editors)

- **Screenshots:** `09-templates-email.png`, `09-compose-outreach.png`, `09-template-editor.png`, `09-templates-drafts.png`, `09-templates-pdf-editor.png`
- **Verified:** Email templates table, `Use template` (`ComposeOutreachDialog`) with pre-flight `No email address` detection, split-pane `EmailTemplateEditor` with live `Sample`/`Workspace` preview and `{{var | "fallback"}}` status check, sidebar active-highlight accuracy on `/templates?tab=drafts`, `Document templates` tab, and `PdfTemplateEditor` split-pane HTML/CSS/Notes + live sandboxed iframe preview.

### [QUIRK] Duplicate CTAs in `Drafts` and `Document templates` empty states + unlabeled filter dropdowns
- **Severity:** Low (Visual polish / Accessibility)
- **Location:** `/templates?tab=drafts`, `/templates?tab=documents`, `/templates`
- **Details:**
  - `Document templates` empty state renders both `Seed defaults` + `New template` in the toolbar AND repeats both inside the centered empty state card.
  - `Drafts` empty state pairs `Draft for brand` / `Draft for creator` in the toolbar with `Browse brands` / `Browse creators` in the empty state.
  - `All audiences` (`/templates`) and `All kinds` (`Document templates`) comboboxes lack `aria-label` attributes.

### [QUIRK] Minor phrasing `"No AI email drafts yet"` on Drafts tab
- **Severity:** Info
- **Location:** `/templates?tab=drafts` (`09-templates-drafts.png`)
- **Details:** Copy references `"AI email drafts"` even though manual drafts created via `ComposeOutreachDialog → Save drafts` also land here. Changing to `"No email drafts yet"` is clearer.

### [OK] Verified Working
- **Sidebar active state:** `/templates?tab=drafts` accurately highlights `Email Drafts` and unhighlights `Templates`.
- **`EmailTemplateEditor` (`09-template-editor.png`):** Excellent split-pane layout, live `Sample`/`Workspace` preview toggle, `All variables resolved in preview` indicator, and `Insert variable` menu.
- **`ComposeOutreachDialog` (`09-compose-outreach.png`):** Clear pre-flight `No email address` warning on `CodeRabbit`, `0 / 25` cap display, disabled action buttons until recipients are selected.
- **`PdfTemplateEditor` (`09-templates-pdf-editor.png`):** Split-pane HTML/CSS/Notes + live sandboxed iframe preview renders cleanly. (Note: did not save any test template; zero cleanup needed.)

---

## 9. Settings (`/settings`) & AI Copilot (`CopilotPanel`)

- **Screenshots:** `10-settings-account.png`, `10-settings-workspace.png`, `10-settings-members.png`, `10-settings-inboxes.png`, `10-copilot-open.png`, `10-copilot-response.png`
- **Verified:** All 4 Settings tabs (`Account`, `Workspace`, `Members`, `Connected inboxes`), Copilot drawer open/close, route-aware suggestions, live read-only pipeline summary prompt with 4 tool calls (`Checking workspace KPIs`, `Reviewing campaigns`, `Reviewing deals & margins`, `Reviewing brands`).

### [BUG] AI Copilot displays raw, unrendered Markdown syntax (`###`, `**bold**`, `` `code` ``)
- **Severity:** High (UI / UX)
- **Location:** `components/ai/copilot-drawer.tsx` (`10-copilot-response.png`)
- **Details:** Assistant responses are rendered as plain text instead of formatted Markdown, exposing raw `###`, `**...**`, `*...*`, `- `, and backticks (e.g. `` `active_client` ``, `` `drafting` ``, `` `not_needed` ``) directly to the user.

### [BUG] `Members` table renders an empty Email cell for `Team Member`
- **Severity:** Medium (Data / UI)
- **Location:** `/settings?tab=members` (`10-settings-members.png`)
- **Details:** Even though `Account` tab displays the user's email address (redacted), the `Members` tab leaves the **Email** column blank for `Team Member` (same root cause as `NavUser` omitting the email subtitle in the sidebar footer).

### [QUIRK] `Connected inboxes` duplicates Gmail status across cards and table + raw `EXPIRED` enum
- **Severity:** Low (UI polish / Copy)
- **Location:** `/settings?tab=inboxes` (`10-settings-inboxes.png`)
- **Details:**
  - The Gmail connection is shown in the top card **and** repeated verbatim in the table immediately below it.
  - Status badge renders raw ALL-CAPS enum `EXPIRED` (instead of `Expired` to match `Not connected`).
  - Outlook card copy reads `"No Outlook account linked to your user yet."` (`"user"` → `"account"`).

### [QUIRK] Minor `Account` & `Workspace` Settings polish items
- **Severity:** Low
- **Location:** `/settings?tab=account`, `/settings?tab=workspace`
- **Details:**
  - `Account`: `Role: owner` is lowercase (versus `Owner` in `Members`), and `Organization ID: None` displays even when no org is attached.
  - `Workspace`: `Default currency` is free text (`EUR`), and `Slug: team-workspace` sits very close between the input and `Save changes`.
  - `Demo sandbox` lives here (explaining Product Tour Step 1's mention), though the tour doesn't state to look inside Settings → Workspace.

### [QUIRK] Copilot composer border contrast & raw `27. Dez.` locale
- **Severity:** Low (Visual polish)
- **Location:** `CopilotPanel` (`10-copilot-open.png`)
- **Details:** The composer textarea border blends lightly into the white panel background. Also Recent chats format dates in German (`27. Dez.`) while the rest of the UI uses `en-US` (`Dec 27, 2026`).

### [QUIRK] Tiny up/down scroll arrow beside `HTML / CSS / Notes` tabs in `PdfTemplateEditor`
- **Severity:** Low (Visual polish)
- **Location:** `/templates/documents/new` (`09-templates-pdf-editor.png`)
- **Details:** The left editor header renders an unintended vertical scrollbar/arrows next to the `HTML / CSS / Notes` tab row.

### [OK] Verified Working
- Zero internal/vendor leaks across all Settings tabs (`Account ID`, `Gmail`, `Outlook` — no `WorkOS`, `AuthKit`, `Composio`, `OAuth`, or env var names).
- Copilot drawer pushes/resizes main content cleanly on desktop, runs real tool calls accurately, returns grounded workspace metrics, and includes a `Copy` button.

---

## 10. Mobile Layout (`390 x 844`), Console & Network Diagnostics

- **Screenshots:** `11-mobile-overview.png`, `11-mobile-deals.png`
- **Horizontal Overflow Checks (`document.documentElement.scrollWidth <= clientWidth`):**
  - `/` → `376 / 376` (**no overflow**)
  - `/brands` → `391 / 391` (**no overflow**; table scrolls internally)
  - `/deals` → `391 / 391` (**no overflow**; table scrolls internally)
  - `/settings` → `391 / 391` (**no overflow**)
- **Mobile Notes:** Overview KPI cards stack cleanly on 1 column with crisp spacing. Deals filters stack neatly above the view toggle and `+ New deal` button. Tables scroll inside their bordered card container without breaking viewport width.

### Console & Network Summary
- **Authenticated App Errors:** Only `1` app-origin error across the entire authenticated session:
  - `[ERROR] 404 (Not Found) @ http://localhost:3000/favicon.ico`
- **Pre-Auth Session Errors (historical):** CORS error when Next.js RSC fetch hit `/brands?_rsc=...` while signed out and redirected `307` to WorkOS AuthKit (no longer reachable on `/` after our auth-gate fix).
- **Network Requests:** All non-static app POST/GET requests and RSC navigations returned **`200 OK`**; zero 5xx or failed API calls.

---

## Executive Summary — Prioritized Bugs & Quirks

### High Severity
1. **Unauthenticated `/` rendered dashboard shell** — **[FIXED during session]** (`proxy.ts`, `components/layouts/base-layout.tsx`, `components/crm/empty-state.tsx`). Now redirects `307` straight to sign-in.
2. **AI Copilot renders raw, unparsed Markdown** (`###`, `**bold**`, `` `code` ``) instead of formatted text (`components/ai/copilot-drawer.tsx`, `10-copilot-response.png`).
3. **Deals List view overflows horizontally at `1440 x 900`**, clipping `Invoice` to `"Invo"` and hiding the entire `Actions` column off-screen (`06-deals-kanban-light.png`).
4. **Brands table overflows horizontally at `1440 x 900`**, clipping `Actions` to `"Act"` and pushing Delete off-screen (`03-brands-list.png`).

### Medium Severity
5. **Deals Kanban board renders muted/low-contrast** across columns & cards in both Light and Dark modes (`06-deals-kanban-actual-light.png`, `06-deals-kanban-dark.png`) — starkly faded compared to Tasks Kanban (`08-tasks-list.png`).
6. **`/contracts` table `Actions` cell wraps 7 buttons across 3 stacked rows** (~110px tall row) (`07-contracts-populated.png`).
7. **`Escape` fails to close `DocumentPreviewDialog`** when focus is inside the sandboxed iframe.
8. **Nested `<button>` HTML inside Tasks Kanban cards** + unlabeled `All campaigns`, `All deals`, and inline List `Status` comboboxes.
9. **Collapsed sidebar icon rail loses accessible names** on every nav link, `WorkspaceSwitcher`, and `NavUser`.
10. **`Members` table leaves Email blank** for `Team Member` (same gap leaves `NavUser` without email subtitle).

### Low / Visual Polish & Quirks
11. Missing `/favicon.ico` (`404` console error on every page load).
12. Duplicate CTAs in empty states: `/contracts` (`New contract`), `/templates?tab=documents` (`Seed defaults` + `New template`), `/templates?tab=drafts` (`Draft for brand`/`Browse brands`).
13. `+ New task` wraps onto a second left-aligned toolbar row in Tasks List view at `1440 x 900`.
14. Default contract template shows both `Brand Price` and `Creator Payout` together (risks revealing agency margin if shared unedited).
15. Contract preview footer hint wraps onto 3 narrow lines (`07-contract-preview.png`).
16. `Connected inboxes` duplicates Gmail status across card + table, shows raw `EXPIRED` enum, and reads `"linked to your user yet"`.
17. `Campaign *` dropdown text clips into chevron in `New deal` form (`06-deal-form.png`).
18. Free-text currency inputs (`Create workspace`, `New campaign`, `Settings → Workspace`) and hardcoded `(EUR)` labels in Creator/Deal forms.
19. Mixed locales: `en-US` dates (`Dec 27, 2026`) vs browser German locale in Copilot Recent chats (`27. Dez.`) and Tasks native `Due date` (`tt.mm.jjjj`).
20. Minor form/table polish: duplicate `"Country"` label in Creators `Legal & Shipping` tab; `New task` `Title` missing `*`; `All audiences` & `All kinds` dropdowns unlabeled; `Shareable portal path` omits origin; double divider above `Approve`/`Reject` in Brand Portal card; `Include live web research` defaults ON in `Draft email`; Invoice Status bar chart Y-axis hardcoded to `4`; redundant `Overdue Invoices` KPI; `Account` shows lowercase `Role: owner` and `Organization ID: None`; `PdfTemplateEditor` tab row shows tiny scroll arrows; Copilot composer border contrast is faint; Deals Kanban shows ~3.5 columns at `1440px`; Product Tour Step 1 mentions "demo sandbox" without noting it is in Settings → Workspace.

### Info
21. Next.js DevTools `N` badge overlaps top-left icons (dev-only).
22. `"Collected"` default creator status could use clearer copy/tooltip.
23. `"No AI email drafts yet"` could be `"No email drafts yet"` (manual template drafts also land here).
24. Redundant/minor static rows on Overview (`Recent Deals`, `Upcoming Tasks`) and `/campaigns/[id]` (`Linked Deals` titles) could link directly to their records.

---

## Cleanup Verification

All `[QA] ` test records created during this pass were deleted and verified removed:
- `[QA] Test Brand` — created, edit/`clearFields` verified, **deleted**
- `[QA] Test Creator` — created, verified, **deleted**
- `[QA] Test Campaign` — created, verified, **deleted**
- `[QA] Test Deal` — created (live margin `€2,000 / 40.0%`), verified contract sync to `Contract signed`, **deleted**
- `[QA] Test Contract` — created, previewed, `Mark sent` → `Mark signed` verified, **deleted**
- `[QA] Test Task` — created, verified in Kanban & List, **deleted**
- *(No workspace, template, or real existing records were modified or deleted.)*
