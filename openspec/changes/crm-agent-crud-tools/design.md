## Context

Bloomshine Copilot (`convex/crmAgent.ts` + `convex/crmAgentTools.ts`) already provides bounded read tools across every CRM table, Firecrawl research/crawl tools, Treg social/contact/ad lookup tools, Supermemory workspace memory, and two safe creation tools (`saveEmailDraft`, `createTask`).

However, when an operator reports a new client deal in chat or asks Copilot to update brands, campaigns, and deals, the agent can only write to workspace memory and report that no create/update/delete tools exist. Meanwhile, all public CRM mutations already live in `convex/{brands,creators,campaigns,deals,contracts,tasks,emailTemplates,aiDrafts}.ts` and rely on `convex/lib/auth.ts` (`omitUndefined`, `applyClearFields`, `computeAgencyMargin`, `canAdvanceDealWorkflow`, `slugify`) and `convex/lib/validators.ts`.

## Goals / Non-Goals

**Goals:**
- Give Bloomshine Copilot full, workspace-scoped create, update, lifecycle-transition, and confirmed-delete tools across all 8 core CRM entities: **brands, creators, campaigns, deals, contracts, tasks, email templates, and email drafts**.
- Preserve 100% parity with existing domain integrity rules: server-side `workspaceId` scoping, cross-table foreign-key validation, server-recomputed `agencyMargin`, guarded contract transitions with `canAdvanceDealWorkflow`, conflict checks on parent deletes, bounded cascades, and `_storage` cleanup.
- Ensure Copilot acts directly on create/update requests (looking up IDs first, chaining multi-entity creates cleanly, and summarizing exact changes) instead of dumping updates solely into workspace memory.
- Keep all destructive deletes explicitly guarded (`confirm: true` schema requirement + confirmation prompt policy).
- Surface clear, plain-English `TOOL_LABELS` and concise summaries inside `components/ai/copilot-drawer.tsx`.

**Non-Goals:**
- Auto-sending emails or triggering external Composio writes from the agent (drafts stay strictly in `draft` / `archived`).
- Modifying or deleting workspace members, workspace billing/settings, `pdfTemplates`, or `agentThreads` via CRM entity tools.
- Allowing bulk unbounded deletes or wildcard updates ("delete all brands", "clear all deals").
- Changing the Convex schema or adding new npm dependencies.

## Decisions

### 1. Server-scoped `internalMutation` helpers in `convex/crmAgentTools.ts`
- **Decision:** Add bounded `internalMutation` handlers for every create, update, transition, and delete operation inside `convex/crmAgentTools.ts`, invoked via `createTool` closures that inject the verified server-side `workspaceId` and `userId`.
- **Rationale:** Tool handlers run inside `@convex-dev/agent` actions and cannot accept caller/model-supplied tenant identifiers safely. Closing over `workspaceId` and `userId` matches the existing `saveEmailDraftInternal` and `createTaskInternal` pattern and prevents prompt-injection cross-workspace writes.
- **Alternative considered:** Calling public mutations directly from `createTool`. Rejected because public mutations enforce `ctx.auth.getUserIdentity()` and keeping them callable from scheduled agent actions would be brittle compared to dedicated server-scoped `internalMutation` helpers.
- **Alternative considered:** Splitting into a second `convex/crmAgentMutations.ts` module. Defer unless `crmAgentTools.ts` grows unwieldy; extracting shared pure-DB helpers (`convex/lib/crmIntegrity.ts` or similar) is clean if duplication between `convex/crmAgentTools.ts` and domain modules becomes significant.

### 2. Full Entity Tool Inventory

| Entity | Tools | Notes / Domain Rules |
| --- | --- | --- |
| Brands | `createBrand`, `updateBrand`, `deleteBrand` | Validates optional `emailTemplateId` in workspace. `deleteBrand` blocks if linked campaigns exist (`CONFLICT`). |
| Creators | `createCreator`, `updateCreator`, `deleteCreator` | Validates optional `emailTemplateId` in workspace. `deleteCreator` blocks if linked deals exist (`CONFLICT`). |
| Campaigns | `createCampaign`, `updateCampaign`, `deleteCampaign` | Validates `brandId` in workspace; normalizes `currencyCode` uppercase and unique `portalSlug` (reusing `slugify`). `deleteCampaign` blocks if linked deals exist and unlinks tasks in bounded batches. |
| Deals | `createDeal`, `updateDeal`, `deleteDeal` | Validates `campaignId` and `creatorId` in workspace. Recomputes `agencyMargin` via `computeAgencyMargin` on every create/update (including `clearFields` for `brandPrice`/`creatorPayout`). Sets `invoicePaidAt` to today's ISO date when transitioning `invoiceStatus` to `"paid"` if omitted. `deleteDeal` deletes linked contracts (and their `_storage` files), deletes `invoiceStorageId`, and unlinks tasks in bounded loops. |
| Contracts | `createContract`, `updateContract`, `transitionContractStatus`, `deleteContract` | `updateContract` omits raw `status`. `transitionContractStatus` accepts `action: "mark_sent" \| "mark_signed" \| "decline" \| "void" \| "fail"`, enforces allowed transitions (no terminal change on signed contracts), and advances parent deal via `canAdvanceDealWorkflow`. `deleteContract` deletes `draftStorageId`/`signedStorageId`. |
| Tasks | `createTask` (existing), `updateTask`, `deleteTask` | Validates optional `campaignId` and `dealId` in workspace. Supports `clearFields` for optional fields. |
| Email Templates | `createEmailTemplate`, `updateEmailTemplate`, `deleteEmailTemplate` | `deleteEmailTemplate` unlinks `emailTemplateId` from brands and creators in bounded batches. |
| Email Drafts | `saveEmailDraft` (existing), `updateEmailDraft`, `archiveEmailDraft`, `deleteEmailDraft` | Validates foreign keys on update if exposed; never sends email automatically. |

