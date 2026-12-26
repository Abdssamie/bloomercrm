import { env } from "../_generated/server";

const TREG_BASE_URL = "https://treg.to/call";
const DEFAULT_MAX_COST_USD = 0.05;
const TREG_TIMEOUT_MS = 15_000;
const UNAVAILABLE_MESSAGE =
  "Live social and contact intelligence is currently unavailable.";

export type SocialPlatformLookup = "tiktok" | "instagram" | "youtube";

export interface TregVerificationMeta {
  verdict?: string;
  checked?: boolean;
}

export interface TregMeta {
  servedBy?: string;
  chargedMicro?: number;
  domainMatch?: boolean;
  verification?: TregVerificationMeta;
}

export interface TregCallSuccess {
  ok: true;
  output: unknown;
  raw: unknown;
  meta: TregMeta;
}

export interface TregCallFailure {
  ok: false;
  unavailable: boolean;
  reason: string;
}

export type TregCallResult = TregCallSuccess | TregCallFailure;

export interface NormalizedSocialVideo {
  title: string;
  views?: number;
  url?: string;
}

export interface NormalizedSocialProfile {
  platform: SocialPlatformLookup;
  handle: string;
  displayName?: string;
  profileUrl: string;
  bio?: string;
  followers?: number;
  following?: number;
  averageViews?: number;
  likes?: number;
  postCount?: number;
  videoCount?: number;
  verified?: boolean;
  externalUrl?: string;
  country?: string;
  recentVideos?: NormalizedSocialVideo[];
}

export interface SocialProfileLookupResult {
  ok: boolean;
  unavailable?: boolean;
  profile?: NormalizedSocialProfile;
  reason?: string;
}

export interface MetaAdSample {
  headline?: string;
  body?: string;
  startDate?: string;
  landingUrl?: string;
}

export interface BrandMetaAdsResult {
  ok: boolean;
  unavailable?: boolean;
  advertiserName?: string;
  activeAdsCount: number;
  sampleAds: MetaAdSample[];
  summary?: string;
  reason?: string;
}

export interface VerifiedBrandEmailResult {
  ok: boolean;
  unavailable?: boolean;
  email?: string;
  verified: boolean;
  verdict?: string;
  domainMatch?: boolean;
  reason?: string;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function pickString(
  obj: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | undefined {
  if (!obj) {
    return undefined;
  }
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed) {
        return trimmed;
      }
    }
  }
  return undefined;
}

function pickNumber(
  obj: Record<string, unknown> | undefined,
  keys: readonly string[],
): number | undefined {
  if (!obj) {
    return undefined;
  }
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === "string") {
      const normalized = val.trim().replaceAll(",", "");
      if (!normalized) {
        continue;
      }
      const parsed = Number(normalized);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return undefined;
}

function pickBoolean(
  obj: Record<string, unknown> | undefined,
  keys: readonly string[],
): boolean | undefined {
  if (!obj) {
    return undefined;
  }
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "boolean") {
      return val;
    }
  }
  return undefined;
}

function pickArray(
  obj: Record<string, unknown> | undefined,
  keys: readonly string[],
): unknown[] {
  if (!obj) {
    return [];
  }
  for (const key of keys) {
    const val = obj[key];
    if (Array.isArray(val)) {
      return val;
    }
  }
  return [];
}

function parseMeta(root: Record<string, unknown> | undefined): TregMeta {
  const metaRecord = asRecord(root?._treg);
  const verificationRecord = asRecord(metaRecord?.verification);
  return {
    servedBy: pickString(metaRecord, ["served_by", "servedBy"]),
    chargedMicro: pickNumber(metaRecord, ["charged_micro", "chargedMicro"]),
    domainMatch: pickBoolean(metaRecord, ["domain_match", "domainMatch"]),
    verification: verificationRecord
      ? {
          verdict: pickString(verificationRecord, ["verdict"]),
          checked: pickBoolean(verificationRecord, ["checked"]),
        }
      : undefined,
  };
}

