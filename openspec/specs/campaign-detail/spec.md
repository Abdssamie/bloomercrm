# campaign-detail Specification

## Purpose
TBD - created by archiving change crm-judge-ready-features. Update Purpose after archive.
## Requirements
### Requirement: Campaign detail route with server-computed rollups
The system SHALL provide a workspace-scoped `/campaigns/[id]` detail view backed by `campaigns.getDetail` displaying `totalBudget`, committed `brandPrice`, remaining budget, budget utilization, projected `agencyMargin`, paid `agencyMargin`, overdue invoice total, and shortlist status counts.

#### Scenario: Viewing a campaign with linked deals
- **WHEN** a workspace member opens `/campaigns/[id]` for a campaign in their active workspace
- **THEN** the system displays server-computed budget and margin rollups alongside linked deals, linked tasks, and portal link controls

#### Scenario: Cross-workspace access denied
- **WHEN** a user requests `campaigns.getDetail` for a campaign belonging to another workspace
- **THEN** the system denies access with an authorization error

### Requirement: Inline campaign relationship navigation
The system SHALL allow navigating from `/campaigns` rows and `⌘K` search results directly to `/campaigns/[id]`, and viewing/updating linked deals' shortlist or workflow status directly from the campaign detail view.

#### Scenario: Navigating from campaigns table
- **WHEN** a user clicks a campaign title on `/campaigns`
- **THEN** the application navigates to `/campaigns/[id]`

