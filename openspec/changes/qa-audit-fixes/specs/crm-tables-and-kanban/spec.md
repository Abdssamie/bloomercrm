## ADDED Requirements

### Requirement: Desktop CRM tables fit within `1440×900` without clipping primary columns or actions
On a `1440×900` desktop viewport with the sidebar expanded, the `/brands`, `/deals` (List view), and `/contracts` tables SHALL display all visible columns and row actions cleanly without clipping `Actions` or hiding `Edit`/`Delete` off-screen behind a horizontal scrollbar. Secondary row actions SHALL be consolidated inside a compact `DropdownMenu` triggered by a `MoreHorizontal` button.

#### Scenario: Brands table row actions at `1440×900`
- **WHEN** a user views `/brands` at `1440×900` with the sidebar expanded and populated contacts
- **THEN** the `Actions` header and buttons (including `Edit` and the `...` menu containing `Copy email`, `Research & enrich`, `Draft email`, and `Delete`) are completely visible without horizontal scrolling

#### Scenario: Deals List view at `1440×900`
- **WHEN** a user views `/deals` in List view at `1440×900` with the sidebar expanded
- **THEN** the `Invoice` status badge and `Actions` column (`Edit` and `...` menu with `Preview invoice` and `Delete`) are fully visible without horizontal clipping

#### Scenario: Contracts single-row actions at `1440×900`
- **WHEN** a user views `/contracts` with a contract in `Draft` status
- **THEN** the `Actions` cell displays only the primary next workflow button (`Mark sent`), the `Preview` icon, and a `...` menu containing `Mark signed`, `Decline`, `Void`, `Edit`, and `Delete`, keeping row actions on one horizontal line instead of wrapping across 3 stacked rows

### Requirement: Deals Kanban columns render at full contrast when column reordering is locked
The `Deals` Kanban board SHALL render columns, card titles, metadata, amounts, and badges at full opacity (`100%`) in both light and dark modes when column drag-reordering is locked. Column widths SHALL be sized so more workflow stages fit within `1440×900` without unnecessarily truncating card content.

#### Scenario: Deals Kanban light and dark mode contrast
- **WHEN** a user switches `/deals` to Kanban view in either light or dark mode
- **THEN** no column or card container receives `opacity-50` dimming from locked column sorting, matching the crisp visual contrast of the `Tasks` Kanban board

### Requirement: Tasks List view toolbar keeps primary CTA aligned top-right at `1440×900`
In `/tasks` List view on `1440×900`, the filter controls and `+ New task` button SHALL stay aligned cleanly on a single row with `+ New task` pinned to the right edge rather than wrapping onto a second left-aligned row.

#### Scenario: Switching Tasks to List view
- **WHEN** a user toggles `/tasks` from Kanban view to List view at `1440×900`
- **THEN** the `All statuses` filter appears alongside the other filters and `+ New task` remains pinned on the right end of the toolbar row

### Requirement: Summary rows on Overview and Campaign Detail link directly to their destinations
`Recent Deals` and `Upcoming Tasks` rows on `/` and `Linked Deals` deal titles on `/campaigns/[id]` SHALL navigate directly to `/deals` or `/tasks` respectively (with clear hover states) instead of acting as static non-interactive text rows.

#### Scenario: Clicking a recent deal or upcoming task on Overview
- **WHEN** a user clicks a row in `Recent Deals` or `Upcoming Tasks` on `/`
- **THEN** the browser navigates to `/deals` or `/tasks` respectively

#### Scenario: Clicking a linked deal on Campaign Detail
- **WHEN** a user clicks a deal title inside `Linked Deals` on `/campaigns/[id]`
- **THEN** the browser navigates to `/deals`
