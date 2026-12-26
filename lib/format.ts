import type { Address } from "@/convex/lib/validators";

export const BRAND_STATUSES = [
  "prospect",
  "qualified",
  "proposal_sent",
  "negotiation",
  "active_client",
  "dormant",
] as const;

export const REPLY_STATUSES = [
  "not_contacted",
  "contacted",
  "replied",
  "not_interested",
  "bounced",
] as const;

export const CREATOR_PLATFORMS = [
  "instagram",
  "tiktok",
  "youtube",
  "twitch",
  "x",
  "facebook",
  "other",
] as const;

export const CREATOR_CATEGORIES = [
  "beauty",
  "fashion",
  "fitness",
  "gaming",
  "lifestyle",
  "tech",
  "travel",
  "food",
  "other",
] as const;

export const CREATOR_STATUSES = [
  "collected",
  "vetted",
  "contacted",
  "replied",
  "onboarded",
  "blacklisted",
] as const;

export const CAMPAIGN_STATUSES = [
  "drafting",
  "active",
  "completed",
  "on_hold",
] as const;

export const INVOICE_STATUSES = [
  "not_needed",
  "draft",
  "generated",
  "sent",
  "paid",
  "overdue",
  "cancelled",
] as const;

export const SHORTLIST_STATUSES = [
  "proposed",
  "brand_approved",
  "rejected",
] as const;

export const DEAL_WORKFLOW_STATUSES = [
  "drafting",
  "contract_sent",
  "contract_signed",
  "product_shipped",
  "draft_received",
  "live",
  "completed",
] as const;

export const CONTRACT_TYPES = [
  "light_agreement",
  "nda",
  "three_party",
] as const;

export const CONTRACT_STATUSES = [
  "draft",
  "sent",
  "signed",
  "declined",
  "voided",
  "failed",
] as const;

export const CONTRACT_SIGNER_TYPES = ["creator", "brand"] as const;

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;

export const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export const EMAIL_TEMPLATE_AUDIENCES = ["brand", "creator", "both"] as const;

export const EMAIL_TEMPLATE_STAGES = [
  "outreach",
  "follow_up",
  "proposal",
  "negotiation",
  "re_engagement",
] as const;

export function isOneOf<const T extends readonly string[]>(
  allowed: T,
  value: string,
): value is T[number] {
  return (allowed as readonly string[]).includes(value);
}

export const PDF_TEMPLATE_KINDS = ["invoice", "contract"] as const;

export const ENUM_LABELS: Record<string, string> = {
  // Roles
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  // Brand statuses
  prospect: "Prospect",
  qualified: "Qualified",
  proposal_sent: "Proposal sent",
  negotiation: "Negotiation",
  active_client: "Active client",
  dormant: "Dormant",
  // Reply statuses
  not_contacted: "Not contacted",
  contacted: "Contacted",
  replied: "Replied",
  not_interested: "Not interested",
  bounced: "Bounced",
  // Platforms
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  twitch: "Twitch",
  x: "X",
  facebook: "Facebook",
  other: "Other",
  // Categories
  beauty: "Beauty",
  fashion: "Fashion",
  fitness: "Fitness",
  gaming: "Gaming",
  lifestyle: "Lifestyle",
  tech: "Tech",
  travel: "Travel",
  food: "Food",
  // Creator statuses
  collected: "Collected",
  vetted: "Vetted",
  onboarded: "Onboarded",
  blacklisted: "Blacklisted",
  // Campaign statuses
  drafting: "Drafting",
  active: "Active",
  completed: "Completed",
  on_hold: "On hold",
  // Invoice statuses
  not_needed: "Not needed",
  draft: "Draft",
  generated: "Generated",
  sent: "Sent",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
  // Shortlist statuses
  proposed: "Proposed",
  brand_approved: "Brand approved",
  rejected: "Rejected",
  // Deal workflow statuses
  contract_sent: "Contract sent",
  contract_signed: "Contract signed",
  product_shipped: "Product shipped",
  draft_received: "Draft received",
  live: "Live",
  // Contract types
  light_agreement: "Light agreement",
  nda: "NDA",
  three_party: "Three-party",
  // Contract statuses
  signed: "Signed",
  declined: "Declined",
  voided: "Voided",
  failed: "Failed",
  // Signer types
  creator: "Creator",
  brand: "Brand",
  both: "Both",
  // Email template stages
  outreach: "Outreach",
  follow_up: "Follow-up",
  proposal: "Proposal",
  re_engagement: "Re-engagement",
  // Task statuses
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
  // Task priorities
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
  // PDF template kinds
  invoice: "Invoice",
  contract: "Contract",
  // AI draft statuses
  archived: "Archived",
};

export function formatEnumLabel(value: string): string {
  return (
    ENUM_LABELS[value] ??
    value
      .replaceAll("_", " ")
      .replace(/^\w/, (char) => char.toUpperCase())
  );
}

export function formatMoney(
  amount: number | undefined,
  currencyCode = "EUR",
): string {
  if (amount === undefined) {
    return "—";
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

export function formatNumber(value: number | undefined): string {
  if (value === undefined) {
    return "—";
  }
  return new Intl.NumberFormat("en-US", {
    notation: value >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatPercent(value: number | undefined): string {
  if (value === undefined) {
    return "—";
  }
  return `${value.toFixed(value % 1 === 0 ? 0 : 2)}%`;
}

export function formatDate(value: string | number | undefined): string {
  if (value === undefined || value === "") {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function optionalString(raw: string): string | undefined {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function safeExternalUrl(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  const candidate =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeAddress(address: Address): Address | undefined {
  const cleaned: Address = {};
  if (address.line1?.trim()) cleaned.line1 = address.line1.trim();
  if (address.line2?.trim()) cleaned.line2 = address.line2.trim();
  if (address.city?.trim()) cleaned.city = address.city.trim();
  if (address.state?.trim()) cleaned.state = address.state.trim();
  if (address.postalCode?.trim()) cleaned.postalCode = address.postalCode.trim();
  if (address.country?.trim()) cleaned.country = address.country.trim();
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof data.message === "string" &&
      data.message.trim()
    ) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
