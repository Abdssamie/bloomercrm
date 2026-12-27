## Context

Bloomshine Revenue Ops runs on Next.js 16.5.3 (Turbopack, App Router, `proxy.ts`), React 19, TypeScript (strict), Tailwind v4 (OKLCH theme), Convex (`^1.51.2`), WorkOS AuthKit, Composio, and Firecrawl (`@firecrawl/firecrawl-convex`). It also serves public, unauthenticated token-gated Brand Shortlist Portals at `/portal/[slug]?token=...`.

There is currently no centralized error reporting, global React crash recovery boundary, or action-level exception telemetry.

## Goals / Non-Goals

**Goals:**
- Capture client and server Next.js 16 errors and router/request traces with `@sentry/nextjs`.
- Scrub PII, auth headers, OAuth `code`/`state` params, and Brand Shortlist Portal `?token=...` query parameters before events leave the app (`sendDefaultPii: false`).
- Provide a clean, OKLCH-styled `app/global-error.tsx` recovery screen with zero API-key, env-var, or server jargon.
- Add lightweight, zero-dependency Sentry Envelope exception reporting (`convex/lib/sentry.ts`) for Convex actions.
- Keep builds and local development completely green when `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, or `SENTRY_AUTH_TOKEN` are unset.

**Non-Goals:**
- Enabling Session Replay over private CRM tables or Brand Shortlist Portal tokens.
- Adding a floating User Feedback widget to the dashboard UI.
- Blocking local or CI builds when `SENTRY_AUTH_TOKEN` is absent.
- Adding `sentry.edge.config.ts` (Next.js 16 `proxy.ts` runs on the Node runtime by default, not Edge `middleware.ts`).

## Decisions

### 1. Next.js 16 + Turbopack Setup
- **Decision:** Wrap `next.config.ts` with `withSentryConfig` from `@sentry/nextjs/config`, configure `instrumentation-client.ts` (exporting `onRouterTransitionStart = Sentry.captureRouterTransitionStart`), `sentry.server.config.ts`, and `instrumentation.ts` (`register` + `onRequestError = Sentry.captureRequestError`).
- **Rationale:** Matches Sentry's official Next.js 15+/Turbopack manual setup and avoids deprecated `sentry.client.config.ts` patterns.

### 2. Privacy & Portal Token Scrubbing (`lib/sentry-scrub.ts`)
- **Decision:** Keep `sendDefaultPii: false` and pass a shared URL/header sanitizer into `beforeSend` and `beforeBreadcrumb` that redacts `?token=...` on `/portal/*` URLs, WorkOS callback `code`/`state` parameters, `Authorization` headers, and cookies.
- **Rationale:** Shareable Brand Shortlist Portal URLs carry bearer tokens in query parameters; scrubbing prevents accidental token exposure inside Sentry issues or breadcrumbs.

### 3. Safe Optional Activation
- **Decision:** Guard `Sentry.init(...)` with `enabled: Boolean(dsn)` (`NEXT_PUBLIC_SENTRY_DSN` on client; `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN` on server). Only enable source map upload in `withSentryConfig` when `SENTRY_AUTH_TOKEN` is present, with `silent: !process.env.CI`.
- **Rationale:** Keeps local dev, forks, and preview builds working out of the box without failing on missing Sentry credentials.

### 4. App Router Crash Boundary (`app/global-error.tsx`)
- **Decision:** Capture unhandled React render errors via `Sentry.captureException(error)` inside `useEffect` (synchronizing with the external Sentry SDK, with no `setState` calls in `useEffect`), and render a calm OKLCH-styled recovery card with a "Try again" (`reset()`) action and "Return to overview" link.
- **Rationale:** Gives users a clean recovery experience without exposing stack traces, env var names, or internal implementation copy.

### 5. Convex Action Error Reporting (`convex/lib/sentry.ts`)
- **Decision:** Build a small pure-TS DSN parser and Sentry Envelope `fetch` helper (`captureConvexException(error, context)`) gated by optional `env.SENTRY_DSN` (`AbortSignal.timeout(3_000)`), catching and swallowing telemetry network errors so reporting never blocks or breaks the primary action. Wire it into external-integration catch paths in `convex/aiAgent.ts` and `convex/composio.ts`.
- **Alternative considered:** Importing `@sentry/node` in Convex actions. Rejected because Convex's default V8 action runtime cannot load Node-only Sentry SDK integrations.

## Risks / Trade-offs

- **[Risk] Portal token or WorkOS OAuth code leaking in Sentry URLs** → Scrub `token`, `code`, and `state` query parameters in `beforeSend` and `beforeBreadcrumb`.
- **[Risk] Build failing without `SENTRY_AUTH_TOKEN`** → Gate source map uploads behind `SENTRY_AUTH_TOKEN` presence and set `silent: !process.env.CI`.
- **[Risk] Next.js 16 Turbopack + `@sentry/nextjs` compatibility** → Follow `@sentry/nextjs/config` + `instrumentation-client.ts` setup and verify with `npx next build`.
- **[Risk] Telemetry latency or failures breaking Convex actions** → Enforce a 3s timeout and swallow internal reporting errors inside `captureConvexException`.

## Migration Plan

All changes are additive configuration, error-boundary, and helper modules. Zero database schema changes or data migrations are required.
