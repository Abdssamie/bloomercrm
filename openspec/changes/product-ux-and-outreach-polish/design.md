## Context

Bloomshine Revenue Ops now provides multi-tenant CRM CRUD, live Brand Shortlist Portals (`/portal/[slug]`), an Email Template Studio, and a streaming AI Copilot (`components/ai/copilot-drawer.tsx`). A focused UX audit surfaced five high-leverage polish opportunities: tech-stack names leaking in frontend copy, `collapsible="offcanvas"` hiding sidebar icons when collapsed, Copilot chat history tucked inside a narrow dropdown, 16–20 field single-scroll entity forms, and email templates lacking fallbacks, workspace signatures/custom variables, pre-flight checks, and a direct outreach workflow.

## Goals / Non-Goals

**Goals:**
- Remove all user-facing tech-stack, vendor, and protocol references across `components/` and `app/`.
- Keep navigation icons visible and tooltip-enabled when the sidebar collapses (`collapsible="icon"`), with accurate query-aware active states.
- Provide searchable, date-grouped, renameable Copilot chat history, expandable drawer width, and route-aware quick prompts.
- Break Brand, Creator, and Deal creation/edit sheets into crisp tabbed sections with smart defaults and quick copy shortcuts.
- Upgrade Email Templates into a reliable outreach engine with fallback syntax (`{{var | "fallback"}}`), workspace signatures and custom `{{agency.*}}` variables, starter playbooks, pre-flight validation, and a single/batch "Use template" outreach composer.

**Non-Goals:**
- Removing partner evidence from `hackathon.md` (which remains accurate for Build Break).
- Building an automated multi-day drip email scheduler or SMTP server.
- Adding new third-party UI libraries.

## Decisions

### 1. Customer-Facing Copy Audit
- **Decision:** Replace every visible mention of `WorkOS`, `AuthKit`, `Convex`, `Composio`, `Firecrawl`, `Supermemory`, `Treg`, `Gemini`, `OAuth`, and raw `mailto:` inside `components/` and `app/` with plain agency language (`Sign in`, `Account ID`, `Organization ID`, `Account connected`, `Connect Gmail/Outlook`, `Enrich profile`, `Web research sources`, `Open in mail app`). Keep internal identifiers and `hackathon.md` untouched.

### 2. Icon-Rail Collapsible Sidebar (`collapsible="icon"`)
- **Decision:** Switch `<AppSidebar collapsible="icon" ... />` in `components/layouts/base-layout.tsx`, keep `shrink-0` avatars/icons in `WorkspaceSwitcher` and `NavUser` with clean label hiding in icon mode (`group-data-[collapsible=icon]:hidden`), and update `NavMain` to isolate `useSearchParams()` inside a `<Suspense>` boundary so `/templates?tab=drafts` highlights **Email Drafts** while `/templates` highlights **Templates** without breaking static prerendering.

### 3. Copilot Chat History & Expandable Drawer
- **Decision:** Add `crmAgent.renameThread` gated by `authorizeThreadAccess` and trimmed title validation. Add a toggleable **History** view inside `components/ai/copilot-drawer.tsx` with search filtering, *Today / Earlier this week / Older* grouping, inline rename, and delete; an expand/collapse drawer width toggle (`sm:max-w-xl` ↔ `sm:max-w-3xl`); and pathname-aware starter suggestions derived during render via `usePathname()` (zero `useEffect` + `setState`).

### 4. Progressive-Disclosure Forms & Smart Defaults
- **Decision:** Split the single-scroll walls using existing shadcn `Tabs`:
  - **Brands:** **Basics** (Name, Website, Primary Contact Name/Title/Email, Status, Reply Status, Notes) | **Profile & Billing** (Industry, Sub-Niche, Region, Instagram, LinkedIn, Email Template, Billing Address).
  - **Creators:** **Basics** (Display Name, Platform, Profile URL, Categories, Status, Contact Email, Followers, Typical Payout) | **Metrics & Media** (Average Views, Engagement Rate, CPM, Estimated Cost, Typical Profit Margin, Media Kit URL, Email Template, Notes) | **Legal & Shipping** (Legal Name, Country, Shipping Address).
  - **Deals:** **Essentials** (Campaign, Creator, Deal Name auto-suggested as `"Campaign × Creator"` when blank, Brand Price, Creator Payout, live Margin + Margin % summary, Workflow & Shortlist status) | **Terms** (Deliverables, Timelines, Payment Terms, Usage Rights, Exclusivity, Revision Policy) | **Invoicing** (Invoice Number, Status, Due Date, Paid Date, File Upload).
  - Add quick copy buttons for contact emails (Brands/Creators) and active portal links (Campaigns).

### 5. Extensible, Reliable Outreach Template Engine (`convex/lib/emailTemplates.ts` + `workspaces`)
- **Decision:**
  - Parse optional fallback syntax `{{variable.path | "Fallback text"}}` (single or double quotes) using strict regex and `Object.hasOwn` lookups on plain objects — never `eval`, never prototype chain traversal, never raw HTML execution.
  - Expand allowlisted variables: `workspace.name`, `sender.name`, `sender.signature`, `campaign.portalUrl`, `deal.timelines`, `deal.paymentTerms`, `creator.mediaKitUrl`, plus dynamic `agency.<key>` lookups strictly validated against `workspaces.customVariables` (`^[a-z][a-z0-9_]{0,31}$`).
  - Return `{ subject, body, unknownPlaceholders, emptyVariables, ready }` from `renderEmailTemplate` so empty variables without fallbacks surface visibly before copying or sending.
  - Store optional `emailSignature` and `customVariables` (capped at 20 entries) on `workspaces`, editable in Settings → Workspace and quick-linked from Templates.
  - Add one-click **Starter playbooks** (*Brand Cold Pitch*, *Shortlist Portal Ready*, *Creator Invite*, *Follow-up Check-in*) and a **"Use template" Compose Outreach Dialog** supporting 1–25 recipients, per-recipient preview and readiness badges (green/amber), batch draft save (`aiDrafts.createBatch`), direct send via connected inbox (explicit confirmation), and automatic `lastInteractionAt` / `replyStatus: "contacted"` updates.

## Risks / Trade-offs

- **[Risk] `useSearchParams()` inside `NavMain` breaking static prerendering** → Isolate search-param reading in a child subcomponent wrapped with `<Suspense fallback={...}>` so `npx next build` stays green.
- **[Risk] Custom variable keys introducing injection or prototype pollution** → Enforce `^[a-z][a-z0-9_]{0,31}$` validation and `Object.hasOwn` lookups on `Object.create(null)` maps.
- **[Risk] Hidden validation errors on inactive form tabs** → Keep required fields on Tab 1 and show explicit inline error/toast feedback redirecting to the relevant tab if validation fails.
- **[Risk] Accidental batch sends from "Use template"** → Default action is saving drafts for review (`aiDrafts.createBatch`, max 25 recipients); direct sending requires an active inbox, valid recipient email, and explicit confirmation.

## Migration Plan

All schema additions (`workspaces.emailSignature`, `workspaces.customVariables`) are optional and backward-compatible. No data backfill is required.
