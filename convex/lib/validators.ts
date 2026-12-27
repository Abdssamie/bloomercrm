import { v, type Infer } from "convex/values";

export const workspaceRoleValidator = v.union(
  v.literal("owner"),
  v.literal("admin"),
  v.literal("member"),
);

export const brandStatusValidator = v.union(
  v.literal("prospect"),
  v.literal("qualified"),
  v.literal("proposal_sent"),
  v.literal("negotiation"),
  v.literal("active_client"),
  v.literal("dormant"),
);

export const replyStatusValidator = v.union(
  v.literal("not_contacted"),
  v.literal("contacted"),
  v.literal("replied"),
  v.literal("not_interested"),
  v.literal("bounced"),
);

export const creatorPlatformValidator = v.union(
  v.literal("instagram"),
  v.literal("tiktok"),
  v.literal("youtube"),
  v.literal("twitch"),
  v.literal("x"),
  v.literal("facebook"),
  v.literal("other"),
);

export const creatorCategoryValidator = v.union(
  v.literal("beauty"),
  v.literal("fashion"),
  v.literal("fitness"),
  v.literal("gaming"),
  v.literal("lifestyle"),
  v.literal("tech"),
  v.literal("travel"),
  v.literal("food"),
  v.literal("other"),
);

export const creatorStatusValidator = v.union(
  v.literal("collected"),
  v.literal("vetted"),
  v.literal("contacted"),
  v.literal("replied"),
  v.literal("onboarded"),
  v.literal("blacklisted"),
);

export const campaignStatusValidator = v.union(
  v.literal("drafting"),
  v.literal("active"),
  v.literal("completed"),
  v.literal("on_hold"),
);

export const invoiceStatusValidator = v.union(
  v.literal("not_needed"),
  v.literal("draft"),
  v.literal("generated"),
  v.literal("sent"),
  v.literal("paid"),
  v.literal("overdue"),
  v.literal("cancelled"),
);

export const shortlistStatusValidator = v.union(
  v.literal("proposed"),
  v.literal("brand_approved"),
  v.literal("rejected"),
);

export const dealWorkflowStatusValidator = v.union(
  v.literal("drafting"),
  v.literal("contract_sent"),
  v.literal("contract_signed"),
  v.literal("product_shipped"),
  v.literal("draft_received"),
  v.literal("live"),
  v.literal("completed"),
);

export const contractTypeValidator = v.union(
  v.literal("light_agreement"),
  v.literal("nda"),
  v.literal("three_party"),
);

export const contractStatusValidator = v.union(
  v.literal("draft"),
  v.literal("sent"),
  v.literal("signed"),
  v.literal("declined"),
  v.literal("voided"),
  v.literal("failed"),
);

export const contractSignerTypeValidator = v.union(
  v.literal("creator"),
  v.literal("brand"),
);

export const taskStatusValidator = v.union(
  v.literal("todo"),
  v.literal("in_progress"),
  v.literal("done"),
);

export const taskPriorityValidator = v.union(
  v.literal("low"),
  v.literal("normal"),
  v.literal("high"),
  v.literal("urgent"),
);

export const emailTemplateAudienceValidator = v.union(
  v.literal("brand"),
  v.literal("creator"),
  v.literal("both"),
);

export const emailTemplateStageValidator = v.union(
  v.literal("outreach"),
  v.literal("follow_up"),
  v.literal("proposal"),
  v.literal("negotiation"),
  v.literal("re_engagement"),
);

export const pdfTemplateKindValidator = v.union(
  v.literal("invoice"),
  v.literal("contract"),
);

export const aiDraftStatusValidator = v.union(
  v.literal("draft"),
  v.literal("sent"),
  v.literal("archived"),
);

export const aiDraftAudienceValidator = v.union(
  v.literal("brand"),
  v.literal("creator"),
);

export const aiDraftSourceValidator = v.object({
  title: v.string(),
  url: v.string(),
});

export const firecrawlCrawlTargetTypeValidator = v.union(
  v.literal("brand"),
  v.literal("creator"),
  v.literal("general"),
);

export const firecrawlCrawlStatusValidator = v.union(
  v.literal("scraping"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("cancelled"),
);

export const addressValidator = v.object({
  line1: v.optional(v.string()),
  line2: v.optional(v.string()),
  city: v.optional(v.string()),
  state: v.optional(v.string()),
  postalCode: v.optional(v.string()),
  country: v.optional(v.string()),
});

export const workspaceCustomVariableValidator = v.object({
  key: v.string(),
  label: v.string(),
  value: v.string(),
});

export type WorkspaceRole = Infer<typeof workspaceRoleValidator>;
export type BrandStatus = Infer<typeof brandStatusValidator>;
export type ReplyStatus = Infer<typeof replyStatusValidator>;
export type CreatorPlatform = Infer<typeof creatorPlatformValidator>;
export type CreatorCategory = Infer<typeof creatorCategoryValidator>;
export type CreatorStatus = Infer<typeof creatorStatusValidator>;
export type CampaignStatus = Infer<typeof campaignStatusValidator>;
export type InvoiceStatus = Infer<typeof invoiceStatusValidator>;
export type ShortlistStatus = Infer<typeof shortlistStatusValidator>;
export type DealWorkflowStatus = Infer<typeof dealWorkflowStatusValidator>;
export type ContractType = Infer<typeof contractTypeValidator>;
export type ContractStatus = Infer<typeof contractStatusValidator>;
export type ContractSignerType = Infer<typeof contractSignerTypeValidator>;
export type TaskStatus = Infer<typeof taskStatusValidator>;
export type TaskPriority = Infer<typeof taskPriorityValidator>;
export type EmailTemplateAudience = Infer<typeof emailTemplateAudienceValidator>;
export type EmailTemplateStage = Infer<typeof emailTemplateStageValidator>;
export type PdfTemplateKind = Infer<typeof pdfTemplateKindValidator>;
export type AiDraftStatus = Infer<typeof aiDraftStatusValidator>;
export type AiDraftAudience = Infer<typeof aiDraftAudienceValidator>;
export type AiDraftSource = Infer<typeof aiDraftSourceValidator>;
export type FirecrawlCrawlTargetType = Infer<
  typeof firecrawlCrawlTargetTypeValidator
>;
export type FirecrawlCrawlStatus = Infer<typeof firecrawlCrawlStatusValidator>;
export type Address = Infer<typeof addressValidator>;
export type WorkspaceCustomVariable = Infer<
  typeof workspaceCustomVariableValidator
>;
