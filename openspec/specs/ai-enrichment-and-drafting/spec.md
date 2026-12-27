# ai-enrichment-and-drafting Specification

## Purpose
TBD - created by archiving change crm-judge-ready-features. Update Purpose after archive.
## Requirements
### Requirement: Firecrawl-powered CRM enrichment with review-and-apply
The system SHALL provide actions to research a Brand or Creator using Firecrawl (`FIRECRAWL_API_KEY` optional in env config) and return structured field suggestions with source URLs. The system SHALL NOT overwrite CRM records automatically; users MUST review and select fields to apply.

#### Scenario: Reviewing and applying suggested fields
- **WHEN** a user triggers "Enrich with AI" on a brand or creator and selects a subset of suggested fields to apply
- **THEN** only the selected fields are saved to the record via the workspace-scoped update mutation

#### Scenario: Firecrawl not configured
- **WHEN** a user triggers enrichment while `FIRECRAWL_API_KEY` is unset
- **THEN** the system returns a clear configuration notice without crashing or modifying the record

### Requirement: Persisted AI email drafts for later sending
The system SHALL store generated outreach and follow-up email drafts in an `aiDrafts` table linked to the workspace and optional brand, creator, campaign, and email template, supporting editing, copying, `mailto:` handoff, archiving, and optional sending via Composio.

#### Scenario: Generating and saving an email draft
- **WHEN** a user requests an AI email draft for a brand or creator (with optional campaign/template/research notes)
- **THEN** the system saves the generated `subject`, `body`, `recipientEmail`, and `sources` as an `aiDrafts` record with status `draft`

#### Scenario: Graceful fallback without LLM key
- **WHEN** a user requests an email draft while `AI_API_KEY` is unset
- **THEN** the system generates a deterministic draft by rendering the selected or default email template with the record's CRM context and saves it as a `draft`

#### Scenario: Marking a draft sent via Composio or manually
- **WHEN** a user sends a draft via a connected Composio Gmail/Outlook inbox (or explicitly marks it sent)
- **THEN** the system updates the draft status to `sent` and records `sentAt`

