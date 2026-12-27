import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import {
  computeAgencyMargin,
  requireUser,
  requireWorkspaceAdmin,
  slugify,
} from "./lib/auth";

const DAY_MS = 86_400_000;
const DELETE_BATCH_LIMIT = 200;

function relativeIsoDate(offsetDays: number, nowMs: number): string {
  return new Date(nowMs + offsetDays * DAY_MS).toISOString().slice(0, 10);
}

function generatePortalToken(): string {
  const partA = crypto.randomUUID().replaceAll("-", "");
  const partB = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  return `${partA}${partB}`;
}

async function resolveUniqueWorkspaceSlug(
  ctx: MutationCtx,
  desired: string,
): Promise<string> {
  const base = slugify(desired);
  let candidate = base;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const existing = await ctx.db
      .query("workspaces")
      .withIndex("by_slug", (q) => q.eq("slug", candidate))
      .unique();
    if (!existing) {
      return candidate;
    }
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 6);
    candidate = `${base}-${suffix}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function resolveUniquePortalSlug(
  ctx: MutationCtx,
  desired: string,
): Promise<string> {
  const base = slugify(desired);
  let candidate = base;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const existing = await ctx.db
      .query("campaigns")
      .withIndex("by_portal_slug", (q) => q.eq("portalSlug", candidate))
      .first();
    if (!existing) {
      return candidate;
    }
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 6);
    candidate = `${base}-${suffix}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function assertWorkspaceEmpty(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
) {
  const [brand, creator, campaign, deal, contract, task, template, draft] =
    await Promise.all([
      ctx.db
        .query("brands")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("creators")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("campaigns")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("deals")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("contracts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("tasks")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("emailTemplates")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
      ctx.db
        .query("aiDrafts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
    ]);

  if (
    brand ||
    creator ||
    campaign ||
    deal ||
    contract ||
    task ||
    template ||
    draft
  ) {
    throw new ConvexError({
      code: "CONFLICT",
      message:
        "This workspace already contains records. Launch a separate demo sandbox instead.",
    });
  }
}

async function clearWorkspaceRecords(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
) {
  // Delete contracts and clean attached storage blobs first.
  const contracts = await ctx.db
    .query("contracts")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const contract of contracts) {
    if (contract.draftStorageId) {
      await ctx.storage.delete(contract.draftStorageId).catch(() => {});
    }
    if (contract.signedStorageId) {
      await ctx.storage.delete(contract.signedStorageId).catch(() => {});
    }
    await ctx.db.delete("contracts", contract._id);
  }

  // Delete deals and clean attached invoice storage blobs.
  const deals = await ctx.db
    .query("deals")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const deal of deals) {
    if (deal.invoiceStorageId) {
      await ctx.storage.delete(deal.invoiceStorageId).catch(() => {});
    }
    await ctx.db.delete("deals", deal._id);
  }

  // Delete PDF templates and clean attached preview storage blobs.
  const pdfTemplates = await ctx.db
    .query("pdfTemplates")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const pdfTemplate of pdfTemplates) {
    if (pdfTemplate.previewStorageId) {
      await ctx.storage.delete(pdfTemplate.previewStorageId).catch(() => {});
    }
    await ctx.db.delete("pdfTemplates", pdfTemplate._id);
  }

  const tasks = await ctx.db
    .query("tasks")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const task of tasks) {
    await ctx.db.delete("tasks", task._id);
  }

  const drafts = await ctx.db
    .query("aiDrafts")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const draft of drafts) {
    await ctx.db.delete("aiDrafts", draft._id);
  }

  const crawls = await ctx.db
    .query("firecrawlCrawls")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const crawl of crawls) {
    await ctx.db.delete("firecrawlCrawls", crawl._id);
  }

  const campaigns = await ctx.db
    .query("campaigns")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const campaign of campaigns) {
    await ctx.db.delete("campaigns", campaign._id);
  }

  const creators = await ctx.db
    .query("creators")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const creator of creators) {
    await ctx.db.delete("creators", creator._id);
  }

  const brands = await ctx.db
    .query("brands")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const brand of brands) {
    await ctx.db.delete("brands", brand._id);
  }

  const emailTemplates = await ctx.db
    .query("emailTemplates")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(DELETE_BATCH_LIMIT);
  for (const emailTemplate of emailTemplates) {
    await ctx.db.delete("emailTemplates", emailTemplate._id);
  }
}

