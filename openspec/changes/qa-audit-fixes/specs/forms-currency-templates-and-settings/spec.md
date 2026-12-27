## ADDED Requirements

### Requirement: Synced user email and display name appear accurately in `Members` and `NavUser`
`syncCurrentUser` SHALL populate non-empty `email`, `name`, and `avatarUrl` on the authenticated user's record using `authKit.getAuthUser(ctx)` first and optional authenticated display-metadata fallbacks only when JWT/directory fields are absent (never trusting client-supplied `userId` or role). `NavUser` SHALL fall back when `syncedUser?.email` is an empty string (`""`), and `/settings?tab=members` SHALL display the member's email address.

#### Scenario: User synced without email/name claims in JWT
- **WHEN** an authenticated user opens the workspace and visits `/settings?tab=members`
- **THEN** the `Members` table displays the user's real email address instead of a blank cell, and `NavUser` displays the user's real name and email without repeating `"Team Member"`

### Requirement: Default built-in contract preview avoids exposing agency margin
The built-in default contract preview SHALL be signer-aware: when `signerType` is `"creator"`, it displays Creator Payout without exposing Brand Price; when `signerType` is `"brand"`, it displays Brand Price without exposing Creator Payout. Both `{{totals.brandPrice}}` and `{{totals.creatorPayout}}` SHALL remain valid placeholders for custom admin-authored document templates.

#### Scenario: Previewing a creator-signed default contract
- **WHEN** a user previews a contract with `signerType: "creator"` using the built-in default template
- **THEN** the preview shows Creator Payout and omits Brand Price

#### Scenario: Previewing a brand-signed default contract
- **WHEN** a user previews a contract with `signerType: "brand"` using the built-in default template
- **THEN** the preview shows Brand Price and omits Creator Payout

### Requirement: Workspace, campaign, creator, and deal forms use controlled currency selection and dynamic labels
`Create workspace`, `New campaign`, and `Settings → Workspace` SHALL use a shared ISO currency selector component instead of free-text currency inputs. `Creators` and `Deals` form labels SHALL display the active workspace currency code dynamically rather than hardcoded `(EUR)`.

#### Scenario: Selecting currency in Create workspace or New campaign
- **WHEN** a user opens `Create workspace`, `New campaign`, or `Settings → Workspace`
- **THEN** currency is selected from a valid ISO currency dropdown (e.g., `EUR`, `USD`, `GBP`, `CAD`, `AUD`, `CHF`)

#### Scenario: Non-EUR workspace labels
- **WHEN** the active workspace uses `USD`
- **THEN** `Creators` and `Deals` forms display `(USD)` instead of hardcoded `(EUR)`

### Requirement: Empty states avoid duplicate primary CTAs and use clear phrasing
When `/contracts`, `/templates?tab=drafts`, or `/templates?tab=documents` are in their empty state, each screen SHALL display a single clear primary action set rather than repeating identical buttons in both the toolbar and empty-state card. The drafts empty state SHALL read `"No email drafts yet"` instead of `"No AI email drafts yet"`.

#### Scenario: Empty Contracts and Document templates screens
- **WHEN** a workspace has zero contracts or zero document templates
- **THEN** each primary action appears once on the page instead of duplicated in both toolbar and empty-state card

### Requirement: Form field, outreach default, portal, editor, settings, overview, and tour polish
The app SHALL satisfy the following targeted UX and visual polish requirements:
- `Draft email` dialog defaults `Include live web research` to **off** (`false`).
- `New deal` `Campaign *` select trigger truncates long campaign names cleanly before the chevron icon.
- `Creators` `Legal & Shipping` tab labels the legal/tax country field `Country of residence` so it does not duplicate Shipping address `Country`.
- `New task` marks the required `Title *` label with an asterisk.
- `PdfTemplateEditor` renders the `HTML / CSS / Notes` tab row without unintended vertical scrollbars/arrows.
- `/campaigns/[id]` displays the full absolute portal URL (origin + path + token) inside the shareable portal input once hydrated on the client.
- `BrandPortalView` renders a single crisp divider line (no double border seam) above the `Approve` / `Reject` buttons.
- `Settings → Account` capitalizes `Role: Owner` and hides `Organization ID` when unset/none; `Settings → Workspace` adds clean vertical spacing between `Slug:` and `Save changes`.
- `Settings → Connected inboxes` displays title-cased `Expired` status badges, reads `"linked to your account yet"`, and avoids duplicating a single connected account in both a card and an identical table row below.
- `Overview` dynamically scales the `Invoice Status` bar chart Y-axis to integer ticks fitting the actual maximum (`Math.max(1, maxCount)`), and removes the redundant duplicate `Overdue Invoices` count tile where `Overdue Revenue` already communicates overdue status.
- Product Tour Step 1 explicitly notes that the Demo Sandbox can be launched from `Settings → Workspace`.

#### Scenario: Draft email web research is opt-in
- **WHEN** a user opens `Draft email` for a brand or creator
- **THEN** `Include live web research` starts unchecked (`false`)

#### Scenario: Invoice Status bar chart with one deal
- **WHEN** the workspace has a single deal in `Not needed` invoice status
- **THEN** the Y-axis scales dynamically to `[0, 1]` instead of a hardcoded ceiling of `4`

#### Scenario: Shareable portal URL input on Campaign Detail
- **WHEN** a user views `/campaigns/[id]` with an enabled portal in the browser
- **THEN** the read-only URL box shows the full absolute `http(s)://...` URL ready to select and copy
