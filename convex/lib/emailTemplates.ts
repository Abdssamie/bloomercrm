import { formatCurrencyAmount } from "./documentTemplates";
import type {
  EmailTemplateAudience,
  EmailTemplateStage,
  WorkspaceCustomVariable,
} from "./validators";

export const CUSTOM_VARIABLE_KEY_REGEX = /^[a-z][a-z0-9_]{0,31}$/;
export const MAX_CUSTOM_VARIABLES = 20;

export const ALLOWED_EMAIL_VARIABLES = [
  "today",
  "workspace.name",
  "sender.name",
  "sender.signature",
  "brand.name",
  "brand.contactName",
  "brand.industry",
  "brand.website",
  "creator.displayName",
  "creator.platform",
  "creator.followers",
  "creator.engagementRate",
  "creator.mediaKitUrl",
  "campaign.title",
  "campaign.objective",
  "campaign.portalUrl",
  "deal.name",
  "deal.deliverablesSummary",
  "deal.timelines",
  "deal.paymentTerms",
  "totals.brandPrice",
] as const;

export type AllowedEmailVariable = (typeof ALLOWED_EMAIL_VARIABLES)[number];

export interface EmailVariableChip {
  key: string;
  label: string;
  group: "General" | "Agency" | "Brand" | "Creator" | "Campaign & Deal";
  snippet?: string;
}

export const EMAIL_VARIABLE_CHIPS: readonly EmailVariableChip[] = [
  { key: "today", label: "Today", group: "General" },
  { key: "workspace.name", label: "Workspace Name", group: "Agency" },
  {
    key: "sender.name",
    label: "Sender Name",
    group: "Agency",
    snippet: '{{sender.name | "Your Team"}}',
  },
  { key: "sender.signature", label: "Email Signature", group: "Agency" },
  { key: "brand.name", label: "Brand Name", group: "Brand" },
  {
    key: "brand.contactName",
    label: "Contact Name",
    group: "Brand",
    snippet: '{{brand.contactName | "there"}}',
  },
  { key: "brand.industry", label: "Industry", group: "Brand" },
  { key: "brand.website", label: "Website", group: "Brand" },
  { key: "creator.displayName", label: "Creator Name", group: "Creator" },
  { key: "creator.platform", label: "Platform", group: "Creator" },
  { key: "creator.followers", label: "Followers", group: "Creator" },
  { key: "creator.engagementRate", label: "Engagement Rate", group: "Creator" },
  { key: "creator.mediaKitUrl", label: "Media Kit URL", group: "Creator" },
  { key: "campaign.title", label: "Campaign Title", group: "Campaign & Deal" },
  { key: "campaign.objective", label: "Objective", group: "Campaign & Deal" },
  {
    key: "campaign.portalUrl",
    label: "Shortlist Portal Link",
    group: "Campaign & Deal",
  },
  { key: "deal.name", label: "Deal Name", group: "Campaign & Deal" },
  {
    key: "deal.deliverablesSummary",
    label: "Deliverables",
    group: "Campaign & Deal",
  },
  { key: "deal.timelines", label: "Timelines", group: "Campaign & Deal" },
  {
    key: "deal.paymentTerms",
    label: "Payment Terms",
    group: "Campaign & Deal",
  },
  { key: "totals.brandPrice", label: "Brand Price", group: "Campaign & Deal" },
];

export interface EmailRenderContext {
  today?: string;
  workspace?: {
    name?: string;
    emailSignature?: string;
    customVariables?: WorkspaceCustomVariable[];
  } | null;
  sender?: {
    name?: string;
    signature?: string;
  } | null;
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
    mediaKitUrl?: string;
  } | null;
  campaign?: {
    title?: string;
    objective?: string;
    currencyCode?: string;
    portalUrl?: string;
  } | null;
  deal?: {
    name?: string;
    deliverablesSummary?: string;
    timelines?: string;
    paymentTerms?: string;
    brandPrice?: number;
  } | null;
  fallbackCurrency?: string;
}

export const SAMPLE_EMAIL_CONTEXT: EmailRenderContext = {
  workspace: {
    name: "Bloomshine Agency",
    emailSignature: "Best regards,\nThe Bloomshine Partnerships Team",
    customVariables: [
      {
        key: "booking_link",
        label: "Booking Link",
        value: "https://cal.example/bloomshine-intro",
      },
    ],
  },
  sender: {
    name: "Alex Rivera",
    signature: "Best regards,\nAlex Rivera\nBloomshine Agency",
  },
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
    mediaKitUrl: "https://mayalin.example/media-kit",
  },
  campaign: {
    title: "Autumn Hydration Launch",
    objective: "Drive product awareness and first-purchase conversions across EU/UK",
    currencyCode: "EUR",
    portalUrl: "https://app.example/portal/autumn-hydration?token=demo",
  },
  deal: {
    name: "Autumn Launch Reel Package",
    deliverablesSummary: "1x Instagram Reel (60s) + 3x Story frames with link sticker",
    timelines: "Concept due Oct 10, draft Oct 17, live Oct 24",
    paymentTerms: "Net 30 after live post",
    brandPrice: 6500,
  },
  fallbackCurrency: "EUR",
};