export async function seedWorkspaceFixtures(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  userId: Id<"users">,
): Promise<{
  portalSlug: string;
  portalPath: string;
  flagshipCampaignId: Id<"campaigns">;
}> {
  const now = Date.now();
  const currencyCode = "EUR";

  // 3 merge-variable email templates
  const creatorPitchTemplateId = await ctx.db.insert("emailTemplates", {
    workspaceId,
    name: "Creator Campaign Pitch",
    audience: "creator",
    stage: "outreach",
    isActive: true,
    subject:
      "Partnership idea for {{creator.displayName}} — {{campaign.title}}",
    body: `Hi {{creator.displayName}},

We have been following your work on {{creator.platform}} and think your audience would be a strong fit for {{campaign.title}} with {{brand.name}}.

Campaign goal: {{campaign.objective}}

Reply with your availability and current package rates if you would like to review the creative brief.

Best regards,
Partnerships Team`,
    notes: "Primary outreach template for creator shortlisting.",
    updatedAt: now - 3 * DAY_MS,
  });

  const brandProposalTemplateId = await ctx.db.insert("emailTemplates", {
    workspaceId,
    name: "Brand Shortlist Proposal",
    audience: "brand",
    stage: "proposal",
    isActive: true,
    subject: "Creator shortlist ready for {{brand.name}} — {{campaign.title}}",
    body: `Hi {{brand.contactName}},

We curated a vetted creator shortlist for {{campaign.title}} focused on {{brand.industry}}.

Use your private review link to approve or leave feedback on each creator profile in real time.

Let us know if you would like to adjust deliverables or timeline ahead of kickoff.

Best regards,
Partnerships Team`,
    notes: "Shared when delivering a live shortlist link to a brand contact.",
    updatedAt: now - 2 * DAY_MS,
  });

  await ctx.db.insert("emailTemplates", {
    workspaceId,
    name: "Invoice Follow-Up Reminder",
    audience: "brand",
    stage: "follow_up",
    isActive: true,
    subject: "Friendly reminder: invoice for {{campaign.title}}",
    body: `Hi {{brand.contactName}},

Checking in on the open invoice for {{campaign.title}} with {{brand.name}}.

Please share an updated payment date when convenient, or let us know if your finance team needs a copy re-sent.

Best regards,
Finance & Partnerships`,
    notes: "Used for overdue or approaching invoice due dates.",
    updatedAt: now - DAY_MS,
  });

  // 4 fictional brands (@example.com only)
  const northstarId = await ctx.db.insert("brands", {
    workspaceId,
    name: "Northstar Botanicals",
    website: "https://northstar-botanicals.example.com",
    industry: "Skincare",
    subNiche: "Clean Beauty",
    region: "DACH & UK",
    contactName: "Maya Chen",
    contactTitle: "Head of Brand Marketing",
    contactEmail: "maya.chen@example.com",
    status: "active_client",
    replyStatus: "replied",
    lastInteractionAt: now - DAY_MS,
    emailTemplateId: brandProposalTemplateId,
    notes:
      "Recurring skincare partner focused on TikTok and Instagram Reel product storytelling.",
    updatedAt: now - DAY_MS,
  });

  const kestrelId = await ctx.db.insert("brands", {
    workspaceId,
    name: "Kestrel Outdoor Gear",
    website: "https://kestrel-outdoor.example.com",
    industry: "Outdoor Apparel",
    subNiche: "Trail Running",
    region: "EU",
    contactName: "Jonas Weber",
    contactTitle: "Growth Partnerships Lead",
    contactEmail: "jonas.weber@example.com",
    status: "active_client",
    replyStatus: "replied",
    lastInteractionAt: now - 2 * DAY_MS,
    emailTemplateId: brandProposalTemplateId,
    notes: "Prefers multi-post creator bundles with 60-day paid usage rights.",
    updatedAt: now - 2 * DAY_MS,
  });

  const lumenId = await ctx.db.insert("brands", {
    workspaceId,
    name: "Lumen Audio Labs",
    website: "https://lumen-audio.example.com",
    industry: "Consumer Tech",
    subNiche: "Headphones & Microphones",
    region: "Global",
    contactName: "Priya Nair",
    contactTitle: "Creator Partnerships Manager",
    contactEmail: "priya.nair@example.com",
    status: "negotiation",
    replyStatus: "replied",
    lastInteractionAt: now - 4 * DAY_MS,
    emailTemplateId: brandProposalTemplateId,
    notes: "Evaluating YouTube desk-setup reviews for upcoming wireless headset.",
    updatedAt: now - 4 * DAY_MS,
  });

  await ctx.db.insert("brands", {
    workspaceId,
    name: "Verve Matcha Co.",
    website: "https://verve-matcha.example.com",
    industry: "Food & Beverage",
    subNiche: "Functional Drinks",
    region: "UK & Netherlands",
    contactName: "Elena Morales",
    contactTitle: "Marketing Director",
    contactEmail: "elena.morales@example.com",
    status: "proposal_sent",
    replyStatus: "contacted",
    lastInteractionAt: now - 5 * DAY_MS,
    emailTemplateId: brandProposalTemplateId,
    notes: "Interested in Q2 morning-routine creator seeding.",
    updatedAt: now - 5 * DAY_MS,
  });

  // 6 fictional creators across Instagram, TikTok, and YouTube
  const lenaId = await ctx.db.insert("creators", {
    workspaceId,
    displayName: "Lena Park",
    legalName: "Lena Park",
    contactEmail: "lena.park@example.com",
    profileUrl: "https://instagram.example.com/lenapark",
    platform: "instagram",
    categories: ["beauty", "lifestyle"],
    country: "Germany",
    followers: 184_000,
    averageViews: 42_000,
    engagementRate: 4.6,
    typicalPayout: 3_600,
    typicalProfitMargin: 30,
    status: "onboarded",
    emailTemplateId: creatorPitchTemplateId,
    notes: "Consistent high-retention Reels with strong skincare conversion.",
    updatedAt: now - 2 * DAY_MS,
  });

  const devonId = await ctx.db.insert("creators", {
    workspaceId,
    displayName: "Devon Brooks",
    legalName: "Devon Brooks",
    contactEmail: "devon.brooks@example.com",
    profileUrl: "https://tiktok.example.com/@devonbrooks",
    platform: "tiktok",
    categories: ["fitness", "lifestyle"],
    country: "United Kingdom",
    followers: 310_000,
    averageViews: 88_000,
    engagementRate: 6.1,
    typicalPayout: 4_300,
    typicalProfitMargin: 32,
    status: "onboarded",
    emailTemplateId: creatorPitchTemplateId,
    notes: "Outdoor running and hybrid training content; fast turnaround.",
    updatedAt: now - DAY_MS,
  });

  const sofiaId = await ctx.db.insert("creators", {
    workspaceId,
    displayName: "Sofia Rossi",
    legalName: "Sofia Rossi",
    contactEmail: "sofia.rossi@example.com",
    profileUrl: "https://instagram.example.com/sofiarossi",
    platform: "instagram",
    categories: ["fashion", "travel"],
    country: "Italy",
    followers: 142_000,
    averageViews: 31_000,
    engagementRate: 3.9,
    typicalPayout: 2_500,
    typicalProfitMargin: 34,
    status: "vetted",
    emailTemplateId: creatorPitchTemplateId,
    notes: "Minimalist editorial aesthetic ideal for beauty and lifestyle launches.",
    updatedAt: now - 3 * DAY_MS,
  });

  const tariqId = await ctx.db.insert("creators", {
    workspaceId,
    displayName: "Tariq Hassan",
    legalName: "Tariq Hassan",
    contactEmail: "tariq.hassan@example.com",
    profileUrl: "https://youtube.example.com/@tariqhassan",
    platform: "youtube",
    categories: ["tech", "gaming"],
    country: "Netherlands",
    followers: 265_000,
    averageViews: 74_000,
    engagementRate: 5.2,
    typicalPayout: 4_100,
    typicalProfitMargin: 31,
    status: "onboarded",
    emailTemplateId: creatorPitchTemplateId,
    notes: "In-depth audio gear benchmarks with strong watch time.",
    updatedAt: now - 4 * DAY_MS,
  });

  const hannahId = await ctx.db.insert("creators", {
    workspaceId,
    displayName: "Hannah Kim",
    legalName: "Hannah Kim",
    contactEmail: "hannah.kim@example.com",
    profileUrl: "https://tiktok.example.com/@hannahkim",
    platform: "tiktok",
    categories: ["beauty", "food"],
    country: "France",
    followers: 96_000,
    averageViews: 29_000,
    engagementRate: 7.3,
    typicalPayout: 2_900,
    typicalProfitMargin: 34,
    status: "replied",
    emailTemplateId: creatorPitchTemplateId,
    notes: "High comment engagement on morning routine shorts.",
    updatedAt: now - DAY_MS,
  });

  const lucasId = await ctx.db.insert("creators", {
    workspaceId,
    displayName: "Lucas Meyer",
    legalName: "Lucas Meyer",
    contactEmail: "lucas.meyer@example.com",
    profileUrl: "https://youtube.example.com/@lucasmeyer",
    platform: "youtube",
    categories: ["travel", "fitness"],
    country: "Germany",
    followers: 118_000,
    averageViews: 36_000,
    engagementRate: 4.1,
    typicalPayout: 3_800,
    typicalProfitMargin: 31,
    status: "contacted",
    emailTemplateId: creatorPitchTemplateId,
    notes: "Long-form alpine trail vlogs with high sponsor trust.",
    updatedAt: now - 6 * DAY_MS,
  });

  // 3 campaigns (1 flagship with live Brand Shortlist Portal enabled)
  const portalSlug = await resolveUniquePortalSlug(
    ctx,
    "northstar-glow-launch",
  );
  const portalToken = generatePortalToken();

  const flagshipCampaignId = await ctx.db.insert("campaigns", {
    workspaceId,
    brandId: northstarId,
    title: "Q1 Botanical Glow Launch",
    objective:
      "Drive product-page visits and creator-led conversion across DACH and UK markets for the new barrier-repair serum.",
    portalSlug,
    portalEnabled: true,
    portalToken,
    totalBudget: 24_000,
    currencyCode,
    startDate: relativeIsoDate(-14, now),
    endDate: relativeIsoDate(45, now),
    status: "active",
    updatedAt: now - DAY_MS,
  });

  const trailCampaignId = await ctx.db.insert("campaigns", {
    workspaceId,
    brandId: kestrelId,
    title: "Spring Trail Series",
    objective:
      "Showcase ultra-light running shells through authentic multi-day trail testing clips.",
    portalEnabled: false,
    totalBudget: 18_500,
    currencyCode,
    startDate: relativeIsoDate(-7, now),
    endDate: relativeIsoDate(38, now),
    status: "active",
    updatedAt: now - 2 * DAY_MS,
  });

  const studioCampaignId = await ctx.db.insert("campaigns", {
    workspaceId,
    brandId: lumenId,
    title: "Studio Sound Creator Preview",
    objective:
      "Seed early creator reviews ahead of retail launch with YouTube audio comparisons.",
    portalEnabled: false,
    totalBudget: 12_000,
    currencyCode,
    startDate: relativeIsoDate(10, now),
    endDate: relativeIsoDate(60, now),
    status: "drafting",
    updatedAt: now - 3 * DAY_MS,
  });

  // 7 deals spanning all 7 Kanban workflow stages + mixed shortlist & invoice statuses
  const dealCompletedId = await ctx.db.insert("deals", {
    workspaceId,
    campaignId: flagshipCampaignId,
    creatorId: lenaId,
    name: "Lena Park — Glow Launch Reel",
    brandPrice: 5_200,
    creatorPayout: 3_600,
    agencyMargin: computeAgencyMargin(5_200, 3_600),
    invoiceNumber: "INV-2026-101",
    invoiceStatus: "paid",
    invoiceDueDate: relativeIsoDate(-25, now),
    invoicePaidAt: relativeIsoDate(-20, now),
    shortlistStatus: "brand_approved",
    brandFeedback:
      "Strong hook in the first 3 seconds and clean product framing. Approved for paid usage.",
    workflowStatus: "completed",
    deliverablesSummary: "1x Instagram Reel + 3x Story frames",
    paymentTerms: "Net 30",
    usageRights: "60-day paid social",
    updatedAt: now - 2 * DAY_MS,
  });

  await ctx.db.insert("deals", {
    workspaceId,
    campaignId: flagshipCampaignId,
    creatorId: hannahId,
    name: "Hannah Kim — Morning Serum Routine",
    brandPrice: 4_400,
    creatorPayout: 2_900,
    agencyMargin: computeAgencyMargin(4_400, 2_900),
    invoiceNumber: "INV-2026-104",
    invoiceStatus: "sent",
    invoiceDueDate: relativeIsoDate(14, now),
    shortlistStatus: "brand_approved",
    brandFeedback:
      "Love the routine pacing. Please pin the link sticker for 48 hours after posting.",
    workflowStatus: "live",
    deliverablesSummary: "2x TikTok videos with pinned link",
    paymentTerms: "Net 30",
    usageRights: "30-day organic boost",
    updatedAt: now - DAY_MS,
  });

  const dealDraftReceivedId = await ctx.db.insert("deals", {
    workspaceId,
    campaignId: flagshipCampaignId,
    creatorId: sofiaId,
    name: "Sofia Rossi — Editorial Glow Reel",
    brandPrice: 3_800,
    creatorPayout: 2_500,
    agencyMargin: computeAgencyMargin(3_800, 2_500),
    invoiceNumber: "INV-2026-107",
    invoiceStatus: "generated",
    invoiceDueDate: relativeIsoDate(21, now),
    shortlistStatus: "proposed",
    workflowStatus: "draft_received",
    deliverablesSummary: "1x Instagram Reel + 4x static images",
    paymentTerms: "Net 30",
    usageRights: "60-day paid social",
    updatedAt: now - DAY_MS,
  });

  await ctx.db.insert("deals", {
    workspaceId,
    campaignId: flagshipCampaignId,
    creatorId: devonId,
    name: "Devon Brooks — Active Skincare Test",
    brandPrice: 3_200,
    creatorPayout: 2_200,
    agencyMargin: computeAgencyMargin(3_200, 2_200),
    invoiceStatus: "not_needed",
    shortlistStatus: "rejected",
    brandFeedback:
      "Great reach and engagement, though audience skews away from skincare for this launch.",
    workflowStatus: "drafting",
    deliverablesSummary: "1x TikTok GRWM clip",
    paymentTerms: "Net 30",
    updatedAt: now - 4 * DAY_MS,
  });

  const dealOverdueId = await ctx.db.insert("deals", {
    workspaceId,
    campaignId: trailCampaignId,
    creatorId: devonId,
    name: "Devon Brooks — Ridge Shell Run",
    brandPrice: 6_400,
    creatorPayout: 4_300,
    agencyMargin: computeAgencyMargin(6_400, 4_300),
    invoiceNumber: "INV-2026-098",
    invoiceStatus: "overdue",
    invoiceDueDate: relativeIsoDate(-12, now),
    shortlistStatus: "brand_approved",
    brandFeedback: "Confirmed for weekend ridge run shoot.",
    workflowStatus: "product_shipped",
    deliverablesSummary: "2x TikTok test clips + 1x raw B-roll pack",
    paymentTerms: "Net 15",
    usageRights: "60-day paid social",
    updatedAt: now - DAY_MS,
  });

  const dealSignedId = await ctx.db.insert("deals", {
    workspaceId,
    campaignId: trailCampaignId,
    creatorId: lucasId,
    name: "Lucas Meyer — Alpine Trail Vlog",
    brandPrice: 5_500,
    creatorPayout: 3_800,
    agencyMargin: computeAgencyMargin(5_500, 3_800),
    invoiceStatus: "draft",
    invoiceDueDate: relativeIsoDate(30, now),
    shortlistStatus: "brand_approved",
    workflowStatus: "contract_signed",
    deliverablesSummary: "1x YouTube integration (90 seconds)",
    paymentTerms: "Net 30",
    exclusivity: "30 days outdoor apparel",
    updatedAt: now - 3 * DAY_MS,
  });

  const dealContractSentId = await ctx.db.insert("deals", {
    workspaceId,
    campaignId: studioCampaignId,
    creatorId: tariqId,
    name: "Tariq Hassan — Headset Review",
    brandPrice: 6_000,
    creatorPayout: 4_100,
    agencyMargin: computeAgencyMargin(6_000, 4_100),
    invoiceStatus: "draft",
    invoiceDueDate: relativeIsoDate(35, now),
    shortlistStatus: "proposed",
    workflowStatus: "contract_sent",
    deliverablesSummary: "1x dedicated YouTube audio review",
    paymentTerms: "Net 30",
    usageRights: "90-day website embed",
    updatedAt: now - 2 * DAY_MS,
  });

  // 3 contracts
  await ctx.db.insert("contracts", {
    workspaceId,
    dealId: dealCompletedId,
    title: "Glow Launch Agreement — Lena Park",
    contractType: "light_agreement",
    status: "signed",
    signerType: "creator",
    signerName: "Lena Park",
    signerEmail: "lena.park@example.com",
    sentAt: now - 28 * DAY_MS,
    signedAt: now - 26 * DAY_MS,
    version: "v1.0",
    notes: "Executed prior to campaign kickoff.",
    updatedAt: now - 26 * DAY_MS,
  });

  await ctx.db.insert("contracts", {
    workspaceId,
    dealId: dealSignedId,
    title: "Trail Series Agreement — Lucas Meyer",
    contractType: "light_agreement",
    status: "signed",
    signerType: "creator",
    signerName: "Lucas Meyer",
    signerEmail: "lucas.meyer@example.com",
    sentAt: now - 9 * DAY_MS,
    signedAt: now - 6 * DAY_MS,
    version: "v1.1",
    notes: "Includes 30-day category exclusivity clause.",
    updatedAt: now - 6 * DAY_MS,
  });

  await ctx.db.insert("contracts", {
    workspaceId,
    dealId: dealContractSentId,
    title: "Studio Sound Pre-Release NDA — Tariq Hassan",
    contractType: "nda",
    status: "sent",
    signerType: "creator",
    signerName: "Tariq Hassan",
    signerEmail: "tariq.hassan@example.com",
    sentAt: now - 2 * DAY_MS,
    version: "v1.0",
    notes: "Embargo runs until retail announcement date.",
    updatedAt: now - 2 * DAY_MS,
  });

  // 5 tasks
  await ctx.db.insert("tasks", {
    workspaceId,
    campaignId: trailCampaignId,
    dealId: dealOverdueId,
    assigneeUserId: userId,
    title: "Follow up on overdue Trail Series invoice",
    status: "todo",
    priority: "urgent",
    dueDate: relativeIsoDate(-2, now),
    body: "Invoice INV-2026-098 passed Net 15 terms. Confirm payout date with finance.",
    updatedAt: now - DAY_MS,
  });

  await ctx.db.insert("tasks", {
    workspaceId,
    campaignId: flagshipCampaignId,
    dealId: dealDraftReceivedId,
    assigneeUserId: userId,
    title: "Review Sofia Rossi Reel rough cut",
    status: "in_progress",
    priority: "high",
    dueDate: relativeIsoDate(2, now),
    body: "Verify serum close-up lighting and disclosure tag before sharing with brand.",
    updatedAt: now - DAY_MS,
  });

  await ctx.db.insert("tasks", {
    workspaceId,
    campaignId: trailCampaignId,
    dealId: dealOverdueId,
    assigneeUserId: userId,
    title: "Confirm delivery tracking for Trail Series kit",
    status: "todo",
    priority: "normal",
    dueDate: relativeIsoDate(4, now),
    body: "Ensure Devon received the medium running shell before weekend filming.",
    updatedAt: now - 2 * DAY_MS,
  });

  await ctx.db.insert("tasks", {
    workspaceId,
    campaignId: flagshipCampaignId,
    assigneeUserId: userId,
    title: "Share live Glow Launch shortlist link with Maya",
    status: "todo",
    priority: "high",
    dueDate: relativeIsoDate(1, now),
    body: "Ask Northstar Botanicals to finalize feedback on Sofia Rossi.",
    updatedAt: now - DAY_MS,
  });

  await ctx.db.insert("tasks", {
    workspaceId,
    campaignId: trailCampaignId,
    dealId: dealSignedId,
    assigneeUserId: userId,
    title: "Send countersigned agreement copy to Lucas",
    status: "done",
    priority: "normal",
    dueDate: relativeIsoDate(-3, now),
    body: "Delivered final executed PDF and campaign kickoff schedule.",
    updatedAt: now - 3 * DAY_MS,
  });

  // 2 AI email drafts
  await ctx.db.insert("aiDrafts", {
    workspaceId,
    audience: "brand",
    brandId: northstarId,
    campaignId: flagshipCampaignId,
    emailTemplateId: brandProposalTemplateId,
    recipientName: "Maya Chen",
    recipientEmail: "maya.chen@example.com",
    subject: "Shortlist update for Q1 Botanical Glow Launch",
    body: `Hi Maya,

Your live shortlist for Q1 Botanical Glow Launch is ready for review. Lena Park is already completed and Hannah Kim is live, while Sofia Rossi's Reel rough cut is waiting for final sign-off.

Open the review portal whenever convenient to leave approval notes directly on each card.

Best regards,
Partnerships Team`,
    status: "draft",
    createdByUserId: userId,
    updatedAt: now - DAY_MS,
  });

  await ctx.db.insert("aiDrafts", {
    workspaceId,
    audience: "creator",
    creatorId: tariqId,
    campaignId: studioCampaignId,
    emailTemplateId: creatorPitchTemplateId,
    recipientName: "Tariq Hassan",
    recipientEmail: "tariq.hassan@example.com",
    subject: "NDA and review timeline — Studio Sound Creator Preview",
    body: `Hi Tariq,

Thanks for confirming interest in Studio Sound Creator Preview with Lumen Audio Labs. We have sent over the pre-release NDA so we can dispatch the early headset unit right after signature.

Let us know if you have any questions on the timeline.

Best regards,
Partnerships Team`,
    status: "sent",
    sentAt: now - 2 * DAY_MS,
    createdByUserId: userId,
    updatedAt: now - 2 * DAY_MS,
  });

  return {
    portalSlug,
    portalPath: `/portal/${portalSlug}?token=${portalToken}`,
    flagshipCampaignId,
  };
}

