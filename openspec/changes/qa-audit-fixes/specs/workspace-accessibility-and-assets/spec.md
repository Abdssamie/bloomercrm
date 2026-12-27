## ADDED Requirements

### Requirement: Collapsed icon-rail navigation exposes explicit accessible names
When the desktop sidebar is collapsed to icon-rail mode (`collapsible="icon"`), every navigation link in `NavMain`, the `WorkspaceSwitcher` trigger, and the `NavUser` trigger (both signed-in and signed-out states) SHALL retain an explicit `aria-label` so screen readers announce the control's full purpose.

#### Scenario: Screen reader traverses collapsed sidebar
- **WHEN** a user collapses the sidebar via `SidebarTrigger`
- **THEN** every link (`Overview` through `Settings`), the workspace switcher button, and the user menu button expose non-empty accessible names matching their visible labels

### Requirement: Tasks Kanban cards contain no nested interactive `<button>` elements
Each card in the `/tasks` Kanban view SHALL use a non-button wrapper element with a dedicated drag handle / clickable edit trigger and a sibling `DropdownMenuTrigger` button so the DOM never nests `<button>` inside `<button>`.

#### Scenario: Inspecting Tasks Kanban card DOM
- **WHEN** `/tasks` renders one or more cards in Kanban view
- **THEN** no `<button>` element is a descendant of another `<button>` element, and keyboard activation of the card `...` actions menu works independently of card drag/edit

### Requirement: All filter and inline status comboboxes have explicit accessible labels
Filter and inline status `SelectTrigger` controls in `/tasks` (`All campaigns`, `All deals`, inline List-view `Status`), `/templates` (`All audiences`), and `/templates?tab=documents` (`All kinds`) SHALL declare descriptive `aria-label` attributes.

#### Scenario: Accessibility tree check across Tasks and Templates
- **WHEN** a user inspects the accessibility snapshot of `/tasks`, `/templates`, and `/templates?tab=documents`
- **THEN** every filter and inline status combobox exposes a meaningful accessible name

### Requirement: Document preview dialog closes reliably on `Escape` and formats footer cleanly
`DocumentPreviewDialog` SHALL prevent auto-focusing inside the sandboxed `<iframe>` when opened so pressing `Escape` always dismisses the dialog. The footer SHALL arrange the print hint and action buttons cleanly on a responsive row/column layout so the hint does not wrap onto 3 narrow lines on desktop.

#### Scenario: Dismissing contract preview with keyboard
- **WHEN** a user opens a contract preview dialog and presses `Escape`
- **THEN** the dialog closes immediately without requiring a mouse click on `Close`

#### Scenario: Desktop preview footer alignment
- **WHEN** `DocumentPreviewDialog` is open at `1440×900`
- **THEN** the hint text and `Download HTML` / `Print / Save PDF` buttons align cleanly without awkward multi-line squeezing

### Requirement: Application provides a valid favicon asset with zero 404 console errors
The Next.js app SHALL serve a valid brand icon (`app/icon.svg` and/or `app/favicon.ico`) so page loads across authenticated and public routes produce zero `404 /favicon.ico` console errors.

#### Scenario: Fresh page load across routes
- **WHEN** a browser loads `/`, `/auth-error`, or `/portal/[slug]`
- **THEN** the favicon request succeeds (`200 OK`) and zero `404 (Not Found)` console errors occur for `/favicon.ico`
