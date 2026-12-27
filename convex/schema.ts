import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  addressValidator,
  aiDraftAudienceValidator,
  aiDraftSourceValidator,
  aiDraftStatusValidator,
  brandStatusValidator,
  campaignStatusValidator,
  contractSignerTypeValidator,
  contractStatusValidator,
  contractTypeValidator,
  creatorCategoryValidator,
  creatorPlatformValidator,
  creatorStatusValidator,
  dealWorkflowStatusValidator,
  emailTemplateAudienceValidator,
  emailTemplateStageValidator,
  firecrawlCrawlStatusValidator,
  firecrawlCrawlTargetTypeValidator,
  invoiceStatusValidator,
  pdfTemplateKindValidator,
  replyStatusValidator,
  shortlistStatusValidator,
  taskPriorityValidator,
  taskStatusValidator,
  workspaceCustomVariableValidator,
  workspaceRoleValidator,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    authId: v.string(),
    email: v.string(),
    name: v.string(),
    avatarUrl: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_auth_id", ["authId"])
    .index("by_email", ["email"]),

  workspaces: defineTable({
    name: v.string(),
    slug: v.string(),
    currencyCode: v.string(),
    ownerUserId: v.id("users"),
    isDemo: v.optional(v.boolean()),
    emailSignature: v.optional(v.string()),
    customVariables: v.optional(v.array(workspaceCustomVariableValidator)),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerUserId"])
    .index("by_slug", ["slug"]),

  workspaceMembers: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    role: workspaceRoleValidator,
    joinedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_user", ["userId"])
    .index("by_workspace_user", ["workspaceId", "userId"]),

  emailTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    subject: v.string(),
    body: v.string(),
    audience: emailTemplateAudienceValidator,
    stage: v.optional(emailTemplateStageValidator),
    isActive: v.optional(v.boolean()),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_audience", ["workspaceId", "audience"]),

  pdfTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    kind: pdfTemplateKindValidator,
    isActive: v.boolean(),
    htmlSource: v.string(),
    cssSource: v.string(),
    previewStorageId: v.optional(v.id("_storage")),
    lastPreviewedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_kind", ["workspaceId", "kind"])
    .index("by_workspace_kind_active", ["workspaceId", "kind", "isActive"]),

  brands: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    website: v.optional(v.string()),
    industry: v.optional(v.string()),
    subNiche: v.optional(v.string()),
    region: v.optional(v.string()),
    instagramUrl: v.optional(v.string()),
    linkedInUrl: v.optional(v.string()),
    billingAddress: v.optional(addressValidator),
    contactName: v.optional(v.string()),
    contactTitle: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    status: brandStatusValidator,
    replyStatus: replyStatusValidator,
    lastInteractionAt: v.optional(v.number()),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_workspace_email_template", ["workspaceId", "emailTemplateId"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["workspaceId", "status"],
    }),

  creators: defineTable({
    workspaceId: v.id("workspaces"),
    displayName: v.string(),
    legalName: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    profileUrl: v.optional(v.string()),
    platform: creatorPlatformValidator,
    categories: v.array(creatorCategoryValidator),
    country: v.optional(v.string()),
    shippingAddress: v.optional(addressValidator),
    followers: v.optional(v.number()),
    averageViews: v.optional(v.number()),
    engagementRate: v.optional(v.number()),
    cpm: v.optional(v.number()),
    estimatedCost: v.optional(v.number()),
    typicalPayout: v.optional(v.number()),
    typicalProfitMargin: v.optional(v.number()),
    mediaKitUrl: v.optional(v.string()),
    status: creatorStatusValidator,
    emailTemplateId: v.optional(v.id("emailTemplates")),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_workspace_platform", ["workspaceId", "platform"])
    .index("by_workspace_email_template", ["workspaceId", "emailTemplateId"])
    .searchIndex("search_display_name", {
      searchField: "displayName",
      filterFields: ["workspaceId", "status", "platform"],
    }),

  campaigns: defineTable({
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
    title: v.string(),
    objective: v.optional(v.string()),
    briefUrl: v.optional(v.string()),
    portalSlug: v.optional(v.string()),
    portalEnabled: v.optional(v.boolean()),
    portalToken: v.optional(v.string()),
    totalBudget: v.optional(v.number()),
    currencyCode: v.string(),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    status: campaignStatusValidator,
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_brand", ["workspaceId", "brandId"])
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_portal_slug", ["portalSlug"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["workspaceId", "status"],
    }),

  deals: defineTable({
    workspaceId: v.id("workspaces"),
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
    name: v.string(),
    brandPrice: v.optional(v.number()),
    creatorPayout: v.optional(v.number()),
    agencyMargin: v.optional(v.number()),
    invoiceNumber: v.optional(v.string()),
    invoiceStatus: invoiceStatusValidator,
    invoiceDueDate: v.optional(v.string()),
    invoicePaidAt: v.optional(v.string()),
    invoiceStorageId: v.optional(v.id("_storage")),
    invoiceGeneratedAt: v.optional(v.number()),
    shortlistStatus: shortlistStatusValidator,
    brandFeedback: v.optional(v.string()),
    workflowStatus: dealWorkflowStatusValidator,
    deliverablesSummary: v.optional(v.string()),
    timelines: v.optional(v.string()),
    paymentTerms: v.optional(v.string()),
    usageRights: v.optional(v.string()),
    exclusivity: v.optional(v.string()),
    revisionPolicy: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_campaign", ["workspaceId", "campaignId"])
    .index("by_workspace_creator", ["workspaceId", "creatorId"])
    .index("by_workspace_workflow", ["workspaceId", "workflowStatus"])
    .index("by_workspace_invoice_status", ["workspaceId", "invoiceStatus"])
    .index("by_invoice_status_due_date", ["invoiceStatus", "invoiceDueDate"]),

  contracts: defineTable({
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    title: v.string(),
    contractType: contractTypeValidator,
    status: contractStatusValidator,
    signerType: contractSignerTypeValidator,
    signerName: v.optional(v.string()),
    signerEmail: v.optional(v.string()),
    draftStorageId: v.optional(v.id("_storage")),
    signedStorageId: v.optional(v.id("_storage")),
    sentAt: v.optional(v.number()),
    signedAt: v.optional(v.number()),
    version: v.optional(v.string()),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_deal", ["workspaceId", "dealId"])
    .index("by_workspace_status", ["workspaceId", "status"]),

  tasks: defineTable({
    workspaceId: v.id("workspaces"),
    campaignId: v.optional(v.id("campaigns")),
    dealId: v.optional(v.id("deals")),
    assigneeUserId: v.optional(v.id("users")),
    title: v.string(),
    status: taskStatusValidator,
    priority: taskPriorityValidator,
    dueDate: v.optional(v.string()),
    body: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_workspace_campaign", ["workspaceId", "campaignId"])
    .index("by_workspace_deal", ["workspaceId", "dealId"]),

  aiDrafts: defineTable({
    workspaceId: v.id("workspaces"),
    audience: aiDraftAudienceValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    subject: v.string(),
    body: v.string(),
    status: aiDraftStatusValidator,
    sources: v.optional(v.array(aiDraftSourceValidator)),
    model: v.optional(v.string()),
    sentAt: v.optional(v.number()),
    createdByUserId: v.optional(v.id("users")),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_workspace_brand", ["workspaceId", "brandId"])
    .index("by_workspace_creator", ["workspaceId", "creatorId"]),

  agentThreads: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    threadId: v.string(),
    title: v.string(),
    updatedAt: v.number(),
  })
    .index("by_workspace_user", ["workspaceId", "userId"])
    .index("by_thread_id", ["threadId"]),

  firecrawlCrawls: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    crawlId: v.string(),
    jobId: v.optional(v.string()),
    url: v.string(),
    targetType: firecrawlCrawlTargetTypeValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    threadId: v.optional(v.string()),
    status: firecrawlCrawlStatusValidator,
    pageCount: v.number(),
    total: v.optional(v.number()),
    creditsUsed: v.optional(v.number()),
    unstored: v.optional(v.number()),
    summary: v.optional(v.string()),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_crawl_id", ["crawlId"])
    .index("by_workspace_brand", ["workspaceId", "brandId"])
    .index("by_workspace_creator", ["workspaceId", "creatorId"])
    .index("by_workspace_thread", ["workspaceId", "threadId"]),
});
