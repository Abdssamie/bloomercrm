## Why

Bloomshine Revenue Ops now spans multi-tenant CRM CRUD, public unauthenticated Brand Shortlist Portals (`/portal/[slug]`), Firecrawl/Treg web enrichment, Composio OAuth inboxes, and upcoming Gemini AI Copilot streaming — but currently lacks centralized error tracking, unhandled render crash recovery, and performance/action observability across Next.js and Convex. Adding Sentry provides end-to-end issue capture, tracing, and clean error boundaries without cluttering the product UI.

## What Changes

- **Next.js 16 + Turbopack Sentry Instrumentation (`@sentry/nextjs`):**
  - Wrap `next.config.ts` with `withSentryConfig` from `@sentry/nextjs/config` (optional source-map upload only when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are set; silent outside CI).
  - Add `instrumentation-client.ts` (client SDK init with `onRouterTransitionStart = Sentry.captureRouterTransitionStart`, tracing, and optional `NEXT_PUBLIC_SENTRY_DSN` guard so it cleanly no-ops when unset).
  - Add `sentry.server.config.ts` and `instrumentation.ts` (server SDK init + `export const onRequestError = Sentry.captureRequestError`).
  - Add App Router `app/global-error.tsx` (and route-level `app/error.tsx` if helpful) capturing React render exceptions via `Sentry.captureException` with a calm, theme-consistent recovery screen (OKLCH tokens, zero API-key/server jargon).
  - Set non-PII workspace context tag (`workspaceId`, route) inside `WorkspaceProvider` / error boundaries without capturing raw email addresses, tokens, or secrets (`sendDefaultPii: false`, `beforeSend` scrubbing portal `?token=` query params).
- **Convex Backend Error Reporting (`convex/lib/sentry.ts`):**
  - Declare optional `SENTRY_DSN: v.optional(v.string())` in `convex/convex.config.ts` (and names-only entries in `.env.example`).
  - Add a lightweight zero-dependency Sentry Envelope HTTP helper (`convex/lib/sentry.ts`) for Convex actions (Firecrawl/Treg enrichment, Composio email sending, AI agent actions) that reports structured exceptions with tags (`workspaceId`, `action`, `partner`) when `SENTRY_DSN` is set and safely no-ops when unset.

## Capabilities

### New Capabilities
- `sentry-observability`: Next.js 16 App Router client/server Sentry instrumentation, PII/token-scrubbed global error boundaries, and optional Convex action error reporting via Sentry envelopes.

### Modified Capabilities
<!-- No existing openspec/specs/ entries exist yet. -->

## Impact

- **Dependency (`pnpm`):** `@sentry/nextjs`.
- **Next.js files:** `next.config.ts`, `instrumentation-client.ts`, `instrumentation.ts`, `sentry.server.config.ts`, `app/global-error.tsx`, `components/workspace-context.tsx` (non-PII tag syncing).
- **Convex files:** `convex/convex.config.ts`, `convex/lib/sentry.ts`, integration hooks in `convex/aiAgent.ts` and `convex/composio.ts`.
- **Config/Docs:** `.env.example` (names-only), `hackathon.md` (adding `sentry` to `Partner stack` and `Partner evidence` once implemented).
