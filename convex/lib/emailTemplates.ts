import { formatCurrencyAmount } from "./documentTemplates";

export const ALLOWED_EMAIL_VARIABLES = [
  "today",
  "brand.name",
  "brand.contactName",
  "brand.industry",
  "brand.website",
  "creator.displayName",
  "creator.platform",
  "creator.followers",
  "creator.engagementRate",
  "campaign.title",
  "campaign.objective",
  "deal.name",
  "deal.deliverablesSummary",
  "totals.brandPrice",
] as const;

export type AllowedEmailVariable = (typeof ALLOWED_EMAIL_VARIABLES)[number];

export interface EmailVariableChip {
  key: AllowedEmailVariable;
  label: string;
  group: "General" | "Brand" | "Creator" | "Campaign & Deal";
}

export const EMAIL_VARIABLE_CHIPS: readonly EmailVariableChip[] = [
  { key: "today", label: "Today", group: "General" },
  { key: "brand.name", label: "Brand Name", group: "Brand" },
  { key: "brand.contactName", label: "Contact Name", group: "Brand" },
  { key: "brand.industry", label: "Industry", group: "Brand" },
  { key: "brand.website", label: "Website", group: "Brand" },
  { key: "creator.displayName", label: "Creator Name", group: "Creator" },
  { key: "creator.platform", label: "Platform", group: "Creator" },
  { key: "creator.followers", label: "Followers", group: "Creator" },
  { key: "creator.engagementRate", label: "Engagement Rate", group: "Creator" },
  { key: "campaign.title", label: "Campaign Title", group: "Campaign & Deal" },
  { key: "campaign.objective", label: "Objective", group: "Campaign & Deal" },
  { key: "deal.name", label: "Deal Name", group: "Campaign & Deal" },
  {
    key: "deal.deliverablesSummary",
    label: "Deliverables",
    group: "Campaign & Deal",
  },
  { key: "totals.brandPrice", label: "Brand Price", group: "Campaign & Deal" },
];

export interface EmailRenderContext {
  today?: string;
  brand?: {
    name?: string;
    contactName?: string;
    industry?: string;
    website?: string;
  } | null;
  creator?: {
    displayName?: string;
    platform?: string;
    followers?: number;
    engagementRate?: number;
  } | null;
  campaign?: {
    title?: string;
    objective?: string;
    currencyCode?: string;
  } | null;
  deal?: {
    name?: string;
    deliverablesSummary?: string;
    brandPrice?: number;
  } | null;
  fallbackCurrency?: string;
}

export const SAMPLE_EMAIL_CONTEXT: EmailRenderContext = {
  brand: {
    name: "Solstice Botanicals",
    contactName: "Claire Meyer",
    industry: "Clean Skincare",
    website: "https://solsticebotanicals.example",
  },
  creator: {
    displayName: "Maya Lin",
    platform: "Instagram",
    followers: 185000,
    engagementRate: 4.8,
  },
  campaign: {
    title: "Autumn Hydration Launch",
    objective: "Drive product awareness and first-purchase conversions across EU/UK",
    currencyCode: "EUR",
  },
  deal: {
    name: "Autumn Launch Reel Package",
    deliverablesSummary: "1x Instagram Reel (60s) + 3x Story frames with link sticker",
    brandPrice: 6500,
  },
  fallbackCurrency: "EUR",
};

type EmailVariableTree = Record<string, unknown>;

const ALLOWED_VARIABLE_SET = new Set<string>(ALLOWED_EMAIL_VARIABLES);

function formatCompactFollowers(followers: number | undefined): string {
  if (followers === undefined || !Number.isFinite(followers)) {
    return "";
  }
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(followers);
}

function formatEngagementPercent(rate: number | undefined): string {
  if (rate === undefined || !Number.isFinite(rate)) {
    return "";
  }
  return `${rate.toFixed(1)}%`;
}

export function buildEmailVariables(
  context: EmailRenderContext,
): EmailVariableTree {
  const currency =
    context.campaign?.currencyCode ?? context.fallbackCurrency ?? "EUR";

  return {
    today: context.today ?? new Date().toISOString().slice(0, 10),
    brand: {
      name: context.brand?.name ?? "",
      contactName: context.brand?.contactName ?? "",
      industry: context.brand?.industry ?? "",
      website: context.brand?.website ?? "",
    },
    creator: {
      displayName: context.creator?.displayName ?? "",
      platform: context.creator?.platform ?? "",
      followers: formatCompactFollowers(context.creator?.followers),
      engagementRate: formatEngagementPercent(context.creator?.engagementRate),
    },
    campaign: {
      title: context.campaign?.title ?? "",
      objective: context.campaign?.objective ?? "",
    },
    deal: {
      name: context.deal?.name ?? "",
      deliverablesSummary: context.deal?.deliverablesSummary ?? "",
    },
    totals: {
      brandPrice:
        context.deal?.brandPrice !== undefined
          ? formatCurrencyAmount(context.deal.brandPrice, currency)
          : "",
    },
  };
}

export function extractTemplatePlaceholders(template: string): string[] {
  const matches = template.matchAll(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g);
  return Array.from(matches, (match) => match[1]);
}

function readSafePath(source: EmailVariableTree, path: string): string {
  const segments = path.split(".");
  let current: unknown = source;
  for (const segment of segments) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object"
    ) {
      return "";
    }
    if (!Object.hasOwn(current, segment)) {
      return "";
    }
    current = (current as Record<string, unknown>)[segment];
  }
  if (current === null || current === undefined) {
    return "";
  }
  return String(current);
}

export function findUnknownEmailPlaceholders(template: string): string[] {
  const unknown = extractTemplatePlaceholders(template).filter(
    (key) => !ALLOWED_VARIABLE_SET.has(key),
  );
  return Array.from(new Set(unknown));
}

function interpolateSafe(text: string, variables: EmailVariableTree): string {
  return text.replace(
    /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g,
    (fullMatch, key: string) => {
      if (!ALLOWED_VARIABLE_SET.has(key)) {
        return fullMatch;
      }
      return readSafePath(variables, key);
    },
  );
}

export interface RenderedEmailTemplate {
  subject: string;
  body: string;
  unknownPlaceholders: string[];
}

export function renderEmailTemplate(
  template: { subject: string; body: string },
  context: EmailRenderContext,
): RenderedEmailTemplate {
  const variables = buildEmailVariables(context);
  const unknownPlaceholders = Array.from(
    new Set([
      ...findUnknownEmailPlaceholders(template.subject),
      ...findUnknownEmailPlaceholders(template.body),
    ]),
  );

  return {
    subject: interpolateSafe(template.subject, variables),
    body: interpolateSafe(template.body, variables),
    unknownPlaceholders,
  };
}
