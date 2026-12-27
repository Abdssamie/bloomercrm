import * as Sentry from "@sentry/nextjs";
import { scrubSentryBreadcrumb, scrubSentryEvent } from "./lib/sentry-scrub";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
const isProduction = process.env.NODE_ENV === "production";

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: {
      request: {
        deny: [
          "authorization",
          "cookie",
          "set-cookie",
          "proxy-authorization",
          "x-api-key",
        ],
      },
      response: { deny: ["set-cookie"] },
    },
    urlQueryParams: { deny: ["token", "code", "state"] },
    genAI: { inputs: false, outputs: false },
  },
  tracesSampleRate: isProduction ? 0.1 : 1.0,
  beforeSend: (event) => scrubSentryEvent(event),
  beforeBreadcrumb: (breadcrumb) => scrubSentryBreadcrumb(breadcrumb),
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