function unwrapOutput(body: unknown): {
  output: unknown;
  raw: unknown;
  meta: TregMeta;
} {
  const record = asRecord(body);
  if (!record) {
    return { output: body, raw: body, meta: {} };
  }
  const hasOutput = Object.hasOwn(record, "output");
  const hasTregMeta = Object.hasOwn(record, "_treg");
  return {
    output: hasOutput ? record.output : record,
    raw: Object.hasOwn(record, "raw") ? record.raw : record,
    meta: hasTregMeta ? parseMeta(record) : {},
  };
}

function firstProfileRecord(output: unknown): Record<string, unknown> | undefined {
  const direct = asRecord(output);
  if (direct) {
    const nestedUser =
      asRecord(direct.user) ??
      asRecord(direct.profile) ??
      asRecord(direct.channel) ??
      asRecord(direct.data);
    return nestedUser ?? direct;
  }
  if (Array.isArray(output) && output.length > 0) {
    return asRecord(output[0]);
  }
  return undefined;
}

export function isTregConfigured(): boolean {
  return Boolean(env.TREG_TOKEN?.trim());
}

export function extractDomain(websiteOrDomain: string | undefined): string | undefined {
  if (!websiteOrDomain) {
    return undefined;
  }
  const trimmed = websiteOrDomain.trim();
  if (!trimmed) {
    return undefined;
  }
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const host = new URL(withScheme).hostname.toLowerCase();
    return host.replace(/^www\./, "") || undefined;
  } catch {
    return undefined;
  }
}

export function extractSocialHandle(
  input: string,
  platform: SocialPlatformLookup,
): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) {
    return undefined;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const segments = parsed.pathname
        .split("/")
        .map((segment) => segment.trim())
        .filter(Boolean);
      if (segments.length === 0) {
        return undefined;
      }
      if (platform === "tiktok" || platform === "youtube") {
        const atSegment = segments.find((segment) => segment.startsWith("@"));
        if (atSegment) {
          return atSegment.replace(/^@+/, "") || undefined;
        }
        if (platform === "youtube" && (segments[0] === "c" || segments[0] === "user")) {
          return segments[1]?.replace(/^@+/, "") || undefined;
        }
      }
      const first = segments[0]?.replace(/^@+/, "");
      if (
        first &&
        !["p", "reel", "reels", "stories", "explore", "watch", "shorts", "channel"].includes(
          first.toLowerCase(),
        )
      ) {
        return first;
      }
      return undefined;
    } catch {
      return undefined;
    }
  }

  const cleaned = trimmed.replace(/^@+/, "").split(/\s+/)[0] ?? "";
  return /^[a-zA-Z0-9._-]{2,64}$/.test(cleaned) ? cleaned : undefined;
}

