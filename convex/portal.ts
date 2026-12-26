import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";

const PORTAL_DEALS_LIMIT = 200;
const MAX_FEEDBACK_LENGTH = 2_000;

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function isPortalAuthorized(
  campaign: Doc<"campaigns"> | null,
  token: string,
): campaign is Doc<"campaigns"> {
  if (!campaign || campaign.portalEnabled !== true) {
    return false;
  }
  const storedToken = campaign.portalToken?.trim();
  if (!storedToken) {
    return false;
  }
  return constantTimeEquals(storedToken, token.trim());
}

export const getBySlug = query({
  args: {
    slug: v.string(),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const slug = args.slug.trim();
    const token = args.token.trim();
    if (!slug || !token) {
      return { ok: false as const, reason: "unavailable" as const };
    }

    const campaign = await ctx.db
      .query("campaigns")
      .withIndex("by_portal_slug", (q) => q.eq("portalSlug", slug))
      .first();

    if (!isPortalAuthorized(campaign, token)) {
      return { ok: false as const, reason: "unavailable" as const };
    }

    const [brand, workspace, rawDeals] = await Promise.all([
      ctx.db.get("brands", campaign.brandId),
      ctx.db.get("workspaces", campaign.workspaceId),
      ctx.db
        .query("deals")
        .withIndex("by_workspace_campaign", (q) =>
          q.eq("workspaceId", campaign.workspaceId).eq("campaignId", campaign._id),
        )
        .order("desc")
        .take(PORTAL_DEALS_LIMIT),
    ]);

    const deals = await Promise.all(
      rawDeals.map(async (deal) => {
        const creator = await ctx.db.get("creators", deal.creatorId);
        // Strict public projection: omit creatorPayout, agencyMargin, contactEmail,
        // shippingAddress, invoiceStorageId, invoiceNumber, and internal notes.
        return {
          dealId: deal._id,
          name: deal.name,
          workflowStatus: deal.workflowStatus,
          shortlistStatus: deal.shortlistStatus,
          brandPrice: deal.brandPrice,
          deliverablesSummary: deal.deliverablesSummary,
          timelines: deal.timelines,
          usageRights: deal.usageRights,
          exclusivity: deal.exclusivity,
          brandFeedback: deal.brandFeedback,
          creator: creator
            ? {
                displayName: creator.displayName,
                platform: creator.platform,
                profileUrl: creator.profileUrl,
                categories: creator.categories,
                country: creator.country,
                followers: creator.followers,
                averageViews: creator.averageViews,
                engagementRate: creator.engagementRate,
                cpm: creator.cpm,
                mediaKitUrl: creator.mediaKitUrl,
              }
            : null,
        };
      }),
    );

    return {
      ok: true as const,
      agencyName: workspace?.name ?? "Bloomshine Revenue Ops",
      campaign: {
        title: campaign.title,
        objective: campaign.objective,
        briefUrl: campaign.briefUrl,
        currencyCode: campaign.currencyCode,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        status: campaign.status,
      },
      brand: brand
        ? {
            name: brand.name,
            website: brand.website,
            industry: brand.industry,
          }
        : null,
      deals,
    };
  },
});

export const submitDecision = mutation({
  args: {
    slug: v.string(),
    token: v.string(),
    dealId: v.id("deals"),
    decision: v.union(v.literal("brand_approved"), v.literal("rejected")),
    feedback: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const slug = args.slug.trim();
    const token = args.token.trim();
    if (!slug || !token) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "This shortlist portal link is invalid or no longer active.",
      });
    }

    const campaign = await ctx.db
      .query("campaigns")
      .withIndex("by_portal_slug", (q) => q.eq("portalSlug", slug))
      .first();

    if (!isPortalAuthorized(campaign, token)) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "This shortlist portal link is invalid or no longer active.",
      });
    }

    const deal = await ctx.db.get("deals", args.dealId);
    if (
      !deal ||
      deal.workspaceId !== campaign.workspaceId ||
      deal.campaignId !== campaign._id
    ) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Shortlisted deal not found on this campaign.",
      });
    }

    const trimmedFeedback = args.feedback?.trim();
    if (trimmedFeedback && trimmedFeedback.length > MAX_FEEDBACK_LENGTH) {
      throw new ConvexError({
        code: "VALIDATION",
        message: `Feedback must be ${MAX_FEEDBACK_LENGTH} characters or fewer.`,
      });
    }

    await ctx.db.patch("deals", deal._id, {
      shortlistStatus: args.decision,
      brandFeedback: trimmedFeedback || undefined,
      updatedAt: Date.now(),
    });

    return {
      dealId: deal._id,
      shortlistStatus: args.decision,
    };
  },
});
