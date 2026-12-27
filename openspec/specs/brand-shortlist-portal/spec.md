# brand-shortlist-portal Specification

## Purpose
TBD - created by archiving change crm-judge-ready-features. Update Purpose after archive.
## Requirements
### Requirement: Shareable portal link control
The system SHALL allow workspace members to enable, disable, copy, and rotate a Brand Shortlist Portal link for any campaign using its `portalSlug` and a high-entropy `portalToken`.

#### Scenario: Enable and rotate portal link
- **WHEN** a workspace member enables the shortlist portal on a campaign without a `portalToken`
- **THEN** the system generates a `portalToken`, persists `portalEnabled: true`, and exposes a shareable `/portal/<slug>?token=<token>` URL

#### Scenario: Disabled or rotated link fails closed
- **WHEN** an unauthenticated visitor opens `/portal/<slug>?token=<oldToken>` after the portal is disabled or rotated
- **THEN** the system rejects access and does not return campaign or deal data

### Requirement: Safe public portal projection
The system SHALL serve `/portal/[slug]` without requiring authentication when `portalEnabled` is true and the provided `token` matches, and SHALL omit internal agency economics (`creatorPayout`, `agencyMargin`, internal notes, private contact emails, shipping addresses, and invoice storage IDs) from the response.

#### Scenario: Brand views shortlisted creators
- **WHEN** a brand client visits a valid `/portal/<slug>?token=<token>` URL
- **THEN** the system displays campaign metadata and each deal's creator profile metrics, deliverables, `brandPrice`, `shortlistStatus`, and `brandFeedback`, without exposing `creatorPayout` or `agencyMargin`

### Requirement: Real-time shortlist decision submission
The system SHALL allow a brand client on a valid portal link to approve or reject a shortlisted deal with optional feedback, updating Convex in real time so open agency views reflect the change immediately.

#### Scenario: Brand approves a creator
- **WHEN** a brand client clicks "Approve" on a shortlisted deal and submits optional feedback
- **THEN** the system sets `shortlistStatus` to `brand_approved`, persists `brandFeedback`, and updates open `/campaigns/[id]` and `/deals` views in real time

#### Scenario: Brand rejects a creator
- **WHEN** a brand client clicks "Reject" on a shortlisted deal with feedback
- **THEN** the system sets `shortlistStatus` to `rejected`, persists `brandFeedback`, and excludes that deal from projected active margin rollups