export async function callTreg(
  endpointId: string,
  body: Record<string, unknown>,
  options?: {
    maxCostUsd?: number;
    extraHeaders?: Record<string, string>;
  },
): Promise<TregCallResult> {
  const token = env.TREG_TOKEN?.trim();
  if (!token) {
    return {
      ok: false,
      unavailable: true,
      reason: UNAVAILABLE_MESSAGE,
    };
  }

  const maxCost = options?.maxCostUsd ?? DEFAULT_MAX_COST_USD;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Treg-Token": token,
    "X-Treg-Route-Max-Cost": String(maxCost),
    ...(options?.extraHeaders ?? {}),
  };

  try {
    const response = await fetch(
      `${TREG_BASE_URL}/${encodeURIComponent(endpointId)}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TREG_TIMEOUT_MS),
      },
    );

    const isTregError = response.headers.get("X-Treg-Error") === "1";
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok || isTregError) {
      if (response.status === 402) {
        return {
          ok: false,
          unavailable: false,
          reason: "This lookup exceeded the per-request cost cap or is temporarily unavailable.",
        };
      }
      if (response.status === 429) {
        return {
          ok: false,
          unavailable: false,
          reason: "Live social and lead lookups are temporarily rate-limited. Please try again shortly.",
        };
      }
      const errRecord = asRecord(payload);
      const message = pickString(errRecord, ["message", "error"]);
      return {
        ok: false,
        unavailable: false,
        reason:
          message && !/token|api.?key|secret/i.test(message)
            ? message
            : "The external lookup could not be completed right now.",
      };
    }

    const unwrapped = unwrapOutput(payload);
    return {
      ok: true,
      output: unwrapped.output,
      raw: unwrapped.raw,
      meta: unwrapped.meta,
    };
  } catch {
    return {
      ok: false,
      unavailable: false,
      reason: "The external lookup timed out or could not be reached.",
    };
  }
}

export async function lookupTikTokProfile(
  handleOrUrl: string,
): Promise<SocialProfileLookupResult> {
  const handle = extractSocialHandle(handleOrUrl, "tiktok");
  if (!handle) {
    return {
      ok: false,
      reason: "Provide a valid TikTok handle or profile URL.",
    };
  }

  const res = await callTreg("treg.tiktok.user.profile", {
    username: handle,
  });
  if (!res.ok) {
    return { ok: false, unavailable: res.unavailable, reason: res.reason };
  }

  const data = firstProfileRecord(res.output);
  if (!data) {
    return { ok: false, reason: "No public TikTok profile found for that handle." };
  }

  const stats = asRecord(data.stats);
  const resolvedHandle =
    pickString(data, ["uniqueId", "username", "handle"]) ?? handle;
  const followers =
    pickNumber(data, ["followerCount", "followers", "follower_count"]) ??
    pickNumber(stats, ["followerCount", "followers", "follower_count"]);
  const following =
    pickNumber(data, ["followingCount", "following", "following_count"]) ??
    pickNumber(stats, ["followingCount", "following", "following_count"]);
  const likes =
    pickNumber(data, ["heartCount", "heart", "likes", "likes_count"]) ??
    pickNumber(stats, ["heartCount", "heart", "likes"]);
  const videoCount =
    pickNumber(data, ["videoCount", "videos", "video_count"]) ??
    pickNumber(stats, ["videoCount", "videos"]);
  const bioLink = asRecord(data.bioLink);

  return {
    ok: true,
    profile: {
      platform: "tiktok",
      handle: resolvedHandle,
      displayName: pickString(data, ["nickname", "display_name", "name"]),
      profileUrl:
        pickString(data, ["url", "profile_url", "profileUrl"]) ??
        `https://www.tiktok.com/@${resolvedHandle}`,
      bio: pickString(data, ["signature", "bio", "description"]),
      followers,
      following,
      averageViews: pickNumber(data, ["averageViews", "avg_views", "average_views"]),
      likes,
      videoCount,
      verified: pickBoolean(data, ["verified", "is_verified"]),
      externalUrl:
        pickString(data, ["external_url", "externalUrl", "website"]) ??
        pickString(bioLink, ["link", "url"]),
      country: pickString(data, ["region", "country"]),
    },
  };
}

export async function lookupInstagramProfile(
  handleOrUrl: string,
): Promise<SocialProfileLookupResult> {
  const handle = extractSocialHandle(handleOrUrl, "instagram");
  if (!handle) {
    return {
      ok: false,
      reason: "Provide a valid Instagram handle or profile URL.",
    };
  }

  const res = await callTreg("treg.instagram.user.profile", {
    username: handle,
  });
  if (!res.ok) {
    return { ok: false, unavailable: res.unavailable, reason: res.reason };
  }

  const data = firstProfileRecord(res.output);
  if (!data) {
    return {
      ok: false,
      reason: "No public Instagram profile found for that handle.",
    };
  }

  const resolvedHandle =
    pickString(data, ["username", "handle"]) ?? handle;
  const edgeFollowedBy = asRecord(data.edge_followed_by);
  const edgeFollow = asRecord(data.edge_follow);
  const edgeMedia = asRecord(data.edge_owner_to_timeline_media);

  return {
    ok: true,
    profile: {
      platform: "instagram",
      handle: resolvedHandle,
      displayName: pickString(data, ["full_name", "fullName", "name"]),
      profileUrl:
        pickString(data, ["url", "profile_url", "profileUrl"]) ??
        `https://www.instagram.com/${resolvedHandle}/`,
      bio: pickString(data, ["biography", "bio", "description"]),
      followers:
        pickNumber(data, ["follower_count", "followers", "followers_count"]) ??
        pickNumber(edgeFollowedBy, ["count"]),
      following:
        pickNumber(data, ["following_count", "following"]) ??
        pickNumber(edgeFollow, ["count"]),
      postCount:
        pickNumber(data, ["media_count", "posts_count", "postCount"]) ??
        pickNumber(edgeMedia, ["count"]),
      verified: pickBoolean(data, ["is_verified", "verified"]),
      externalUrl: pickString(data, ["external_url", "externalUrl", "website"]),
    },
  };
}

