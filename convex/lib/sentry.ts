import { env } from "../_generated/server";

const SENTRY_TIMEOUT_MS = 3_000;
const REDACTED_VALUE = "[Filtered]";
const INLINE_PARAM_REGEX = /([?&])(token|code|state)=([^&#\s"']+)/gi;

export interface ParsedSentryDsn {
  dsn: string;
  publicKey: string;
  envelopeUrl: string;
}

export interface ConvexSentryContext {
  action: string;
  partner?: string;
  workspaceId?: string;
  level?: "fatal" | "error" | "warning" | "info";
  tags?: Record<string, string>;
  extra?: Record<string, string | number | boolean | null>;
}

function scrubSensitiveText(text: string): string {
  return text.replace(INLINE_PARAM_REGEX, (_, prefix: string, key: string) => {
    return `${prefix}${key}=${REDACTED_VALUE}`;
  });
}

export function parseSentryDsn(rawDsn: string): ParsedSentryDsn | null {
  const trimmed = rawDsn.trim();
  if (!trimmed) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  const publicKey = parsed.username.trim();
  if (!publicKey) {
    return null;
  }
  const pathSegments = parsed.pathname.split("/").filter(Boolean);
  const projectId = pathSegments.pop();
  if (!projectId || !/^\d+$/.test(projectId)) {
    return null;
  }
  const prefix = pathSegments.length > 0 ? `/${pathSegments.join("/")}` : "";
  const envelopeUrl = `${parsed.protocol}//${parsed.host}${prefix}/api/${projectId}/envelope/`;
  return {
    dsn: trimmed,
    publicKey,
    envelopeUrl,
  };
}

function normalizeException(error: unknown): { type: string; value: string } {
  if (error instanceof Error) {
    return {
      type: error.name || "Error",
      value: scrubSensitiveText(error.message || "Unknown error").slice(0, 1_000),
    };
  }
  if (typeof error === "string") {
    return {
      type: "Error",
      value: scrubSensitiveText(error).slice(0, 1_000),
    };
  }
  try {
    return {
      type: "Error",
      value: scrubSensitiveText(JSON.stringify(error)).slice(0, 1_000),
    };
  } catch {
    return {
      type: "Error",
      value: "Unknown error",
    };
  }
}

export async function captureConvexException(
  error: unknown,
  context: ConvexSentryContext,
): Promise<boolean> {
  try {
    const rawDsn = env.SENTRY_DSN;
    if (!rawDsn) {
      return false;
    }
    const parsed = parseSentryDsn(rawDsn);
    if (!parsed) {
      return false;
    }

    const eventId = crypto.randomUUID().replaceAll("-", "");
    const sentAt = new Date().toISOString();
    const exception = normalizeException(error);

    const tags: Record<string, string> = {
      runtime: "convex",
      action: context.action,
      ...(context.tags ?? {}),
    };
    if (context.partner) {
      tags.partner = context.partner;
    }
    if (context.workspaceId) {
      tags.workspaceId = context.workspaceId;
    }

    const eventPayload: Record<string, unknown> = {
      event_id: eventId,
      timestamp: Date.now() / 1_000,
      level: context.level ?? "error",
      platform: "javascript",
      logger: "convex",
      exception: {
        values: [exception],
      },
      tags,
    };

    if (context.extra) {
      eventPayload.extra = context.extra;
    }

    const envelope = [
      JSON.stringify({
        event_id: eventId,
        sent_at: sentAt,
        dsn: parsed.dsn,
      }),
      JSON.stringify({ type: "event" }),
      JSON.stringify(eventPayload),
    ].join("\n");

    const response = await fetch(parsed.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=convex-envelope/1.0`,
      },
      body: envelope,
      signal: AbortSignal.timeout(SENTRY_TIMEOUT_MS),
    });

    return response.ok;
  } catch {
    // Telemetry must never disrupt primary Convex actions.
    return false;
  }
}
