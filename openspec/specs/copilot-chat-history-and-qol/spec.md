# copilot-chat-history-and-qol Specification

## Purpose
TBD - created by archiving change product-ux-and-outreach-polish. Update Purpose after archive.
## Requirements
### Requirement: Searchable date-grouped Copilot conversation history
The system SHALL provide a toggleable **History** view inside `components/ai/copilot-drawer.tsx` listing the user's workspace threads grouped by *Today*, *Earlier this week*, and *Older*, with live search filtering, delete action, and inline renaming backed by workspace- and owner-gated `crmAgent.renameThread`.

#### Scenario: Searching and renaming a past conversation
- **WHEN** a user opens Copilot History, filters by keyword, and renames a thread inline
- **THEN** `crmAgent.renameThread` persists the new title after verifying workspace membership and ownership, and the updated title appears immediately in the list

#### Scenario: Cross-user or cross-workspace rename rejected
- **WHEN** a user attempts to rename a thread owned by another user or workspace
- **THEN** the mutation rejects with a `FORBIDDEN` error and leaves the title unchanged

### Requirement: Expandable drawer width and route-aware prompts
The system SHALL allow users to toggle the Copilot drawer between standard (`sm:max-w-xl`) and expanded (`sm:max-w-3xl`) width and SHALL derive contextual starter suggestions from the active route via `usePathname()`.

#### Scenario: Opening Copilot on a campaign detail page
- **WHEN** a user opens a new Copilot conversation while viewing `/campaigns/[id]`
- **THEN** starter suggestions prioritize campaign-specific actions such as auditing budget utilization and shortlist approvals

