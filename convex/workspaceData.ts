import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireWorkspaceMember } from "./lib/auth";

const OPTIONS_LIMIT = 200;

export const getOptions = query({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);

    const [brands, creators, campaigns, deals, emailTemplates, memberships] =
      await Promise.all([
        ctx.db
          .query("brands")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(OPTIONS_LIMIT),
        ctx.db
          .query("creators")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(OPTIONS_LIMIT),
        ctx.db
          .query("campaigns")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(OPTIONS_LIMIT),
        ctx.db
          .query("deals")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(OPTIONS_LIMIT),
        ctx.db
          .query("emailTemplates")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .order("desc")
          .take(OPTIONS_LIMIT),
        ctx.db
          .query("workspaceMembers")
          .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
          .take(100),
      ]);

    const memberUsers = await Promise.all(
      memberships.map(async (membership) => {
        const user = await ctx.db.get("users", membership.userId);
        return user
          ? {
              userId: user._id,
              name: user.name,
              email: user.email,
              role: membership.role,
            }
          : null;
      }),
    );

    return {
      brands: brands.map((b) => ({
        _id: b._id,
        name: b.name,
        contactName: b.contactName,
        contactEmail: b.contactEmail,
        industry: b.industry,
        website: b.website,
      })),
      creators: creators.map((c) => ({
        _id: c._id,
        displayName: c.displayName,
        legalName: c.legalName,
        contactEmail: c.contactEmail,
        platform: c.platform,
        followers: c.followers,
        engagementRate: c.engagementRate,
        typicalPayout: c.typicalPayout,
        mediaKitUrl: c.mediaKitUrl,
      })),
      campaigns: campaigns.map((c) => ({
        _id: c._id,
        brandId: c.brandId,
        title: c.title,
        objective: c.objective,
        currencyCode: c.currencyCode,
        status: c.status,
        portalEnabled: c.portalEnabled,
        portalSlug: c.portalSlug,
        portalToken: c.portalToken,
      })),
      deals: deals.map((d) => ({
        _id: d._id,
        campaignId: d.campaignId,
        creatorId: d.creatorId,
        name: d.name,
        brandPrice: d.brandPrice,
        creatorPayout: d.creatorPayout,
        agencyMargin: d.agencyMargin,
        deliverablesSummary: d.deliverablesSummary,
        timelines: d.timelines,
        paymentTerms: d.paymentTerms,
      })),
      emailTemplates: emailTemplates.map((t) => ({
        _id: t._id,
        name: t.name,
        audience: t.audience,
      })),
      members: memberUsers.filter(
        (m): m is NonNullable<typeof m> => m !== null,
      ),
    };
  },
});
