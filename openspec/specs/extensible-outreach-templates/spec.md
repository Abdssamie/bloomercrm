# extensible-outreach-templates Specification

## Purpose
TBD - created by archiving change product-ux-and-outreach-polish. Update Purpose after archive.
## Requirements
### Requirement: Safe fallback syntax and expanded extensible variables
The system SHALL extend `convex/lib/emailTemplates.ts` to support fallback syntax (`{{variable.path | "Fallback text"}}`), expanded agency variables (`workspace.name`, `sender.name`, `sender.signature`, `campaign.portalUrl`, `deal.timelines`, `deal.paymentTerms`, `creator.mediaKitUrl`), and validated workspace custom variables (`agency.<key>`), using `Object.hasOwn` lookups and plain-text rendering without prototype access.

#### Scenario: Empty CRM field uses declared fallback
- **WHEN** a template contains `Hi {{brand.contactName | "there"}}` and the brand has no `contactName`
- **THEN** the renderer outputs `Hi there` and does not flag `brand.contactName` as an unresolved blank

#### Scenario: Missing field without fallback flagged before send
- **WHEN** a template contains `{{brand.contactName}}` with no fallback and the recipient has no `contactName`
- **THEN** `renderEmailTemplate` includes `brand.contactName` in `emptyVariables` and marks `ready: false`

### Requirement: Workspace email signature and custom variables
The system SHALL allow workspace admins/owners to configure an optional `emailSignature` and up to 20 validated `customVariables` (`key` matching `^[a-z][a-z0-9_]{0,31}$`, `label`, `value`) on `workspaces`, editable in Settings → Workspace and reusable across email templates.

#### Scenario: Saving custom variable with invalid key rejected
- **WHEN** a user tries to save a custom variable key containing spaces, uppercase letters, or special characters
- **THEN** the mutation rejects with a `VALIDATION` error

### Requirement: Starter playbooks and Use template outreach composer
The system SHALL provide one-click Starter Playbook Templates (*Brand Cold Pitch*, *Shortlist Portal Ready*, *Creator Invite*, *Follow-up Check-in*) and a **"Use template"** dialog (`components/templates/compose-outreach-dialog.tsx`) supporting 1–25 recipients with per-recipient preview, green/amber readiness indicators, batch save to `aiDrafts` (`aiDrafts.createBatch`), direct send via connected inbox, and automatic `lastInteractionAt` / `replyStatus: "contacted"` updates on sent brand outreach.

#### Scenario: Batch composing drafts from a template
- **WHEN** a user selects "Use template", chooses multiple brands or creators, reviews per-recipient readiness previews, and clicks "Save drafts"
- **THEN** `aiDrafts.createBatch` creates one persisted `draft` record per recipient containing their rendered subject and body

#### Scenario: Pre-flight blocks unsafe direct send
- **WHEN** a recipient lacks an email address or has unresolved empty variables during direct outreach
- **THEN** the composer highlights the amber warning and prevents direct send until resolved