export interface StarterEmailPlaybook {
  id: string;
  name: string;
  description: string;
  audience: EmailTemplateAudience;
  stage: EmailTemplateStage;
  subject: string;
  body: string;
}

export const STARTER_EMAIL_PLAYBOOKS: readonly StarterEmailPlaybook[] = [
  {
    id: "brand-cold-pitch",
    name: "Brand Cold Pitch",
    description: "First outreach pitching curated creator talent to a brand.",
    audience: "brand",
    stage: "outreach",
    subject: 'Creator partnership idea for {{brand.name | "your team"}}',
    body: `Hi {{brand.contactName | "there"}},

We have been following {{brand.name | "your brand"}} in the {{brand.industry | "consumer"}} space and would love to propose a creator partnership tailored to your upcoming launches.

At {{workspace.name | "our agency"}}, we pair high-performing creators with measurable conversion goals — handling shortlisting, contracting, and reporting end to end.

Would you be open to a quick 15-minute intro next week? You can reply here or grab a time directly: {{agency.booking_link | "let me know what works best"}}.

{{sender.signature | "Best regards"}}`,
  },
  {
    id: "shortlist-portal-ready",
    name: "Shortlist Portal Ready",
    description: "Share the live Brand Shortlist Portal link for creator approvals.",
    audience: "brand",
    stage: "proposal",
    subject: 'Creator shortlist ready for {{campaign.title | "your campaign"}}',
    body: `Hi {{brand.contactName | "there"}},

Your curated creator shortlist for {{campaign.title | "the upcoming campaign"}} is ready for review.

Open your private shortlist portal to approve creators, inspect performance metrics, and leave feedback directly:
{{campaign.portalUrl}}

Once you approve your picks, we will move straight into contracting and production timelines.

{{sender.signature | "Best regards"}}`,
  },
  {
    id: "creator-invite",
    name: "Creator Invite",
    description: "Invite a vetted creator to participate in a brand campaign.",
    audience: "creator",
    stage: "outreach",
    subject: 'Paid campaign invite: {{campaign.title | "New brand partnership"}}',
    body: `Hi {{creator.displayName | "there"}},

We think your {{creator.platform | "content"}} audience would be a strong fit for {{brand.name | "a partner brand"}} on {{campaign.title | "an upcoming campaign"}}.

Proposed scope:
- Deliverables: {{deal.deliverablesSummary | "To be confirmed together"}}
- Timeline: {{deal.timelines | "Flexible over the next 4 weeks"}}
- Payment terms: {{deal.paymentTerms | "Net 30 after live post"}}

If you are interested, reply with your current availability and confirm your latest media kit link ({{creator.mediaKitUrl | "attach or paste URL"}}).

{{sender.signature | "Best regards"}}`,
  },
  {
    id: "follow-up-checkin",
    name: "Follow-up Check-in",
    description: "Polite bump for unanswered brand or creator outreach.",
    audience: "both",
    stage: "follow_up",
    subject: 'Re: {{campaign.title | "Partnership check-in"}}',
    body: `Hi {{brand.contactName | "there"}},

Just bumping my previous note in case it got buried this week. We would still love to explore a collaboration for {{campaign.title | "your upcoming plans"}}.

If timing is tight right now, let me know when it makes sense to revisit and I will follow up then.

{{sender.signature | "Best regards"}}`,
  },
];

type EmailVariableTree = Record<string, unknown>;

const ALLOWED_VARIABLE_SET = new Set<string>(ALLOWED_EMAIL_VARIABLES);

