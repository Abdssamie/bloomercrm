import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

export const REDACTED_VALUE = "[Filtered]";

const SENSITIVE_QUERY_PARAMS = new Set(["token", "code", "state"]);
const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "proxy-authorization",
  "x-api-key",
]);

const URL_DATA_KEYS = new Set([
  "url",
  "from",
  "to",
  "href",
  "referer",
  "referrer",
  "http.url",
]);

const INLINE_PARAM_REGEX = /([?&])(token|code|state)=([^&#\s"']+)/gi;

function isSensitiveParam(key: string): boolean {
  return SENSITIVE_QUERY_PARAMS.has(key.toLowerCase());
}

export function scrubInlineQueryParams(text: string): string {
  return text.replace(INLINE_PARAM_REGEX, (_, prefix: string, key: string) => {
    return `${prefix}${key}=${REDACTED_VALUE}`;
  });
}

export function scrubQueryString(query: string): string {
  const hadLeadingQuestion = query.startsWith("?");
  const raw = hadLeadingQuestion ? query.slice(1) : query;
  if (!raw) {
    return query;
  }

  const parts = raw.split("&");
  let changed = false;
  const scrubbed = parts.map((part) => {
    if (!part) {
      return part;
    }
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) {
      return part;
    }
    const rawKey = part.slice(0, eqIndex);
    let decodedKey = rawKey;
    try {
      decodedKey = decodeURIComponent(rawKey.replaceAll("+", " "));
    } catch {
      decodedKey = rawKey;
    }
    if (isSensitiveParam(decodedKey)) {
      changed = true;
      return `${rawKey}=${REDACTED_VALUE}`;
    }
    return part;
  });

  if (!changed) {
    return query;
  }
  return hadLeadingQuestion ? `?${scrubbed.join("&")}` : scrubbed.join("&");
}

export function scrubUrl(rawUrl: string): string {
  if (!rawUrl) {
    return rawUrl;
  }

  const hashIndex = rawUrl.indexOf("#");
  const withoutHash = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : rawUrl.slice(hashIndex);

  const queryIndex = withoutHash.indexOf("?");
  if (queryIndex === -1) {
    return rawUrl;
  }

  const base = withoutHash.slice(0, queryIndex);
  const query = withoutHash.slice(queryIndex + 1);
  const scrubbedQuery = scrubQueryString(query);
  const scrubbedHash = hash ? scrubInlineQueryParams(hash) : "";
  return `${base}?${scrubbedQuery}${scrubbedHash}`;
}

export function scrubHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (SENSITIVE_HEADERS.has(key.toLowerCase())) {
      continue;
    }
    sanitized[key] =
      key.toLowerCase() === "referer" || key.toLowerCase() === "referrer"
        ? scrubUrl(value)
        : scrubInlineQueryParams(value);
  }
  return sanitized;
}

type ScrubQueryParams =
  | string
  | Record<string, string>
  | Array<[string, string]>;

function scrubQueryField(query: ScrubQueryParams): ScrubQueryParams {
  if (!query) {
    return query;
  }
  if (typeof query === "string") {
    return scrubQueryString(query);
  }
  if (Array.isArray(query)) {
    return query.map(([key, value]): [string, string] => [
      key,
      isSensitiveParam(key) ? REDACTED_VALUE : value,
    ]);
  }
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    sanitized[key] = isSensitiveParam(key) ? REDACTED_VALUE : value;
  }
  return sanitized;
}

function scrubDataRecord(
  data: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_HEADERS.has(lowerKey) || isSensitiveParam(lowerKey)) {
      continue;
    }
    if (lowerKey === "headers" && value && typeof value === "object" && !Array.isArray(value)) {
      const headerRecord: Record<string, string> = {};
      for (const [headerKey, headerValue] of Object.entries(value)) {
        if (typeof headerValue === "string") {
          headerRecord[headerKey] = headerValue;
        }
      }
      sanitized[key] = scrubHeaders(headerRecord);
      continue;
    }
    if (typeof value === "string") {
      if (URL_DATA_KEYS.has(lowerKey)) {
        sanitized[key] = scrubUrl(value);
      } else if (lowerKey === "http.query" || lowerKey === "query_string") {
        sanitized[key] = scrubQueryString(value);
      } else {
        sanitized[key] = scrubInlineQueryParams(value);
      }
      continue;
    }
    sanitized[key] = value;
  }
  return sanitized;
}

export function scrubSentryBreadcrumb<T extends Breadcrumb>(breadcrumb: T): T {
  const next: T = { ...breadcrumb };
  if (typeof next.message === "string") {
    next.message = scrubInlineQueryParams(next.message);
  }
  if (next.data && typeof next.data === "object") {
    next.data = scrubDataRecord(next.data);
  }
  return next;
}

export function scrubSentryEvent<T extends ErrorEvent>(event: T): T {
  const next: T = { ...event };

  if (typeof next.message === "string") {
    next.message = scrubInlineQueryParams(next.message);
  }

  if (next.request) {
    const req = { ...next.request };
    if (typeof req.url === "string") {
      req.url = scrubUrl(req.url);
    }
    if (req.query_string !== undefined) {
      req.query_string = scrubQueryField(req.query_string);
    }
    if (req.headers) {
      req.headers = scrubHeaders(req.headers);
    }
    delete req.cookies;
    next.request = req;
  }

  if (next.user) {
    const user = { ...next.user };
    delete user.email;
    delete user.ip_address;
    if (typeof user.username === "string" && user.username.includes("@")) {
      delete user.username;
    }
    next.user = user;
  }

  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((exceptionValue) => ({
        ...exceptionValue,
        value:
          typeof exceptionValue.value === "string"
            ? scrubInlineQueryParams(exceptionValue.value)
            : exceptionValue.value,
      })),
    };
  }

  if (Array.isArray(next.breadcrumbs)) {
    next.breadcrumbs = next.breadcrumbs.map((breadcrumb) =>
      scrubSentryBreadcrumb(breadcrumb),
    );
  }

  return next;
}
