# crm-ai-agent Specification

## Purpose
TBD - created by archiving change crm-ai-agent-copilot. Update Purpose after archive.
## Requirements
### Requirement: Workspace-isolated persistent agent threads
The system SHALL manage AI Copilot conversations through `@convex-dev/agent` backed by an app-owned `agentThreads` table associating each `threadId` with `workspaceId` and `userId`. Every thread query, message listing, send, and delete operation SHALL verify workspace membership and thread ownership via `requireWorkspaceMember`.

#### Scenario: User creates and streams in a workspace thread
- **WHEN** an authenticated workspace member opens the Copilot drawer and sends a message
- **THEN** the system persists the user message on a thread owned by that member and workspace, schedules a Gemini (`@ai-sdk/google`) reply using `streamText` with `saveStreamDeltas: true`, and streams deltas reactively to the client

#### Scenario: Cross-workspace thread access denied
- **WHEN** a user attempts to read, message, or delete an `agentThreads` record belonging to a different workspace or user
- **THEN** the system denies access with an authorization error and returns no messages or CRM data

### Requirement: Full CRM data read tools with bounded queries
The system SHALL equip the agent with bounded, workspace-scoped tools covering all CRM entities: dashboard KPI rollups, full-text search, brands, creators, campaigns (with budget/margin/shortlist rollups), deals, contracts, tasks, email templates, and AI drafts. Tool closures SHALL use the verified server-side `workspaceId` and SHALL NOT accept a caller-supplied or model-guessed tenant identifier.

#### Scenario: Cross-entity revenue operations question
- **WHEN** a user asks which deals have overdue invoices and what the projected margin is on active campaigns
- **THEN** the agent invokes the bounded CRM tools scoped to the active workspace and responds using live workspace records

### Requirement: Firecrawl web research and safe human-in-the-loop write tools
The system SHALL expose live web research (reusing `@firecrawl/firecrawl-convex`) and safe creation tools (`saveEmailDraft` writing to `aiDrafts`, `createTask` writing to `tasks`) without auto-sending emails or silently overwriting existing CRM records.

#### Scenario: Agent drafts outreach and schedules follow-up task
- **WHEN** a user asks the agent to research a brand and prepare an outreach draft plus a follow-up task
- **THEN** the agent runs web research, saves the draft in `aiDrafts` with status `draft`, and creates the task in `tasks` so both appear immediately in the CRM UI