export async function lookupYouTubeChannel(
  handleOrUrl: string,
): Promise<SocialProfileLookupResult> {
  const trimmed = handleOrUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: "Provide a valid YouTube handle or channel URL.",
    };
  }

  const isUrl = /^https?:\/\//i.test(trimmed);
  const handle = extractSocialHandle(trimmed, "youtube");
  if (!isUrl && !handle) {
    return {
      ok: false,
      reason: "Provide a valid YouTube handle or channel URL.",
    };
  }

  const requestBody: Record<string, unknown> = { limit: 10 };
  if (isUrl) {
    requestBody.url = trimmed;
  } else if (handle) {
    requestBody.handle = handle.startsWith("@") ? handle : `@${handle}`;
  }

  const res = await callTreg("treg.youtube.channel.videos", requestBody);
  if (!res.ok) {
    return { ok: false, unavailable: res.unavailable, reason: res.reason };
  }

  const record = asRecord(res.output);
  const channel = asRecord(record?.channel) ?? record;
  const rawVideos = Array.isArray(res.output)
    ? res.output
    : pickArray(record, ["videos", "items", "results"]);

  const recentVideos: NormalizedSocialVideo[] = [];
  const viewCounts: number[] = [];

  for (const item of rawVideos.slice(0, 10)) {
    const vObj = asRecord(item);
    if (!vObj) {
      continue;
    }
    const title = pickString(vObj, ["title", "name"]);
    if (!title) {
      continue;
    }
    const views = pickNumber(vObj, [
      "views",
      "view_count",
      "viewCount",
      "viewsCount",
    ]);
    if (views !== undefined && views >= 0) {
      viewCounts.push(views);
    }
    const url = pickString(vObj, ["url", "video_url", "link"]);
    recentVideos.push({ title, views, url });
  }

  if (!channel && recentVideos.length === 0) {
    return {
      ok: false,
      reason: "No public YouTube channel data found for that input.",
    };
  }

  const averageViews =
    viewCounts.length > 0
      ? Math.round(
          viewCounts.reduce((sum, count) => sum + count, 0) / viewCounts.length,
        )
      : undefined;
  const resolvedHandle =
    pickString(channel, ["handle", "custom_url", "username"])?.replace(/^@+/, "") ??
    handle ??
    "channel";

  return {
    ok: true,
    profile: {
      platform: "youtube",
      handle: resolvedHandle,
      displayName: pickString(channel, ["title", "name", "channel_name"]),
      profileUrl: isUrl
        ? trimmed
        : pickString(channel, ["url", "channel_url"]) ??
          `https://www.youtube.com/@${resolvedHandle}`,
      bio: pickString(channel, ["description", "bio"]),
      followers: pickNumber(channel, [
        "subscribers",
        "subscriber_count",
        "subscriberCount",
        "followers",
      ]),
      averageViews,
      videoCount: pickNumber(channel, ["video_count", "videoCount", "videos"]),
      recentVideos,
    },
  };
}

