# deal-pipeline-and-search Specification

## Purpose
TBD - created by archiving change crm-judge-ready-features. Update Purpose after archive.
## Requirements
### Requirement: Deal Pipeline Kanban view
The system SHALL provide a Kanban / List view toggle on `/deals` reusing `components/reui/kanban.tsx` and `components/reui/frame.tsx` grouped by `dealWorkflowStatus`, displaying deal name, campaign/creator context, `brandPrice`, server-computed `agencyMargin`, shortlist status, and invoice status on each card.

#### Scenario: Dragging a deal across workflow columns
- **WHEN** a user drags a deal card from one workflow column to another
- **THEN** the system calls `deals.updateWorkflowStatus`, persists the new status, and rolls back with an error toast if the mutation fails

### Requirement: Live cross-entity `⌘K` search
The system SHALL extend `⌘K` command search to execute workspace-scoped full-text searches against `brands`, `creators`, and `campaigns` using existing Convex search indexes alongside static page navigation.

#### Scenario: Searching for a brand, creator, or campaign
- **WHEN** a user types at least 2 characters into `⌘K`
- **THEN** the system displays grouped matching brands, creators, and campaigns and navigates to the corresponding view or `/campaigns/[id]` on selection

