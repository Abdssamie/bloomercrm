# treg-social-and-lead-intelligence Specification

## Purpose
TBD - created by archiving change crm-ai-agent-copilot. Update Purpose after archive.
## Requirements
### Requirement: Cost-capped Treg HTTP client
The system SHALL provide a server-side Treg client (`convex/lib/treg.ts`) calling `POST https://treg.to/call/<id>` with `X-Treg-Token` (optional `TREG_TOKEN` env var), a per-call `X-Treg-Route-Max-Cost` ceiling (default `$0.05`), and a request timeout (`15s`). Calls SHALL NOT run inside unbounded loops over CRM tables.

#### Scenario: Treg token absent
- **WHEN** `TREG_TOKEN` is unset and a user runs enrichment or asks the agent for live social metrics
- **THEN** the system falls back gracefully (using Firecrawl/CRM data without crashing) and never displays API key names or setup commands in the UI

### Requirement: Creator social profile and brand ad intelligence
The system SHALL expose Treg routed endpoints for TikTok (`treg.tiktok.user.profile`), Instagram (`treg.instagram.user.profile`), YouTube (`treg.youtube.channel.videos`), and Meta Ad Library (`treg.meta-ads.library.advertiser`) to both the CRM AI Agent and the Brand/Creator review-and-apply enrichment flow.

#### Scenario: Enriching a creator with live social metrics
- **WHEN** `TREG_TOKEN` is set and a user enriches a TikTok, Instagram, or YouTube creator (or asks the agent to look them up)
- **THEN** the system returns structured profile metrics (such as follower counts, recent video views, bio, and external links) as reviewable suggestions or tool output without silently overwriting the CRM record

#### Scenario: Checking active Meta ads for a brand
- **WHEN** a user asks the agent what ads a prospect brand is currently running or enriches a brand with `TREG_TOKEN` configured
- **THEN** the system queries `treg.meta-ads.library.advertiser` within the spend cap and returns active ad context

### Requirement: Verified brand contact email lookup
The system SHALL check `_treg.verification.verdict` on email lookup results from `treg.people.email.find` / `treg.people.email.verify` and SHALL treat only `verdict === "valid"` as a confirmed contact email.

#### Scenario: Unverified or catch-all email returned
- **WHEN** Treg returns an email whose `_treg.verification.verdict` is not `"valid"`
- **THEN** the system does not mark the address as verified or silently save it to `brands.contactEmail`

