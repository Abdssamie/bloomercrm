# product-copy-and-shell-ux Specification

## Purpose
TBD - created by archiving change product-ux-and-outreach-polish. Update Purpose after archive.
## Requirements
### Requirement: Customer-facing product copy without tech-stack leaks
The system SHALL present commercial, agency-focused UI copy across `components/` and `app/` without mentioning internal technologies, vendors, or protocols (`WorkOS`, `AuthKit`, `Convex`, `Composio`, `Firecrawl`, `Supermemory`, `Treg`, `Gemini`, `OAuth`, or raw `mailto:`).

#### Scenario: Auditing visible labels across workspace screens
- **WHEN** a user navigates through Overview, Brands, Creators, Campaigns, Deals, Contracts, Tasks, Templates, Connected Inboxes, Settings, Copilot, and Auth Error pages
- **THEN** all labels, descriptions, tooltips, and error notices use plain product wording (such as "Sign in", "Account ID", "Connect Gmail", "Enrich profile", "Web research sources", and "Open in mail app")

### Requirement: Icon-rail collapsible sidebar with tooltips
The system SHALL configure `AppSidebar` with `collapsible="icon"` so collapsing the sidebar preserves a compact icon rail with native hover tooltips instead of hiding all navigation icons, and keeps `WorkspaceSwitcher` and `NavUser` aligned cleanly in both expanded and collapsed modes.

#### Scenario: Collapsing the desktop sidebar
- **WHEN** a user clicks the sidebar collapse trigger on desktop
- **THEN** the sidebar collapses to an icon rail showing navigation icons, workspace mark, and account avatar with hover tooltips

### Requirement: Query-aware navigation active state
The system SHALL distinguish query-parameterized navigation routes inside `NavMain` (wrapped safely in `<Suspense>`) so `/templates?tab=drafts` highlights **Email Drafts** without highlighting **Templates**.

#### Scenario: Navigating to Email Drafts
- **WHEN** the active URL is `/templates?tab=drafts`
- **THEN** **Email Drafts** displays as active in the sidebar and **Templates** does not

