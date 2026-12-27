# email-template-studio Specification

## Purpose
TBD - created by archiving change crm-judge-ready-features. Update Purpose after archive.
## Requirements
### Requirement: Split-pane email template editor with merge variables
The system SHALL provide a split-pane email template editor in `/templates` with clickable allowlisted merge-variable chips (`{{brand.name}}`, `{{creator.displayName}}`, `{{campaign.title}}`, `{{deal.deliverablesSummary}}`, `{{totals.brandPrice}}`, `{{today}}`, etc.) that insert into the focused subject or body field.

#### Scenario: Inserting a merge variable chip
- **WHEN** a user clicks a merge-variable chip while editing an email template
- **THEN** the chip token is inserted into the active subject or body field and immediately reflected in the live preview

### Requirement: Safe merge-variable rendering and validation
The system SHALL render email template previews using `Object.hasOwn` property lookups and surface warnings for any unknown `{{...}}` placeholders without executing untrusted markup or prototype properties.

#### Scenario: Unknown placeholder warning
- **WHEN** a template contains an unknown placeholder such as `{{constructor}}` or `{{brand.secret}}`
- **THEN** the editor displays a warning listing the unknown placeholder and renders it safely without accessing prototype properties

### Requirement: Sample and live record preview toggle
The system SHALL allow previewing an email template against built-in sample data or against a real Brand, Creator, or Campaign from the active workspace.

#### Scenario: Previewing with a real record
- **WHEN** a user selects a brand or creator in the preview context selector
- **THEN** the live preview pane updates subject and body with that record's actual values

