# ai-copilot-drawer Specification

## Purpose
TBD - created by archiving change crm-ai-agent-copilot. Update Purpose after archive.
## Requirements
### Requirement: Right slide-over Copilot drawer across workspace pages
The system SHALL provide a right-side sliding Copilot drawer wired into `SiteHeader` (accessible via a header button and `⌘J` / `Ctrl+J` shortcut) across all authenticated dashboard routes so users can consult the AI Agent without leaving their current CRM view.

#### Scenario: Opening the Copilot drawer from any route
- **WHEN** a signed-in user clicks the Copilot trigger in the header or presses `⌘J` while viewing Campaigns, Deals, Brands, or Creators
- **THEN** a right-side drawer slides open showing the active thread, thread switcher, and prompt composer while preserving the underlying page

### Requirement: Official shadcn AI Elements UI patterns and live streaming
The system SHALL compose the Copilot drawer using shadcn AI Elements Radix patterns (`Message`, `MessageScroller`, `Bubble`, `Trace`, `InputGroup`, and starter `Suggestion` chips) connected to `@convex-dev/agent/react` (`useUIMessages`) for real-time websocket streaming and collapsible tool-call step traces.

#### Scenario: Streaming reply with collapsible tool trace
- **WHEN** the user clicks a starter suggestion chip or submits a custom prompt
- **THEN** the drawer streams the assistant response smoothly inside `MessageScroller` and displays tool-call activity inside collapsible `Trace` items

### Requirement: Product-clean UI copy without internal config details
The system SHALL NOT display API key names, environment variable names, CLI commands, or server implementation terminology anywhere in the Copilot drawer or related error notices.

#### Scenario: Error or unavailable external integration
- **WHEN** an external research or AI action fails or is temporarily unavailable
- **THEN** the drawer displays a concise, user-friendly message without mentioning environment variables, API keys, or backend internals

