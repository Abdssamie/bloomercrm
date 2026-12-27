# streamlined-crm-forms Specification

## Purpose
TBD - created by archiving change product-ux-and-outreach-polish. Update Purpose after archive.
## Requirements
### Requirement: Progressive-disclosure tabbed CRM forms
The system SHALL organize Brand, Creator, and Deal creation/edit sheets into focused tabs (`Basics` / `Profile & Billing` for Brands; `Basics` / `Metrics & Media` / `Legal & Shipping` for Creators; `Essentials` / `Terms` / `Invoicing` for Deals) with all required fields placed on the first tab.

#### Scenario: Creating a Brand, Creator, or Deal quickly
- **WHEN** a user opens the New Brand, New Creator, or New Deal sheet
- **THEN** only essential fields appear on the default tab, while secondary metrics, addresses, terms, and invoicing remain cleanly accessible in additional tabs

### Requirement: Smart deal defaults and live margin percentage
The system SHALL auto-suggest a Deal name (`"<Campaign> × <Creator>"`) when the user has not typed a custom name, pre-fill creator typical payout and campaign currency when selected on creation, and display both estimated agency margin and margin percentage live.

#### Scenario: Selecting campaign and creator on a new deal
- **WHEN** a user chooses a campaign and creator while creating a deal and enters a brand price
- **THEN** the form suggests a readable deal name, adopts the campaign currency and creator's typical payout (when blank), and displays live margin amount and percentage

### Requirement: Table quality-of-life copy shortcuts
The system SHALL offer one-click copy actions for contact emails on Brands and Creators rows and for active Brand Shortlist Portal links on Campaigns rows.

#### Scenario: Copying a portal link from the Campaigns table
- **WHEN** a user clicks the copy-link action on a campaign with an enabled Brand Shortlist Portal
- **THEN** the full shareable portal URL is copied to the clipboard with confirmation toast feedback

