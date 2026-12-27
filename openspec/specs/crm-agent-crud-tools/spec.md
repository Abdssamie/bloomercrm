# crm-agent-crud-tools Specification

## Purpose
TBD - created by archiving change crm-agent-crud-tools. Update Purpose after archive.
## Requirements
### Requirement: Workspace-scoped CRM create and update tools across core entities
The system SHALL provide Bloomshine Copilot with workspace-scoped `create*` and `update*` tools (backed by `internalMutation` helpers closing over verified server-side `workspaceId` and `userId`) for brands, creators, campaigns, deals, contracts, tasks (adding `updateTask` alongside existing `createTask`), email templates, and email drafts (adding `updateEmailDraft` and `archiveEmailDraft` alongside existing `saveEmailDraft`). Every mutation SHALL verify that the target record and every supplied cross-table foreign key belong to the active workspace, apply partial updates using `omitUndefined` and optional `clearFields`, and reject empty required titles/names.

#### Scenario: Operator asks Copilot to update brands, campaigns, and deals
- **WHEN** an authenticated user tells Copilot to create or update a brand, campaign, and deal (for example, marking a brand as `active_client`, creating a campaign, and logging a deal)
- **THEN** Copilot looks up existing records first to avoid duplicates, invokes the matching `create*` and `update*` tools scoped to the active workspace, and confirms the exact fields updated instead of reporting missing write tools or saving only to workspace memory

#### Scenario: Cross-workspace record or foreign key rejected
- **WHEN** a tool invocation references a record ID or linked `brandId`, `creatorId`, `campaignId`, `dealId`, or `emailTemplateId` belonging to a different workspace
- **THEN** the `internalMutation` rejects the operation with a `NOT_FOUND` error and returns a plain-English error object without modifying any records

#### Scenario: Partial update preserves omitted fields and clears requested fields
- **WHEN** an `update*` tool is called with a subset of fields and optional `clearFields`
- **THEN** omitted fields retain their existing values and only keys explicitly listed in `clearFields` are cleared

### Requirement: Server-owned margin calculations and guarded contract lifecycle transitions
The system SHALL recompute `agencyMargin` server-side via `computeAgencyMargin` whenever `createDeal` or `updateDeal` runs (including when `brandPrice` or `creatorPayout` is cleared), and SHALL auto-populate `invoicePaidAt` when a deal's `invoiceStatus` transitions to `paid` without an explicit paid date. The system SHALL NOT accept raw `status` in `updateContract`; contract lifecycle changes SHALL route through `transitionContractStatus` (`mark_sent`, `mark_signed`, `decline`, `void`, `fail`), enforcing valid transitions and advancing the parent deal via `canAdvanceDealWorkflow` without regressing deals further along.

#### Scenario: Deal margin recomputed on create and update
- **WHEN** Copilot creates or updates a deal with `brandPrice: 2500` and `creatorPayout: 1500`
- **THEN** the system persists `agencyMargin: 1000` computed server-side

#### Scenario: Marking a contract signed advances deal workflow safely
- **WHEN** Copilot invokes `transitionContractStatus` with `action: "mark_signed"` on a draft or sent contract whose deal is at `drafting`
- **THEN** the contract transitions to `signed` with `signedAt` populated and the linked deal advances to `contract_signed`

#### Scenario: Mutating a signed contract to terminal status is blocked
- **WHEN** Copilot invokes `transitionContractStatus` with `decline`, `void`, or `fail` on a contract already in `signed` status
- **THEN** the mutation rejects the transition with a `CONFLICT` error and returns a plain-English error message without altering the contract

### Requirement: Confirmed delete tools with conflict checks, cascades, and storage cleanup
The system SHALL provide explicit `delete*` tools for brands, creators, campaigns, deals, contracts, tasks, email templates, and email drafts. Every `delete*` tool SHALL require `confirm: true` in its input schema and enforce the same conflict, cascade, and storage-cleanup rules as the public CRM mutations:
- `deleteBrand` blocks if linked campaigns exist
- `deleteCreator` blocks if linked deals exist
- `deleteCampaign` blocks if linked deals exist and unlinks tasks
- `deleteDeal` removes linked contracts (and their `_storage` files), deletes `invoiceStorageId`, and unlinks tasks
- `deleteContract` deletes `draftStorageId` and `signedStorageId`
- `deleteEmailTemplate` unlinks `emailTemplateId` from brands and creators

Copilot SHALL confirm destructive deletions (naming the record and any cascade effects) before calling a `delete*` tool unless the user explicitly requested deleting that exact record by name or ID in the current message.

#### Scenario: Delete rejected when confirmation flag is absent
- **WHEN** a `delete*` tool is invoked without `confirm: true`
- **THEN** the tool refuses to delete the record and leaves workspace data unchanged

#### Scenario: Parent delete blocked when dependent records exist
- **WHEN** Copilot calls `deleteBrand` on a brand that still has linked campaigns
- **THEN** the mutation fails with a `CONFLICT` error explaining that linked campaigns must be deleted or reassigned first

#### Scenario: Deleting a deal cleans up contracts, files, and task links
- **WHEN** Copilot executes a confirmed `deleteDeal`
- **THEN** linked contracts and their stored files plus the deal invoice file are deleted, linked tasks have `dealId` cleared, and the deal is removed

### Requirement: Action-oriented agent guidance and human-readable Copilot tool traces
The system SHALL configure Bloomshine Copilot's instructions and step budget (`stopWhen: stepCountIs(12)`) so multi-step create/update workflows execute reliably in one turn without substituting workspace memory for CRM updates, never auto-sending emails, and never applying destructive CRM changes prompted solely by external web content. The Copilot drawer (`components/ai/copilot-drawer.tsx`) SHALL map every new CRUD and transition tool to a plain-English label in `TOOL_LABELS` without exposing API keys, environment variable names, or internal backend terminology.

#### Scenario: Multi-step creation trace displays readable labels
- **WHEN** Copilot executes `createBrand`, `createCampaign`, and `createDeal` during a turn
- **THEN** the drawer displays collapsible trace entries labeled `"Creating brand"`, `"Creating campaign"`, and `"Creating deal"` with concise result summaries and zero internal implementation jargon

