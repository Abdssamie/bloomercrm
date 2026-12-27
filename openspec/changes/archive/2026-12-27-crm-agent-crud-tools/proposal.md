## Why

Bloomshine Copilot currently exposes read tools across every CRM table plus `saveEmailDraft` and `createTask`, but has zero create/update/delete tools for brands, creators, campaigns, deals, contracts, email templates, or existing tasks and drafts. When an operator reports a real business event in chat (for example, securing a new brand campaign or asking to update brands, campaigns, and deals), the assistant can only save a note to memory and apologize instead of updating the CRM.

## What Changes

- **Full workspace-scoped CRUD tools for CRM entities in `convex/crmAgentTools.ts`:**
  - **Brands:** `createBrand`, `updateBrand`, `deleteBrand`
  - **Creators:** `createCreator`, `updateCreator`, `deleteCreator`
  - **Campaigns:** `createCampaign`, `updateCampaign`, `deleteCampaign`
  - **Deals:** `createDeal`, `updateDeal`, `deleteDeal` (server-recomputed `agencyMargin`, automatic `invoicePaidAt` when marked `paid`, cascading cleanup of linked contracts, invoice/contract storage files, and task unlinking on delete)
  - **Contracts:** `createContract`, `updateContract`, `transitionContractStatus` (enforcing draft -> sent -> signed / terminal transitions and `canAdvanceDealWorkflow` rather than raw status patching), `deleteContract` (with storage blob cleanup)
  - **Tasks:** `updateTask`, `deleteTask` (alongside existing `createTask`)
  - **Email Templates:** `createEmailTemplate`, `updateEmailTemplate`, `deleteEmailTemplate` (with brand/creator reference unlinking)
  - **Email Drafts:** `updateEmailDraft`, `archiveEmailDraft`, `deleteEmailDraft` (alongside existing `saveEmailDraft`; never auto-sends email)
- **Domain parity & integrity safeguards:**
  - Reuse shared helpers (`omitUndefined`, `applyClearFields`, `computeAgencyMargin`, `canAdvanceDealWorkflow`, `slugify`) and enforce the same tenant, foreign-key, conflict, workflow, and storage cleanup rules as the public CRM mutations.
  - Require explicit `confirm: true` on all `delete*` tools and instruct Copilot to confirm destructive deletions (including cascade impact) before executing unless the user unambiguously requested deleting that exact record.
  - Allow partial updates with optional `clearFields` so Copilot can update or clear fields without overwriting unrelated data.
- **Agent instructions & step budget (`convex/crmAgent.ts`):**
  - Update `SYSTEM_INSTRUCTIONS` so Copilot acts directly on create/update requests (looking up IDs first, chaining multi-entity creates such as brand -> campaign -> deal cleanly, reporting exact changes made) instead of only saving to workspace memory.
  - Raise `stopWhen` from `stepCountIs(8)` to `stepCountIs(12)` so multi-record workflows (lookup + create/update + summary) complete reliably in a single turn.
- **Readable Copilot tool traces (`components/ai/copilot-drawer.tsx`):**
  - Add plain-English `TOOL_LABELS` for every new create, update, status transition, archive, and delete tool, and update starter suggestions/empty-state copy to reflect real CRM updates.

## Capabilities

### New Capabilities
- `crm-agent-crud-tools`: Full workspace-isolated create, update, status-transition, and confirmed-delete tools for Bloomshine Copilot spanning brands, creators, campaigns, deals, contracts, tasks, email templates, and email drafts, with full domain-rule parity and readable UI trace labels.

### Modified Capabilities
<!-- No archived openspec/specs/ entries exist yet. -->

## Impact

- **Backend:**
  - `convex/crmAgentTools.ts`: Add workspace-scoped `internalMutation` helpers and `createTool` definitions for all missing CRM CRUD and lifecycle transition operations.
  - `convex/crmAgent.ts`: Update `SYSTEM_INSTRUCTIONS` and `stopWhen: stepCountIs(12)`.
  - Optional light helper reuse if shared mutation logic is extracted into `convex/lib/` (keeping existing public mutations behavior-identical).
- **Frontend:**
  - `components/ai/copilot-drawer.tsx`: Add `TOOL_LABELS` and concise summary formatting for create/update/transition/delete tool results.
- **No schema changes or new dependencies.** Existing Convex tables, validators, WorkOS auth, and UI routes remain unchanged and reactively update live as soon as Copilot mutates records.
