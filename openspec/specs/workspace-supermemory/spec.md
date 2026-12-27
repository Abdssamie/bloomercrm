# workspace-supermemory Specification

## Purpose
TBD - created by archiving change crm-ai-agent-copilot. Update Purpose after archive.
## Requirements
### Requirement: Workspace-scoped institutional memory via Supermemory
The system SHALL integrate `@supermemory/tools` (`SUPERMEMORY_API_KEY` optional in env config) scoped strictly by `namespace: workspaceId` so the agent remembers agency preferences, brand rules, creator constraints, and past decisions across separate threads within the same workspace without leaking memories across workspaces.

#### Scenario: Cross-thread memory recall within the same workspace
- **WHEN** a user tells the agent a persistent brand rule in one thread and later asks for matching creators in a new thread within the same workspace
- **THEN** the agent retrieves the saved workspace memory scoped to `workspaceId` and incorporates it into its recommendation

#### Scenario: Strict workspace namespace isolation
- **WHEN** a user queries the agent from Workspace B after saving a preference in Workspace A
- **THEN** Supermemory queries use Workspace B's namespace and do not return memories from Workspace A

### Requirement: Graceful degradation when memory is unavailable
The system SHALL continue answering CRM questions and streaming replies cleanly when `SUPERMEMORY_API_KEY` is unset or a memory lookup times out, without exposing API key names or internal configuration details in the UI.

#### Scenario: Memory timeout or missing configuration
- **WHEN** Supermemory is unset or fails to respond during a chat turn
- **THEN** the agent continues generating the reply using live CRM data and conversation history without crashing or surfacing internal errors

