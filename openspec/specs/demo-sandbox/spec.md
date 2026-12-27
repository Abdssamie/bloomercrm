# demo-sandbox Specification

## Purpose
TBD - created by archiving change demo-sandbox-and-product-tour. Update Purpose after archive.
## Requirements
### Requirement: One-click demo sandbox creation
The system SHALL allow an authenticated user to create a dedicated demo workspace (`isDemo: true`) populated with interconnected fictional agency data — including a campaign with an enabled Brand Shortlist Portal — and switch directly into that workspace.

#### Scenario: User launches demo sandbox
- **WHEN** an authenticated user clicks "Launch demo sandbox" from the empty Overview panel or Settings
- **THEN** the system creates a new workspace with `isDemo: true`, seeds brands, creators, campaigns, deals, contracts, tasks, email templates, and drafts, switches the active workspace to it, and exposes the live Brand Shortlist Portal link

### Requirement: Idempotent empty-workspace sample seeding
The system SHALL allow a workspace admin or owner to seed sample data into an empty active workspace and SHALL reject seeding if the workspace already contains CRM records.

#### Scenario: Admin seeds an empty workspace
- **WHEN** a workspace admin clicks "Load sample data" on an empty workspace
- **THEN** the system populates the workspace with the interconnected fixture dataset

#### Scenario: Seeding rejected on non-empty workspace
- **WHEN** `seedCurrentWorkspace` is invoked on a workspace that already contains brands, campaigns, or deals
- **THEN** the mutation rejects with a `CONFLICT` error and does not duplicate records

### Requirement: Safe demo workspace reset
The system SHALL allow workspace admins or owners to reset and re-seed a workspace only when `workspace.isDemo === true`, deleting attached storage blobs safely before re-seeding.

#### Scenario: Admin resets a demo workspace
- **WHEN** an admin triggers "Reset demo data" on a workspace where `isDemo === true`
- **THEN** the system clears that workspace's seeded records and storage blobs and re-seeds the fresh fixture set

#### Scenario: Reset rejected on non-demo workspace
- **WHEN** `resetDemoWorkspace` is called for a workspace where `isDemo` is not `true`
- **THEN** the mutation throws a forbidden or validation error and modifies no data

### Requirement: Fictional-only realistic fixture data
The system SHALL seed only fictional `@example.com` data with relative dates computed at seed time, server-computed `agencyMargin` via `computeAgencyMargin`, mixed shortlist/invoice/workflow statuses spanning all Kanban stages, and an enabled Brand Shortlist Portal with a high-entropy token.

#### Scenario: Seeded data populates KPIs, Kanban, and portal
- **WHEN** a demo workspace is opened immediately after creation or reset
- **THEN** Overview displays non-zero pipeline, margin, and overdue invoice KPIs, Deals Kanban shows cards across workflow columns, and the flagship campaign's `/portal/<slug>?token=<token>` link renders shortlisted creators without exposing payout or margin