// Matches {{var.path}} and {{var.path | "fallback"}} or {{var.path | 'fallback'}}
const PLACEHOLDER_REGEX =
  /\{\{\s*([a-zA-Z0-9_.]+)(?:\s*\|\s*(?:"([^"]*)"|'([^']*)'))?\s*\}\}/g;

interface ParsedPlaceholder {
  raw: string;
  key: string;
  fallback?: string;
}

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

function buildAgencyMap(
  customVariables: WorkspaceCustomVariable[] | undefined,
): Record<string, string> {
  const map = Object.create(null) as Record<string, string>;
  if (!customVariables) {
    return map;
  }
  for (const item of customVariables) {
    const key = item.key.trim();
    if (CUSTOM_VARIABLE_KEY_REGEX.test(key)) {
      map[key] = item.value;
    }
  }
  return map;
}

export function buildEmailVariables(
  context: EmailRenderContext,
): EmailVariableTree {
  const currency =
    context.campaign?.currencyCode ?? context.fallbackCurrency ?? "EUR";
  const senderSignature =
    context.sender?.signature?.trim() ||
    context.workspace?.emailSignature?.trim() ||
    "";

  return {
    today: context.today ?? new Date().toISOString().slice(0, 10),
    workspace: {
      name: context.workspace?.name ?? "",
    },
    sender: {
      name: context.sender?.name ?? "",
      signature: senderSignature,
    },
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
      mediaKitUrl: context.creator?.mediaKitUrl ?? "",
    },
    campaign: {
      title: context.campaign?.title ?? "",
      objective: context.campaign?.objective ?? "",
      portalUrl: context.campaign?.portalUrl ?? "",
    },
    deal: {
      name: context.deal?.name ?? "",
      deliverablesSummary: context.deal?.deliverablesSummary ?? "",
      timelines: context.deal?.timelines ?? "",
      paymentTerms: context.deal?.paymentTerms ?? "",
    },
    totals: {
      brandPrice:
        context.deal?.brandPrice !== undefined
          ? formatCurrencyAmount(context.deal.brandPrice, currency)
          : "",
    },
    agency: buildAgencyMap(context.workspace?.customVariables),
  };
}

function parsePlaceholders(template: string): ParsedPlaceholder[] {
  const results: ParsedPlaceholder[] = [];
  for (const match of template.matchAll(PLACEHOLDER_REGEX)) {
    const raw = match[0];
    const key = match[1];
    const fallback = match[2] ?? match[3];
    results.push({ raw, key, fallback });
  }
  return results;
}

export function extractTemplatePlaceholders(template: string): string[] {
  return parsePlaceholders(template).map((item) => item.key);
}

function readSafePath(
  source: EmailVariableTree,
  path: string,
): { known: boolean; value: string } {
  if (path.startsWith("agency.")) {
    const subKey = path.slice("agency.".length);
    if (!CUSTOM_VARIABLE_KEY_REGEX.test(subKey)) {
      return { known: false, value: "" };
    }
    const agencyMap = source.agency;
    if (
      agencyMap &&
      typeof agencyMap === "object" &&
      Object.hasOwn(agencyMap, subKey)
    ) {
      const val = (agencyMap as Record<string, unknown>)[subKey];
      return { known: true, value: val === undefined || val === null ? "" : String(val) };
    }
    return { known: false, value: "" };
  }

  if (!ALLOWED_VARIABLE_SET.has(path)) {
    return { known: false, value: "" };
  }

  const segments = path.split(".");
  let current: unknown = source;
  for (const segment of segments) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object"
    ) {
      return { known: true, value: "" };
    }
    if (!Object.hasOwn(current, segment)) {
      return { known: true, value: "" };
    }
    current = (current as Record<string, unknown>)[segment];
  }
  if (current === null || current === undefined) {
    return { known: true, value: "" };
  }
  return { known: true, value: String(current) };
}

export function findUnknownEmailPlaceholders(
  template: string,
  customVariables?: WorkspaceCustomVariable[],
): string[] {
  const agencyMap = buildAgencyMap(customVariables);
  const unknown: string[] = [];
  for (const item of parsePlaceholders(template)) {
    if (item.key.startsWith("agency.")) {
      const subKey = item.key.slice("agency.".length);
      if (
        !CUSTOM_VARIABLE_KEY_REGEX.test(subKey) ||
        (!Object.hasOwn(agencyMap, subKey) && item.fallback === undefined)
      ) {
        unknown.push(item.key);
      }
      continue;
    }
    if (!ALLOWED_VARIABLE_SET.has(item.key)) {
      unknown.push(item.key);
    }
  }
  return Array.from(new Set(unknown));
}

function interpolateSafe(
  text: string,
  variables: EmailVariableTree,
  unknownSet: Set<string>,
  emptySet: Set<string>,
): string {
  return text.replace(
    PLACEHOLDER_REGEX,
    (
      fullMatch,
      key: string,
      doubleQuotedFallback: string | undefined,
      singleQuotedFallback: string | undefined,
    ) => {
      const fallback = doubleQuotedFallback ?? singleQuotedFallback;
      const { known, value } = readSafePath(variables, key);

      if (known && value.trim().length > 0) {
        return value;
      }

      if (fallback !== undefined && (known || key.startsWith("agency."))) {
        // Only treat an undeclared agency.* key as unknown if no safe fallback is provided.
        if (key.startsWith("agency.")) {
          const subKey = key.slice("agency.".length);
          if (!CUSTOM_VARIABLE_KEY_REGEX.test(subKey)) {
            unknownSet.add(key);
            return fullMatch;
          }
        }
        return fallback;
      }

      if (!known) {
        unknownSet.add(key);
        return fullMatch;
      }

      emptySet.add(key);
      return "";
    },
  );
}

export interface RenderedEmailTemplate {
  subject: string;
  body: string;
  unknownPlaceholders: string[];
  emptyVariables: string[];
  ready: boolean;
}

export function renderEmailTemplate(
  template: { subject: string; body: string },
  context: EmailRenderContext,
): RenderedEmailTemplate {
  const variables = buildEmailVariables(context);
  const unknownSet = new Set<string>();
  const emptySet = new Set<string>();

  const subject = interpolateSafe(
    template.subject,
    variables,
    unknownSet,
    emptySet,
  );
  const body = interpolateSafe(template.body, variables, unknownSet, emptySet);
  const unknownPlaceholders = Array.from(unknownSet);
  const emptyVariables = Array.from(emptySet);

  return {
    subject,
    body,
    unknownPlaceholders,
    emptyVariables,
    ready: unknownPlaceholders.length === 0 && emptyVariables.length === 0,
  };
}
