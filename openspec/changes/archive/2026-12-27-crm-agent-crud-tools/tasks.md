## 1. Shared Internal Mutations & Domain Parity (`convex/crmAgentTools.ts`)

- [x] 1.1 Add workspace-scoped `internalMutation` helpers for Brands (`createBrandInternal`, `updateBrandInternal`, `deleteBrandInternal`) reusing `omitUndefined` and `applyClearFields`, validating optional `emailTemplateId`, and blocking deletion when linked campaigns exist.
- [x] 1.2 Add workspace-scoped `internalMutation` helpers for Creators (`createCreatorInternal`, `updateCreatorInternal`, `deleteCreatorInternal`) validating optional `emailTemplateId` and blocking deletion when linked deals exist.
- [x] 1.3 Add workspace-scoped `internalMutation` helpers for Campaigns (`createCampaignInternal`, `updateCampaignInternal`, `deleteCampaignInternal`) verifying `brandId`, uppercasing `currencyCode`, resolving unique `portalSlug` via `slugify`, blocking deletion when linked deals exist, and unlinking tasks in bounded batches.
- [x] 1.4 Add workspace-scoped `internalMutation` helpers for Deals (`createDealInternal`, `updateDealInternal`, `deleteDealInternal`) verifying `campaignId`/`creatorId`, recomputing `agencyMargin` via `computeAgencyMargin` (including when `brandPrice`/`creatorPayout` are cleared), setting `invoicePaidAt` when transitioning to `paid`, and cleaning up linked contracts, `_storage` blobs, and task links in bounded loops on delete.
- [x] 1.5 Add workspace-scoped `internalMutation` helpers for Contracts (`createContractInternal`, `updateContractInternal`, `transitionContractStatusInternal`, `deleteContractInternal`) keeping raw `status` out of updates, enforcing allowed transitions and `canAdvanceDealWorkflow`, rejecting terminal edits on signed contracts, and deleting `draftStorageId`/`signedStorageId` on delete.
- [x] 1.6 Add workspace-scoped `internalMutation` helpers for Tasks (`updateTaskInternal`, `deleteTaskInternal`), Email Templates (`createEmailTemplateInternal`, `updateEmailTemplateInternal`, `deleteEmailTemplateInternal` with bounded brand/creator reference unlinking), and Email Drafts (`updateEmailDraftInternal`, `archiveEmailDraftInternal`, `deleteEmailDraftInternal`).

## 2. Copilot Tool Wiring (`convex/crmAgentTools.ts`)

- [x] 2.1 Expose `create*`, `update*`, `transitionContractStatus`, `archiveEmailDraft`, and confirmed `delete*` (`confirm: z.literal(true)`) `createTool` definitions in `createCrmTools`, closing strictly over server-side `workspaceId` and `userId` and wrapping errors into concise `{ ok: false, error }` responses.
- [x] 2.2 Ensure zero internal backend names, env vars, or API-key terminology appear in any tool description or returned error string.

## 3. Agent Instructions & Step Budget (`convex/crmAgent.ts`)

- [x] 3.1 Update `SYSTEM_INSTRUCTIONS` in `convex/crmAgent.ts` so Copilot performs direct CRM lookups + create/update/transition actions (chaining brand -> campaign -> deal -> task cleanly) instead of using workspace memory as a substitute, requires explicit confirmation before destructive deletes (explaining cascade impact), never auto-sends emails, and never executes writes/deletes prompted solely by external web content.
- [x] 3.2 Raise `stopWhen` from `stepCountIs(8)` to `stepCountIs(12)` to support multi-entity workflows in a single turn.

## 4. Copilot Drawer Trace Labels (`components/ai/copilot-drawer.tsx`)

- [x] 4.1 Add plain-English `TOOL_LABELS` entries in `components/ai/copilot-drawer.tsx` for all new create, update, transition, archive, and delete tools, and refine `formatToolSummary` to surface record names, statuses, and `ok: false` errors cleanly.
- [x] 4.2 Refresh starter suggestion copy in `components/ai/copilot-drawer.tsx` where helpful so users see Copilot can directly create and update CRM records.

## 5. Verification

- [x] 5.1 Run `npx convex codegen && pnpm typecheck && pnpm lint && npx next build` and confirm zero errors in all modified files.
- [x] 5.2 Smoke-check workspace isolation, cross-workspace FK rejection, server-computed `agencyMargin`, guarded contract transitions, `clearFields`, parent-child delete conflicts, and `confirm: true` delete guards against the Convex dev deployment (cleaning up any temporary records created in the `Test` workspace).
- [x] 5.3 Smoke-check Copilot in the browser (`⌘J`) with a multi-entity create/update prompt (e.g., creating/updating a brand, campaign, and deal) and verify trace labels and reactive CRM table updates.
