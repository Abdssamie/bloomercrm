## Why

While Bloomshine Revenue Ops now has a full multi-tenant CRM backend, live Brand Shortlist Portals, and an AI Copilot, several UX and product-polish gaps make it feel like a developer prototype rather than a commercial agency platform: internal tech-stack names leak across UI copy, collapsing the sidebar hides all navigation icons, AI Copilot conversation history is buried in a tiny dropdown, entity creation sheets dump 16–20 fields in a single scroll, and email templates lack fallback values, workspace signatures/custom variables, pre-flight checks, and a direct "Use template" outreach workflow.

## What Changes

- **Commercial Product Copy & Icon-Rail Sidebar UX:**
  - Remove all visible tech-stack, vendor, and protocol jargon from frontend UI (`WorkOS AuthKit`, `WorkOS User ID`, `WorkOS Organization ID`, `Synced with Convex`, `Composio OAuth`, `Firecrawl`, `mailto:`), replacing with clean customer-facing wording (`Sign in`, `Account ID`, `Organization ID`, `Account connected`, `Connect Gmail/Outlook`, `Enrich profile`, `Web research sources`, `Open in mail app`).
  - Switch `AppSidebar` in `components/layouts/base-layout.tsx` from `collapsible="offcanvas"` to `collapsible="icon"`, refine `WorkspaceSwitcher` and `NavUser` for the 3rem icon rail, and fix `NavMain` active-state highlighting for query-param links (`/templates?tab=drafts` vs `/templates`).
- **AI Copilot Chat History & Drawer QoL:**
  - Add `renameThread` mutation in `convex/crmAgent.ts` (workspace & owner gated).
  - Upgrade `components/ai/copilot-drawer.tsx` with a dedicated toggleable **History** view (client-side search, grouped *Today / Earlier this week / Older* dates, inline rename, delete), drawer width expand/collapse toggle (`sm:max-w-xl` ↔ `sm:max-w-3xl`), and route-aware starter suggestions tailored to the current page (`/campaigns/[id]`, `/deals`, `/brands`, `/creators`).
- **Streamlined CRM Forms & Quick QoL Actions:**
  - Refactor Brand (`brands-view.tsx`), Creator (`creators-view.tsx`), and Deal (`deals-view.tsx`) sheets from single-scroll walls into clean tabbed / progressive-disclosure sections (**Essentials** vs **More details / Terms / Invoicing / Address**).
  - Add smart defaults (auto-suggested Deal name `"Campaign × Creator"`, pre-filled creator typical payout and campaign currency, live margin + margin % indicator) and table QoL shortcuts (quick copy email & quick copy portal link).
- **Extensible, Outreach-Ready Email Templates:**
  - Upgrade `convex/lib/emailTemplates.ts` to support safe fallback syntax (`{{brand.contactName | "there"}}`), expanded agency variables (`{{campaign.portalUrl}}`, `{{workspace.name}}`, `{{sender.name}}`, `{{sender.signature}}`, `{{deal.timelines}}`, `{{deal.paymentTerms}}`, `{{creator.mediaKitUrl}}`), custom workspace variables (`{{agency.<key>}}`), and structured pre-flight reliability diagnostics (`emptyVariables`, `unknownPlaceholders`, `ready`).
  - Add optional `emailSignature` and `customVariables` (`Array<{ key, label, value }>`) on `workspaces` in `convex/schema.ts` and `convex/workspaces.ts`, editable in Settings → Workspace and quick-linked from Templates.
  - Add one-click Starter Playbook Templates (*Brand Cold Pitch*, *Shortlist Portal Ready*, *Creator Invite*, *Follow-up Check-in*) and a **"Use template" Compose Outreach Dialog** (`components/templates/compose-outreach-dialog.tsx`) supporting single or multi-recipient selection, per-recipient live preview with green/amber readiness checks, batch saving to `aiDrafts`, direct send via connected inbox, and automatic `lastInteractionAt` / `replyStatus: "contacted"` updates.

## Capabilities

### New Capabilities
- `product-copy-and-shell-ux`: Customer-facing product copy with zero tech-stack leaks, icon-rail collapsible sidebar (`collapsible="icon"`), and accurate query-aware navigation active states.
- `copilot-chat-history-and-qol`: Searchable, date-grouped Copilot conversation history with inline rename, expandable drawer width, and route-aware starter prompts.
- `streamlined-crm-forms`: Progressive-disclosure tabbed/sectioned Brand, Creator, and Deal forms with smart defaults, live margin percentage feedback, and table QoL shortcuts.
- `extensible-outreach-templates`: Fallback merge syntax (`{{var | "fallback"}}`), workspace email signature and custom `{{agency.*}}` variables, `{{campaign.portalUrl}}` and sender variables, starter playbooks, pre-flight reliability checks, and a single/batch "Use template" outreach composer.

### Modified Capabilities
<!-- No existing openspec/specs/ entries exist yet; all changes are additive or UI/UX refinements over existing modules. -->

## Impact

- **Dependencies:** Zero new npm dependencies required (reuses existing shadcn/ui, ReUI, Tailwind v4, and Convex primitives).
- **Convex backend:** `convex/schema.ts` (optional `emailSignature` and `customVariables` on `workspaces`), `convex/workspaces.ts` (`update` outreach settings), `convex/lib/emailTemplates.ts`, `convex/crmAgent.ts` (`renameThread`), `convex/aiDrafts.ts` (batch draft creation + optional `lastInteractionAt`/`replyStatus` sync on outreach).
- **Next.js UI:** `components/layouts/base-layout.tsx`, `components/nav-main.tsx`, `components/nav-user.tsx`, `components/workspace-switcher.tsx`, `components/ai/copilot-drawer.tsx`, `components/brands/brands-view.tsx`, `components/creators/creators-view.tsx`, `components/deals/deals-view.tsx`, `components/campaigns/campaigns-view.tsx`, `components/templates/email-templates-tab.tsx`, `components/templates/ai-drafts-tab.tsx`, `components/templates/connected-inboxes-tab.tsx`, new `components/templates/compose-outreach-dialog.tsx`, `components/settings/settings-view.tsx`, `components/crm/empty-state.tsx`, `components/tasks/tasks-view.tsx`, `components/contracts/contracts-view.tsx`, `app/auth-error/page.tsx`.
