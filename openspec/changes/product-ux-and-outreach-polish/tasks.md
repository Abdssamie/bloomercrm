## 1. Product Copy Cleanup & Icon-Rail Sidebar UX

- [x] 1.1 Remove all user-facing tech-stack, vendor, and protocol references (`WorkOS AuthKit`, `WorkOS User ID`, `WorkOS Organization ID`, `Synced with Convex`, `Composio`, `Firecrawl`, `mailto:`) across `components/` and `app/auth-error/page.tsx`, replacing them with clean customer-facing wording.
- [x] 1.2 Switch `AppSidebar` in `components/layouts/base-layout.tsx` to `collapsible="icon"` and refine `components/workspace-switcher.tsx` and `components/nav-user.tsx` so collapsed mode shows a crisp icon rail with hover tooltips.
- [x] 1.3 Fix query-aware active states in `components/nav-main.tsx` (isolating `useSearchParams()` inside `<Suspense>`) so `/templates?tab=drafts` highlights **Email Drafts** distinctly from **Templates**.

## 2. AI Copilot Chat History & Drawer QoL

- [x] 2.1 Add workspace- and owner-authorized `renameThread` mutation in `convex/crmAgent.ts`.
- [x] 2.2 Upgrade `components/ai/copilot-drawer.tsx` with a toggleable searchable **History** view (grouped by *Today / Earlier this week / Older*, inline rename, delete), expandable drawer width toggle (`sm:max-w-xl` ↔ `sm:max-w-3xl`), and pathname-aware starter suggestions via `usePathname()`.

## 3. Streamlined CRM Forms & Quick QoL

- [x] 3.1 Refactor `BrandFormSheetContent` in `components/brands/brands-view.tsx` into 2 clean tabs (**Basics**, **Profile & Billing**) and add a quick copy-email row action.
- [x] 3.2 Refactor `CreatorFormSheetContent` in `components/creators/creators-view.tsx` into 3 clean tabs (**Basics**, **Metrics & Media**, **Legal & Shipping**) and add a quick copy-email row action.
- [x] 3.3 Refactor `DealFormSheetContent` in `components/deals/deals-view.tsx` into 3 clean tabs (**Essentials**, **Terms**, **Invoicing**) with auto-suggested deal name (`"<Campaign> × <Creator>"`), pre-filled payout/currency, and live margin + margin % display; add a quick copy-portal-link row action on enabled campaigns in `components/campaigns/campaigns-view.tsx`.

## 4. Extensible, Outreach-Ready Email Templates

- [x] 4.1 Update `convex/schema.ts` and `convex/workspaces.ts` to store optional `emailSignature` and `customVariables` (`Array<{ key, label, value }>`, max 20, key regex `^[a-z][a-z0-9_]{0,31}$`) on `workspaces`, plus `aiDrafts.createBatch` and `lastInteractionAt` / `replyStatus: "contacted"` updates when outreach is sent.
- [x] 4.2 Upgrade `convex/lib/emailTemplates.ts` with fallback merge syntax (`{{var | "fallback"}}`), expanded agency variables (`workspace.name`, `sender.name`, `sender.signature`, `campaign.portalUrl`, `deal.timelines`, `deal.paymentTerms`, `creator.mediaKitUrl`, `agency.<key>`), and structured pre-flight readiness output (`emptyVariables`, `unknownPlaceholders`, `ready`).
- [x] 4.3 Add Workspace Outreach Settings (Email Signature + Custom Variables editor) in `components/settings/settings-view.tsx` and update `components/templates/email-templates-tab.tsx` with expanded chips, empty-variable warnings, and one-click Starter Playbook Templates (*Brand Cold Pitch*, *Shortlist Portal Ready*, *Creator Invite*, *Follow-up Check-in*).
- [x] 4.4 Build `components/templates/compose-outreach-dialog.tsx` ("Use template" single/batch outreach composer with 1–25 recipients, per-recipient preview, green/amber readiness checks, batch save to Drafts, and direct send via connected inbox) and wire it into `components/templates/email-templates-tab.tsx`.

## 5. Verification & Documentation

- [x] 5.1 Run `npx convex codegen && pnpm typecheck && pnpm lint && npx next build` and confirm zero errors or warnings.
- [x] 5.2 Run a grep audit over `components/` and `app/` confirming zero user-visible references to `WorkOS`, `AuthKit`, `Convex`, `Composio`, `Firecrawl`, `Supermemory`, `Treg`, `Gemini`, `OAuth`, or raw `mailto:`.
- [x] 5.3 Smoke-check icon-rail sidebar collapse, Copilot History search/rename, tabbed forms + smart defaults, and fallback/custom-variable template rendering + Compose Outreach pre-flight validation; update `hackathon.md` if applicable.
