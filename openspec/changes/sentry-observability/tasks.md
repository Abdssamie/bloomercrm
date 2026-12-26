## 1. Package & Environment Setup

- [ ] 1.1 Install `@sentry/nextjs` via `pnpm`.
- [ ] 1.2 Add optional `SENTRY_DSN: v.optional(v.string())` to `convex/convex.config.ts` and add names-only Sentry entries (`NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`) to `.env.example`.

## 2. Next.js 16 Instrumentation & Scrubbing

- [ ] 2.1 Create shared URL/PII scrubbing helper `lib/sentry-scrub.ts` redacting `token`, `code`, and `state` query parameters, authorization headers, and cookies.
- [ ] 2.2 Create `instrumentation-client.ts` (exporting `onRouterTransitionStart = Sentry.captureRouterTransitionStart`), `sentry.server.config.ts`, and `instrumentation.ts` (`register` + `onRequestError = Sentry.captureRequestError`), guarded cleanly when DSN is unset.
- [ ] 2.3 Wrap `next.config.ts` with `withSentryConfig` from `@sentry/nextjs/config`, keeping local builds green and silent when `SENTRY_AUTH_TOKEN` is absent.
- [ ] 2.4 Create `app/global-error.tsx` capturing unhandled render errors via `Sentry.captureException` and rendering a clean OKLCH recovery card (no `setState` in `useEffect`, no API-key or server copy).
- [ ] 2.5 Sync non-PII `workspaceId` tag to Sentry context on workspace switch in `components/workspace-context.tsx` without attaching personal email addresses.

## 3. Convex Backend Exception Helper

- [ ] 3.1 Create `convex/lib/sentry.ts` (`captureConvexException`) sending structured Sentry Envelope payloads when `SENTRY_DSN` is set, with a 3-second timeout and silent no-op when unset or unreachable.
- [ ] 3.2 Wire `captureConvexException` into external integration error paths in `convex/aiAgent.ts` and `convex/composio.ts`.

## 4. Verification & Build Break Log

- [ ] 4.1 Run `npx convex codegen && pnpm typecheck && pnpm lint && npx next build` and confirm zero errors or warnings.
- [ ] 4.2 Verify `lib/sentry-scrub.ts` redacts `/portal/demo?token=secret` and `/callback?code=abc&state=xyz`, and verify UI copy contains zero references to Sentry DSN, API keys, or server internals.
- [ ] 4.3 Update `hackathon.md` from checked-in evidence (adding `sentry` to `Partner stack` and `Partner evidence` once implemented) and pass the redaction scan.