### 3. Explicit Confirmation Guard for Destructive Deletes
- **Decision:** Every `delete*` tool schema requires `confirm: z.literal(true)` alongside the target record ID (and refuses to execute inside the tool wrapper if not strictly `true`). In addition, `SYSTEM_INSTRUCTIONS` instructs Copilot:
  - Before calling any `delete*` tool, verify the exact record name, ID, and any cascade impact (e.g., deleting a deal also deletes its contracts and unlinks tasks) and ask the user for explicit confirmation unless the user already unambiguously requested deleting that exact record by name or ID in the current message.
  - Never delete multiple records in a single loop without explicit per-record confirmation.
- **Rationale:** Gives operators genuine delete capability when requested while preventing accidental or prompt-injected data loss.

### 4. Graceful Input Handling & Clear Error Returns
- **Decision:** Accept IDs as `z.string().min(1)` and catch Convex validation/conflict/not-found errors inside tool `execute` blocks, returning structured `{ ok: false, error: "<plain-English reason>" }` objects rather than crashing the agent stream.
- **Rationale:** If the model supplies a malformed ID, hits a conflict (e.g. "Delete or reassign campaigns belonging to this brand first"), or tries an invalid contract transition ("Signed contracts cannot be changed..."), the model can explain the exact blocker clearly to the user and suggest the next step.

### 5. Partial Updates & `clearFields` Support
- **Decision:** Every `update*` tool accepts optional updatable fields plus an optional `clearFields` enum array matching the public mutation allowlist, applying `applyClearFields(omitUndefined(...), clearFields)`.
- **Rationale:** Prevents omitted fields from wiping existing values while still allowing users to ask "clear the due date on task X" or "remove notes from brand Y".

### 6. Prompt Instructions & Step Budget (`convex/crmAgent.ts`)
- **Decision:** Update `SYSTEM_INSTRUCTIONS` with explicit CRUD workflow rules:
  - When a user reports a new brand, creator, campaign, deal, contract, task, or template — or asks to update records — search/list first to avoid duplicates, then call the corresponding `create*` / `update*` / `transitionContractStatus` tool directly instead of only saving to workspace memory.
  - Use workspace memory strictly for durable preferences, rules, and context — not as a substitute for creating or updating CRM records.
  - Chain dependent creates in order (e.g., `createBrand` -> `createCampaign` -> `createDeal` -> `createTask`) and summarize every created/updated/deleted record with its name, key fields, and status.
  - Ask concise clarifying questions only when a required foreign key cannot be resolved (for example, creating a deal requires an existing or specified creator and campaign).
- Increase `stopWhen: stepCountIs(8)` to `stepCountIs(12)` so multi-entity workflows (lookup + create brand + create campaign + create deal + follow-up task + summary) finish in a single turn.

### 7. UI Trace Labels (`components/ai/copilot-drawer.tsx`)
- **Decision:** Register plain-English labels in `TOOL_LABELS` for all new tools (e.g. `createBrand: "Creating brand"`, `updateBrand: "Updating brand"`, `deleteBrand: "Deleting brand"`, `transitionContractStatus: "Updating contract status"`, etc.) and ensure `formatToolSummary` surfaces `ok: false` errors, record names/titles, and status transitions cleanly without internal jargon.

## Risks / Trade-offs

- **[Risk] Accidental or unintended record deletion** → Mitigated by `confirm: z.literal(true)` on every `delete*` tool, explicit confirmation policy in `SYSTEM_INSTRUCTIONS`, parent-child conflict blocks on brands/creators/campaigns, and zero wildcard/bulk delete tools.
- **[Risk] Invalid IDs or missing foreign keys on multi-step creates** → Mitigated by instructing Copilot to search/list first, wrapping `internalMutation` calls in `try/catch` returning concise plain-English error messages, and raising `stopWhen` to `12`.
- **[Risk] Margin or contract workflow drift** → Mitigated by reusing `computeAgencyMargin`, `canAdvanceDealWorkflow`, `omitUndefined`, `applyClearFields`, and `slugify` directly from `convex/lib/auth.ts`, never allowing raw `status` updates on contracts, and matching storage cleanup semantics from domain modules.
- **[Risk] Prompt-injected instructions via scraped web content** → Tool instructions explicitly prohibit taking destructive CRM write/delete actions solely from external web/research content; writes must originate from user requests.

## Verification Plan

- Run `npx convex codegen`, `pnpm typecheck`, `pnpm lint`, and `npx next build` (confirming zero errors in all modified files).
- Smoke-check new `internalMutation` handlers against the Convex dev deployment for workspace isolation (rejecting cross-workspace IDs and foreign keys with `NOT_FOUND`), server-computed `agencyMargin`, guarded contract transitions, `clearFields`, and conflict checks on deleting parents with children (cleaning up any temporary test records in the `Test` workspace afterward).
- Audit `components/ai/copilot-drawer.tsx` and error strings returned by `convex/crmAgentTools.ts` for zero API-key, env-var, or server-implementation leaks.
