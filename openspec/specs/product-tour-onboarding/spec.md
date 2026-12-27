# product-tour-onboarding Specification

## Purpose
TBD - created by archiving change demo-sandbox-and-product-tour. Update Purpose after archive.
## Requirements
### Requirement: Interactive React Joyride product tour
The system SHALL provide a step-by-step onboarding tour built with `react-joyride` v3 (`^3.2.0`) targeting stable `data-tour` attributes across core workspace landmarks (workspace switcher, navigation, command search, overview KPIs, campaigns/portal, deals Kanban, templates/drafts, and tour replay trigger).

#### Scenario: User starts the product tour
- **WHEN** a user clicks "Start product tour" on the empty Overview Quick Start panel or the header tour button
- **THEN** Joyride highlights each core workflow landmark sequentially with concise, emoji-free guidance

### Requirement: Theme-consistent custom tooltip and SSR safety
The system SHALL render the Joyride tour using a custom tooltip styled with Tailwind v4 OKLCH theme variables supporting both light and dark modes, mounted client-side via `useSyncExternalStore`, with zero `setState` calls inside `useEffect`.

#### Scenario: Rendering in light and dark modes without hydration warnings
- **WHEN** the page loads on SSR and hydrates in either light or dark theme
- **THEN** no hydration errors occur and the tooltip displays step count, title, description, Skip, Back, and Next/Finish actions matching the active theme

### Requirement: Persisted completion state and anytime replay
The system SHALL persist tour completion in `localStorage` via `useSyncExternalStore`, handle skip and finish callbacks cleanly without forcing the tour open on returning visits, and allow users to replay the tour anytime from `SiteHeader`.

#### Scenario: User finishes or skips and replays later
- **WHEN** a user skips or completes the tour and later reloads the page
- **THEN** the tour stays closed on reload and can be relaunched on demand from the header replay button