export const createDemoWorkspace = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    const name = "Bloomshine Demo Agency";
    const slug = await resolveUniqueWorkspaceSlug(ctx, name);

    const workspaceId = await ctx.db.insert("workspaces", {
      name,
      slug,
      currencyCode: "EUR",
      ownerUserId: user._id,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("workspaceMembers", {
      workspaceId,
      userId: user._id,
      role: "owner",
      joinedAt: now,
    });

    const seeded = await seedWorkspaceFixtures(ctx, workspaceId, user._id);
    return {
      workspaceId,
      ...seeded,
    };
  },
});

export const seedCurrentWorkspace = mutation({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireWorkspaceAdmin(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    if (!workspace) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Workspace not found",
      });
    }

    await assertWorkspaceEmpty(ctx, args.workspaceId);
    const seeded = await seedWorkspaceFixtures(ctx, args.workspaceId, user._id);
    return {
      workspaceId: args.workspaceId,
      ...seeded,
    };
  },
});

export const resetDemoWorkspace = mutation({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireWorkspaceAdmin(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    if (!workspace) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Workspace not found",
      });
    }
    if (workspace.isDemo !== true) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Only demo sandbox workspaces can be reset.",
      });
    }

    await clearWorkspaceRecords(ctx, args.workspaceId);
    const seeded = await seedWorkspaceFixtures(ctx, args.workspaceId, user._id);
    await ctx.db.patch("workspaces", args.workspaceId, {
      updatedAt: Date.now(),
    });
    return {
      workspaceId: args.workspaceId,
      ...seeded,
    };
  },
});
