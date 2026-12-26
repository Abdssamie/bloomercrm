import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireWorkspaceMember } from "./lib/auth";

const SEARCH_ENTITY_LIMIT = 5;

export const globalSearch = query({
  args: {
    workspaceId: v.id("workspaces"),
    term: v.string(),
  },
  handler: async (ctx, args) => {
    await requireWorkspaceMember(ctx, args.workspaceId);
    const trimmed = args.term.trim();
    if (trimmed.length < 2) {
      return {
        brands: [],
        creators: [],
        campaigns: [],
      };
    }

    const [brands, creators, campaigns] = await Promise.all([
      ctx.db
        .query("brands")
        .withSearchIndex("search_name", (q) =>
          q.search("name", trimmed).eq("workspaceId", args.workspaceId),
        )
        .take(SEARCH_ENTITY_LIMIT),
      ctx.db
        .query("creators")
        .withSearchIndex("search_display_name", (q) =>
          q.search("displayName", trimmed).eq("workspaceId", args.workspaceId),
        )
        .take(SEARCH_ENTITY_LIMIT),
      ctx.db
        .query("campaigns")
        .withSearchIndex("search_title", (q) =>
          q.search("title", trimmed).eq("workspaceId", args.workspaceId),
        )
        .take(SEARCH_ENTITY_LIMIT),
    ]);

    return {
      brands: brands.map((brand) => ({
        _id: brand._id,
        name: brand.name,
        status: brand.status,
        industry: brand.industry,
      })),
      creators: creators.map((creator) => ({
        _id: creator._id,
        displayName: creator.displayName,
        platform: creator.platform,
        status: creator.status,
      })),
      campaigns: campaigns.map((campaign) => ({
        _id: campaign._id,
        title: campaign.title,
        status: campaign.status,
        currencyCode: campaign.currencyCode,
        portalEnabled: campaign.portalEnabled ?? false,
      })),
    };
  },
});
