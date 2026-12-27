# sentry-observability Specification

## Purpose
TBD - created by archiving change sentry-observability. Update Purpose after archive.
## Requirements
### Requirement: Next.js client and server error monitoring
The system SHALL initialize `@sentry/nextjs` on both the Next.js 16 client (`instrumentation-client.ts`) and server (`sentry.server.config.ts`, `instrumentation.ts` with `onRequestError = Sentry.captureRequestError`) when a Sentry DSN is configured, and SHALL cleanly no-op without build or runtime errors when DSN or source-map upload variables are unset.

#### Scenario: Sentry DSN configured
- **WHEN** `NEXT_PUBLIC_SENTRY_DSN` or `SENTRY_DSN` is set
- **THEN** Sentry captures unhandled client/server exceptions and router/request traces with non-PII `workspaceId` tags

#### Scenario: Sentry env vars unset
- **WHEN** `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, and `SENTRY_AUTH_TOKEN` are unset during local dev or `next build`
- **THEN** Sentry initialization safely disables itself and the app builds and runs without errors

### Requirement: App Router global error boundary
The system SHALL provide `app/global-error.tsx` to report unhandled React render errors via `Sentry.captureException` and display a clean recovery screen with "Try again" and "Return to overview" actions without exposing API keys, environment variables, or stack internals.

#### Scenario: Unexpected render crash
- **WHEN** an uncaught error bubbles to the App Router root boundary
- **THEN** the error is reported to Sentry and the user sees a theme-consistent recovery card with retry and navigation actions

### Requirement: Sensitive parameter and PII scrubbing
The system SHALL configure `sendDefaultPii: false` and scrub sensitive URL query parameters (`token`, `code`, `state`) and authorization/cookie headers in `beforeSend` and `beforeBreadcrumb` before transmitting events to Sentry.

#### Scenario: Error occurs on Brand Shortlist Portal or OAuth callback
- **WHEN** an exception or breadcrumb is captured on `/portal/example?token=secret` or `/callback?code=abc&state=xyz`
- **THEN** the transmitted event redacts `token`, `code`, and `state` values and omits raw user email addresses and auth headers

### Requirement: Optional Convex action exception reporting
The system SHALL provide `convex/lib/sentry.ts` (`captureConvexException`) to send structured Sentry Envelope payloads from Convex actions when `SENTRY_DSN` is configured, using a 3-second timeout and silently ignoring missing configuration or telemetry failures so primary actions are never disrupted.

#### Scenario: External integration action fails with DSN configured
- **WHEN** an external integration call fails in `convex/aiAgent.ts` or `convex/composio.ts` while `SENTRY_DSN` is set
- **THEN** `captureConvexException` sends the redacted exception with action/partner/workspace tags without throwing

#### Scenario: Telemetry unavailable or DSN unset
- **WHEN** `SENTRY_DSN` is unset or the Sentry envelope request times out
- **THEN** the helper returns cleanly without affecting the user-facing action response