export async function lookupBrandMetaAds(params: {
  brandName: string;
  domain?: string;
  country?: string;
}): Promise<BrandMetaAdsResult> {
  const brandName = params.brandName.trim();
  if (!brandName) {
    return {
      ok: false,
      activeAdsCount: 0,
      sampleAds: [],
      reason: "Provide a brand name to search Meta Ad Library.",
    };
  }

  const body: Record<string, unknown> = {
    query: brandName,
    limit: 10,
  };
  if (params.domain) {
    body.domain = params.domain;
  }
  if (params.country) {
    body.country = params.country;
  }

  const res = await callTreg("treg.meta-ads.library.advertiser", body);
  if (!res.ok) {
    return {
      ok: false,
      unavailable: res.unavailable,
      activeAdsCount: 0,
      sampleAds: [],
      reason: res.reason,
    };
  }

  const record = asRecord(res.output);
  const rawAds = Array.isArray(res.output)
    ? res.output
    : pickArray(record, ["ads", "results", "items", "data"]);
  const activeAdsCount =
    pickNumber(record, ["total", "count", "active_count", "activeAdsCount"]) ??
    rawAds.length;
  const advertiserName =
    pickString(record, ["advertiser", "page_name", "name"]) ?? brandName;

  const sampleAds: MetaAdSample[] = [];
  for (const item of rawAds.slice(0, 5)) {
    const ad = asRecord(item);
    if (!ad) {
      continue;
    }
    const headline = pickString(ad, ["headline", "title", "page_name"]);
    const adBody = pickString(ad, ["body", "text", "ad_creative_body", "copy"]);
    const startDate = pickString(ad, [
      "start_date",
      "startDate",
      "ad_delivery_start_time",
    ]);
    const landingUrl = pickString(ad, ["landing_url", "url", "link"]);
    sampleAds.push({
      headline,
      body: adBody ? adBody.slice(0, 240) : undefined,
      startDate,
      landingUrl,
    });
  }

  const summary =
    activeAdsCount > 0
      ? `Found ${activeAdsCount} active Meta ad${activeAdsCount === 1 ? "" : "s"} for ${advertiserName}.`
      : `No active Meta ads returned for ${advertiserName}.`;

  return {
    ok: true,
    advertiserName,
    activeAdsCount,
    sampleAds,
    summary,
  };
}

export async function findVerifiedBrandEmail(params: {
  fullName?: string;
  firstName?: string;
  lastName?: string;
  domain: string;
}): Promise<VerifiedBrandEmailResult> {
  const domain = extractDomain(params.domain);
  if (!domain) {
    return {
      ok: false,
      verified: false,
      reason: "Provide a valid brand domain.",
    };
  }

  const body: Record<string, unknown> = { domain };
  if (params.fullName?.trim()) {
    body.full_name = params.fullName.trim();
  } else {
    if (params.firstName?.trim()) {
      body.first_name = params.firstName.trim();
    }
    if (params.lastName?.trim()) {
      body.last_name = params.lastName.trim();
    }
  }

  const res = await callTreg("treg.people.email.find", body, {
    maxCostUsd: 0.05,
    extraHeaders: {
      "X-Treg-Route-Domain-Match": "strict",
    },
  });
  if (!res.ok) {
    return {
      ok: false,
      unavailable: res.unavailable,
      verified: false,
      reason: res.reason,
    };
  }

  const record = asRecord(res.output);
  const email = pickString(record, ["email", "work_email", "address"]);
  if (!email) {
    return {
      ok: true,
      verified: false,
      domainMatch: res.meta.domainMatch,
      reason: "No contact email was returned for this person and domain.",
    };
  }

  let verdict = res.meta.verification?.verdict?.toLowerCase();
  const checked = res.meta.verification?.checked;

  // If the find call did not include a verification verdict, run explicit verify.
  if (!verdict || checked === false) {
    const verifyRes = await callTreg(
      "treg.people.email.verify",
      { email },
      { maxCostUsd: 0.05 },
    );
    if (verifyRes.ok) {
      const verifyRecord = asRecord(verifyRes.output);
      const metaVerdict = verifyRes.meta.verification?.verdict?.toLowerCase();
      if (metaVerdict) {
        verdict = metaVerdict;
      } else {
        const status = pickString(verifyRecord, ["status", "verdict"])?.toLowerCase();
        if (status) {
          verdict = status;
        }
      }
    }
  }

  const domainMatch = res.meta.domainMatch;
  const isConfirmed = verdict === "valid" && domainMatch !== false;

  return {
    ok: true,
    email,
    verified: isConfirmed,
    verdict: verdict ?? "unknown",
    domainMatch,
    reason: isConfirmed
      ? "Email verified as valid for this domain."
      : domainMatch === false
        ? "Returned email does not match the requested domain and was not marked verified."
        : `Email verification verdict was "${verdict ?? "unknown"}" — not marked as confirmed.`,
  };
}
