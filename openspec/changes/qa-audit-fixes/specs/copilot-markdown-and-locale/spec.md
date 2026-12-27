## ADDED Requirements

### Requirement: Copilot renders assistant messages as formatted GitHub-Flavored Markdown
The AI Copilot panel SHALL render assistant responses as safe, formatted GitHub-Flavored Markdown (headings, bold/italic emphasis, ordered and unordered lists, tables, blockquotes, inline code, fenced code blocks, and external links) using `react-markdown` and `remark-gfm`, rather than exposing raw Markdown syntax characters. User messages SHALL continue rendering as plain text.

#### Scenario: Pipeline summary with headings, bold text, lists, and inline code
- **WHEN** the assistant returns a response containing `###`, `**bold**`, `- ` list items, and `` `drafting` `` inline code
- **THEN** the UI renders semantic headings, bold spans, list items, and styled code chips with zero literal `#`, `**`, or backtick tokens visible

#### Scenario: Safe external link rendering
- **WHEN** an assistant message includes an `https://` Markdown link
- **THEN** the link renders as an anchor opening in a new tab with `rel="noopener noreferrer"` and unsafe schemes (such as `javascript:`) are not rendered as executable links

### Requirement: Copilot timestamps use consistent `en-US` formatting
The AI Copilot recent chats list and history view SHALL format dates explicitly using the `en-US` locale (matching `lib/format.ts`) rather than inheriting an arbitrary browser locale such as `27. Dez.`.

#### Scenario: Non-English browser locale
- **WHEN** a user opens Copilot recent chats in a browser configured for `de-DE`
- **THEN** thread timestamps display in English format (e.g., `Dec 27`) matching the rest of the workspace

### Requirement: Copilot composer input maintains clear visual boundary
The Copilot message composer container SHALL display a clear, theme-aware border and focus ring in both light and dark modes so the input area is visually distinct from the drawer background.

#### Scenario: Idle and focused composer states
- **WHEN** the Copilot drawer is open in light or dark mode
- **THEN** the composer container shows a visible border against the drawer surface and highlights cleanly when focused
