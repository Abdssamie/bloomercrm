import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  FirecrawlClient,
  type FirecrawlDocument,
  type SearchResult,
} from "@firecrawl/firecrawl-convex";
import { generateText } from "ai";
import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, env } from "./_generated/server";
import { composio } from "./composio";
import {
  renderEmailTemplate,
  type EmailRenderContext,
} from "./lib/emailTemplates";
import { captureConvexException } from "./lib/sentry";
import {
  extractDomain,
  findVerifiedBrandEmail,
  isTregConfigured,
  lookupBrandMetaAds,
  lookupInstagramProfile,
  lookupTikTokProfile,
  lookupYouTubeChannel,
  type BrandMetaAdsResult,
  type SocialProfileLookupResult,
  type VerifiedBrandEmailResult,
} from "./lib/treg";
import { aiDraftAudienceValidator } from "./lib/validators";

const firecrawl = new FirecrawlClient(components.firecrawl);

const GEMINI_MODEL_ID = "gemini-3-flash-preview";
const LLM_TIMEOUT_MS = 20_000;
const MAX_SCRAPE_CHARS = 3_500;
const MAX_TOTAL_RESEARCH_CHARS = 8_000;
const CACHE_ONE_HOUR_MS = 3_600_000;

export interface EnrichmentSuggestion {
  field: string;
  label: string;
  currentValue?: string;
  suggestedValue: string;
  sourceUrl?: string;
}

export interface ResearchSource {
  title: string;
  url: string;
}

interface ResearchPage {
  title: string;
  url: string;
  description?: string;
  markdown: string;
  extractedJson?: Record<string, unknown>;
}

function isSafeHttpUrl(raw: string | undefined): raw is string {
  if (!raw) {
    return false;
  }
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function normalizeUrl(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return isSafeHttpUrl(withScheme) ? withScheme : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function toResearchPageFromDocument(
  doc: FirecrawlDocument,
  fallbackUrl?: string,
): ResearchPage | null {
  const url =
    doc.metadata?.sourceURL?.trim() ||
    doc.metadata?.url?.trim() ||
    fallbackUrl;
  if (!isSafeHttpUrl(url)) {
    return null;
  }
  const title = doc.metadata?.title?.trim() || url;
  const description = doc.metadata?.description?.trim();
  const markdown = (doc.markdown ?? description ?? "").slice(0, MAX_SCRAPE_CHARS);
  return {
    title,
    url,
    description,
    markdown,
    extractedJson: asRecord(doc.json),
  };
}

function toResearchPageFromSearchItem(
  item: SearchResult | FirecrawlDocument,
): ResearchPage | null {
  const doc = item as FirecrawlDocument;
  const searchItem = item as SearchResult;
  const url =
    (typeof searchItem.url === "string" ? searchItem.url.trim() : undefined) ||
    doc.metadata?.sourceURL?.trim() ||
    doc.metadata?.url?.trim();
  if (!isSafeHttpUrl(url)) {
    return null;
  }
  const title =
    (typeof searchItem.title === "string" && searchItem.title.trim()) ||
    doc.metadata?.title?.trim() ||
    url;
  const description =
    (typeof searchItem.description === "string" &&
      searchItem.description.trim()) ||
    doc.metadata?.description?.trim();
  const markdown = (
    (typeof doc.markdown === "string" ? doc.markdown : undefined) ??
    description ??
    ""
  ).slice(0, MAX_SCRAPE_CHARS);
  return {
    title,
    url,
    description,
    markdown,
    extractedJson: asRecord(doc.json),
  };
}

function dedupePages(pages: ResearchPage[]): ResearchPage[] {
  const seen = new Set<string>();
  const unique: ResearchPage[] = [];
  for (const page of pages) {
    if (seen.has(page.url)) {
      continue;
    }
    seen.add(page.url);
    unique.push(page);
  }
  return unique.slice(0, 5);
}

function formatResearchDigest(pages: ResearchPage[]): string {
  let remaining = MAX_TOTAL_RESEARCH_CHARS;
  const sections: string[] = [];
  for (const page of pages) {
    if (remaining <= 200) {
      break;
    }
    const header = `SOURCE: ${page.title} (${page.url})`;
    const body =
      (page.description ? `${page.description}\n` : "") + page.markdown;
    const clipped = body.slice(
      0,
      Math.min(2_000, remaining - header.length - 10),
    );
    sections.push(`${header}\n${clipped}`);
    remaining -= header.length + clipped.length + 10;
  }
  return sections.join("\n\n---\n\n");
}

function stripJsonCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function callGeminiJson(
  systemPrompt: string,
  userPrompt: string,
): Promise<{ data: Record<string, unknown>; model: string } | null> {
  const apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  try {
    const google = createGoogleGenerativeAI({ apiKey });
    const result = await generateText({
      model: google(GEMINI_MODEL_ID),
      system: `${systemPrompt}\nRespond with valid JSON only, without markdown fences.`,
      prompt: userPrompt,
      temperature: 0.2,
      abortSignal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
    const content = result.text.trim();
    if (!content) {
      return null;
    }
    const parsed: unknown = JSON.parse(stripJsonCodeFence(content));
    const record = asRecord(parsed);
    if (!record) {
      return null;
    }
    return {
      data: record,
      model: GEMINI_MODEL_ID,
    };
  } catch (error) {
    await captureConvexException(error, {
      action: "callGeminiJson",
      partner: "google",
      tags: { model: GEMINI_MODEL_ID },
    });
    return null;
  }
}

function readStringField(
  obj: Record<string, unknown>,
  key: string,
): string | undefined {
  if (!Object.hasOwn(obj, key)) {
    return undefined;
  }
  const value = obj[key];
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

function readSourceUrlMap(
  obj: Record<string, unknown>,
): Record<string, string> {
  const raw = Object.hasOwn(obj, "sources") ? obj.sources : undefined;
  const record = asRecord(raw);
  if (!record) {
    return {};
  }
  const map: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string" && isSafeHttpUrl(value)) {
      map[key] = value;
    }
  }
  return map;
}

function extractBrandFromPages(
  pages: ResearchPage[],
  existingWebsite?: string,
): {
  values: Record<string, string>;
  sourceByField: Record<string, string>;
} {
  const values: Record<string, string> = {};
  const sourceByField: Record<string, string> = {};

  const socialHosts = [
    "instagram.com",
    "linkedin.com",
    "facebook.com",
    "x.com",
    "twitter.com",
    "tiktok.com",
    "youtube.com",
  ];

  // Prefer Firecrawl v2 structured JSON extraction when available on scraped pages.
  for (const page of pages) {
    if (!page.extractedJson) {
      continue;
    }
    for (const key of [
      "website",
      "industry",
      "subNiche",
      "region",
      "instagramUrl",
      "linkedInUrl",
      "notes",
    ]) {
      const val = readStringField(page.extractedJson, key);
      if (val && !values[key]) {
        values[key] = val;
        sourceByField[key] = page.url;
      }
    }
  }

  for (const page of pages) {
    let host = "";
    try {
      host = new URL(page.url).hostname.toLowerCase();
    } catch {
      continue;
    }

    if (host.includes("instagram.com") && !values.instagramUrl) {
      values.instagramUrl = page.url;
      sourceByField.instagramUrl = page.url;
    } else if (host.includes("linkedin.com") && !values.linkedInUrl) {
      values.linkedInUrl = page.url;
      sourceByField.linkedInUrl = page.url;
    } else if (
      !existingWebsite &&
      !values.website &&
      !socialHosts.some((social) => host.includes(social))
    ) {
      values.website = new URL(page.url).origin;
      sourceByField.website = page.url;
    }

    if (!values.notes && page.description && page.description.length > 25) {
      values.notes = page.description.slice(0, 400);
      sourceByField.notes = page.url;
    }
  }

  return { values, sourceByField };
}

function extractCreatorFromPages(pages: ResearchPage[]): {
  values: Record<string, string>;
  sourceByField: Record<string, string>;
} {
  const values: Record<string, string> = {};
  const sourceByField: Record<string, string> = {};

  for (const page of pages) {
    if (!page.extractedJson) {
      continue;
    }
    for (const key of [
      "profileUrl",
      "country",
      "followers",
      "averageViews",
      "engagementRate",
      "mediaKitUrl",
      "notes",
    ]) {
      const val = readStringField(page.extractedJson, key);
      if (val && !values[key]) {
        values[key] = val;
        sourceByField[key] = page.url;
      }
    }
  }

  for (const page of pages) {
    const lowerUrl = page.url.toLowerCase();
    if (
      !values.profileUrl &&
      (lowerUrl.includes("instagram.com") ||
        lowerUrl.includes("tiktok.com") ||
        lowerUrl.includes("youtube.com") ||
        lowerUrl.includes("twitch.tv") ||
        lowerUrl.includes("x.com"))
    ) {
      values.profileUrl = page.url;
      sourceByField.profileUrl = page.url;
    }
    if (
      !values.mediaKitUrl &&
      (lowerUrl.includes("mediakit") ||
        lowerUrl.includes("media-kit") ||
        lowerUrl.includes("beacons.ai") ||
        lowerUrl.includes("linktr.ee"))
    ) {
      values.mediaKitUrl = page.url;
      sourceByField.mediaKitUrl = page.url;
    }
    if (!values.notes && page.description && page.description.length > 20) {
      values.notes = page.description.slice(0, 400);
      sourceByField.notes = page.url;
    }
  }

  return { values, sourceByField };
}

function getFirecrawlFailureMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = asRecord((error as { data?: unknown }).data);
    const status = data?.status;
    if (status === 429) {
      return "Web research is temporarily rate-limited. Please try again in a moment.";
    }
    if (status === 402) {
      return "Web research is temporarily unavailable right now. Please try again later.";
    }
  }
  return "Could not complete web research right now. Please try again shortly.";
}

export const enrichBrand = action({
  args: {
    workspaceId: v.id("workspaces"),
    brandId: v.id("brands"),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    suggestions: EnrichmentSuggestion[];
    sources: ResearchSource[];
    message: string;
  }> => {
    const brand = await ctx.runQuery(internal.aiDrafts.getBrandForEnrichment, {
      workspaceId: args.workspaceId,
      brandId: args.brandId,
    });

    const websiteUrl = normalizeUrl(brand.website);
    const domain = extractDomain(brand.website);
    const pages: ResearchPage[] = [];
    const tregEnabled = isTregConfigured();
    let metaAdsResult: BrandMetaAdsResult | null = null;
    let verifiedEmailResult: VerifiedBrandEmailResult | null = null;
    let firecrawlError: unknown = null;

    const [firecrawlOutcome, adsOutcome, emailOutcome] = await Promise.all([
      (async () => {
        try {
          const [scrapedDoc, searchRes] = await Promise.all([
            websiteUrl
              ? firecrawl
                  .scrape(ctx, websiteUrl, {
                    formats: [
                      "markdown",
                      {
                        type: "json",
                        prompt:
                          "Extract factual brand profile fields as JSON with optional keys: website, industry, subNiche, region, instagramUrl, linkedInUrl, notes (2-sentence summary of the brand and products).",
                      },
                    ],
                    onlyMainContent: true,
                    maxAge: CACHE_ONE_HOUR_MS,
                  })
                  .catch(() => null)
              : Promise.resolve(null),
            firecrawl.search(
              ctx,
              `${brand.name} official website industry instagram linkedin`,
              {
                limit: 5,
                scrapeOptions: {
                  formats: ["markdown"],
                  onlyMainContent: true,
                },
              },
            ),
          ]);
          return { scrapedDoc, searchRes };
        } catch (error) {
          firecrawlError = error;
          await captureConvexException(error, {
            action: "enrichBrand.firecrawl",
            partner: "firecrawl",
            workspaceId: args.workspaceId,
          });
          return null;
        }
      })(),
      tregEnabled
        ? lookupBrandMetaAds({ brandName: brand.name, domain }).catch(
            async (error) => {
              await captureConvexException(error, {
                action: "enrichBrand.tregMetaAds",
                partner: "treg",
                workspaceId: args.workspaceId,
              });
              return null;
            },
          )
        : Promise.resolve(null),
      tregEnabled && !brand.contactEmail && brand.contactName && domain
        ? findVerifiedBrandEmail({
            fullName: brand.contactName,
            domain,
          }).catch(async (error) => {
            await captureConvexException(error, {
              action: "enrichBrand.tregEmail",
              partner: "treg",
              workspaceId: args.workspaceId,
            });
            return null;
          })
        : Promise.resolve(null),
    ]);

    if (firecrawlOutcome) {
      if (firecrawlOutcome.scrapedDoc) {
        const scrapedPage = toResearchPageFromDocument(
          firecrawlOutcome.scrapedDoc,
          websiteUrl,
        );
        if (scrapedPage) {
          pages.push(scrapedPage);
        }
      }
      for (const item of firecrawlOutcome.searchRes.web ?? []) {
        const parsed = toResearchPageFromSearchItem(item);
        if (parsed) {
          pages.push(parsed);
        }
      }
    }

    metaAdsResult = adsOutcome;
    verifiedEmailResult = emailOutcome;

    const hasTregSignals = Boolean(
      (metaAdsResult?.ok && metaAdsResult.activeAdsCount > 0) ||
        (verifiedEmailResult?.ok &&
          verifiedEmailResult.verified &&
          verifiedEmailResult.email),
    );

    if (firecrawlError && pages.length === 0 && !hasTregSignals) {
      throw new ConvexError({
        code: "EXTERNAL_ERROR",
        message: getFirecrawlFailureMessage(firecrawlError),
      });
    }

    const uniquePages = dedupePages(pages);
    const sources: ResearchSource[] = uniquePages.map((page) => ({
      title: page.title,
      url: page.url,
    }));

    if (metaAdsResult?.ok && metaAdsResult.activeAdsCount > 0) {
      sources.push({
        title: "Meta Ad Library",
        url: "https://www.facebook.com/ads/library/",
      });
    }

    if (uniquePages.length === 0 && !hasTregSignals) {
      return {
        message:
          "No public web pages were found for this brand. Try adding a website URL and running research again.",
        suggestions: [],
        sources,
      };
    }

    const digest = uniquePages.length > 0 ? formatResearchDigest(uniquePages) : "";
    const metaAdsSummary =
      metaAdsResult?.ok && metaAdsResult.activeAdsCount > 0
        ? `Active Meta ads: ${metaAdsResult.activeAdsCount} ad(s) found for ${metaAdsResult.advertiserName ?? brand.name}.${metaAdsResult.sampleAds
            .slice(0, 2)
            .map((ad) => (ad.headline ? ` "${ad.headline}"` : ""))
            .filter(Boolean)
            .join(";")}`
        : "";

    const llmResult = digest
      ? await callGeminiJson(
          `You extract factual CRM profile fields for a brand strictly from the provided web excerpts.
Return a JSON object with optional string fields:
website, industry, subNiche, region, instagramUrl, linkedInUrl, notes,
and a "sources" object mapping each populated field name to the exact source URL from the excerpts.
Only include fields clearly supported by the excerpts. Never invent contact emails or private data.`,
          `Brand name: ${brand.name}
Current website: ${brand.website ?? "(none)"}
Current industry: ${brand.industry ?? "(none)"}
Current region: ${brand.region ?? "(none)"}
${metaAdsSummary ? `Ad intelligence: ${metaAdsSummary}\n` : ""}
Web excerpts:
${digest}`,
        )
      : null;

    const extractedFromFirecrawl = extractBrandFromPages(
      uniquePages,
      brand.website,
    );
    const extracted: Record<string, unknown> = {
      ...extractedFromFirecrawl.values,
      ...(llmResult?.data ?? {}),
    };
    const sourceMap: Record<string, string> = {
      ...extractedFromFirecrawl.sourceByField,
      ...(llmResult ? readSourceUrlMap(llmResult.data) : {}),
    };

    if (metaAdsSummary) {
      const existingNotes = readStringField(extracted, "notes");
      extracted.notes = existingNotes
        ? `${existingNotes}\n\n${metaAdsSummary}`
        : metaAdsSummary;
      if (!sourceMap.notes) {
        sourceMap.notes = "https://www.facebook.com/ads/library/";
      }
    }

    if (
      verifiedEmailResult?.ok &&
      verifiedEmailResult.verified &&
      verifiedEmailResult.email
    ) {
      extracted.contactEmail = verifiedEmailResult.email;
      sourceMap.contactEmail = websiteUrl ?? `https://${domain ?? ""}`;
    }

    const defaultSourceUrl = uniquePages[0]?.url;

    const fieldSpecs: Array<{
      field:
        | "website"
        | "industry"
        | "subNiche"
        | "region"
        | "instagramUrl"
        | "linkedInUrl"
        | "contactEmail"
        | "notes";
      label: string;
      currentValue?: string;
      isUrl?: boolean;
    }> = [
      {
        field: "website",
        label: "Website",
        currentValue: brand.website,
        isUrl: true,
      },
      { field: "industry", label: "Industry", currentValue: brand.industry },
      { field: "subNiche", label: "Sub-Niche", currentValue: brand.subNiche },
      { field: "region", label: "Region", currentValue: brand.region },
      {
        field: "instagramUrl",
        label: "Instagram URL",
        currentValue: brand.instagramUrl,
        isUrl: true,
      },
      {
        field: "linkedInUrl",
        label: "LinkedIn URL",
        currentValue: brand.linkedInUrl,
        isUrl: true,
      },
      {
        field: "contactEmail",
        label: "Verified Contact Email",
        currentValue: brand.contactEmail,
      },
      { field: "notes", label: "Research Summary", currentValue: brand.notes },
    ];

    const suggestions: EnrichmentSuggestion[] = [];
    for (const spec of fieldSpecs) {
      const rawSuggested = readStringField(extracted, spec.field);
      if (!rawSuggested) {
        continue;
      }
      const suggestedValue = spec.isUrl
        ? normalizeUrl(rawSuggested)
        : rawSuggested;
      if (!suggestedValue) {
        continue;
      }
      if (
        spec.currentValue &&
        spec.currentValue.trim().toLowerCase() === suggestedValue.toLowerCase()
      ) {
        continue;
      }
      suggestions.push({
        field: spec.field,
        label: spec.label,
        currentValue: spec.currentValue,
        suggestedValue,
        sourceUrl: sourceMap[spec.field] ?? defaultSourceUrl,
      });
    }

    return {
      message:
        suggestions.length > 0
          ? "Review the suggested updates below and select which fields to apply."
          : "No new differing fields were found from public web sources.",
      suggestions,
      sources,
    };
  },
});

export const enrichCreator = action({
  args: {
    workspaceId: v.id("workspaces"),
    creatorId: v.id("creators"),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    suggestions: EnrichmentSuggestion[];
    sources: ResearchSource[];
    message: string;
  }> => {
    const creator = await ctx.runQuery(
      internal.aiDrafts.getCreatorForEnrichment,
      {
        workspaceId: args.workspaceId,
        creatorId: args.creatorId,
      },
    );

    const profileUrl = normalizeUrl(creator.profileUrl);
    const pages: ResearchPage[] = [];
    const socialTarget = creator.profileUrl || creator.displayName;
    const tregEnabled = isTregConfigured();
    let firecrawlError: unknown = null;

    const lookupSocial = async (): Promise<SocialProfileLookupResult | null> => {
      if (!tregEnabled || !socialTarget) {
        return null;
      }
      if (creator.platform === "tiktok") {
        return await lookupTikTokProfile(socialTarget);
      }
      if (creator.platform === "instagram") {
        return await lookupInstagramProfile(socialTarget);
      }
      if (creator.platform === "youtube") {
        return await lookupYouTubeChannel(socialTarget);
      }
      return null;
    };

    const [firecrawlOutcome, socialResult] = await Promise.all([
      (async () => {
        try {
          const [scrapedDoc, searchRes] = await Promise.all([
            profileUrl
              ? firecrawl
                  .scrape(ctx, profileUrl, {
                    formats: [
                      "markdown",
                      {
                        type: "json",
                        prompt:
                          "Extract factual public creator profile fields as JSON with optional keys: profileUrl, country, followers (number), averageViews (number), engagementRate (number), mediaKitUrl, notes (concise public bio and content focus).",
                      },
                    ],
                    onlyMainContent: true,
                    maxAge: CACHE_ONE_HOUR_MS,
                  })
                  .catch(() => null)
              : Promise.resolve(null),
            firecrawl.search(
              ctx,
              `${creator.displayName} ${creator.platform} creator media kit`,
              {
                limit: 5,
                scrapeOptions: {
                  formats: ["markdown"],
                  onlyMainContent: true,
                },
              },
            ),
          ]);
          return { scrapedDoc, searchRes };
        } catch (error) {
          firecrawlError = error;
          await captureConvexException(error, {
            action: "enrichCreator.firecrawl",
            partner: "firecrawl",
            workspaceId: args.workspaceId,
          });
          return null;
        }
      })(),
      lookupSocial().catch(async (error) => {
        await captureConvexException(error, {
          action: "enrichCreator.tregSocial",
          partner: "treg",
          workspaceId: args.workspaceId,
          tags: { platform: creator.platform },
        });
        return null;
      }),
    ]);

    if (firecrawlOutcome) {
      if (firecrawlOutcome.scrapedDoc) {
        const scrapedPage = toResearchPageFromDocument(
          firecrawlOutcome.scrapedDoc,
          profileUrl,
        );
        if (scrapedPage) {
          pages.push(scrapedPage);
        }
      }
      for (const item of firecrawlOutcome.searchRes.web ?? []) {
        const parsed = toResearchPageFromSearchItem(item);
        if (parsed) {
          pages.push(parsed);
        }
      }
    }

    const socialProfile = socialResult?.ok ? socialResult.profile : undefined;
    if (firecrawlError && pages.length === 0 && !socialProfile) {
      throw new ConvexError({
        code: "EXTERNAL_ERROR",
        message: getFirecrawlFailureMessage(firecrawlError),
      });
    }

    const uniquePages = dedupePages(pages);
    const sources: ResearchSource[] = uniquePages.map((page) => ({
      title: page.title,
      url: page.url,
    }));

    if (
      socialProfile?.profileUrl &&
      isSafeHttpUrl(socialProfile.profileUrl) &&
      !sources.some((source) => source.url === socialProfile.profileUrl)
    ) {
      sources.unshift({
        title: `${socialProfile.displayName ?? socialProfile.handle} (${socialProfile.platform})`,
        url: socialProfile.profileUrl,
      });
    }

    if (uniquePages.length === 0 && !socialProfile) {
      return {
        message:
          "No public web pages were found for this creator. Try adding a profile URL and running research again.",
        suggestions: [],
        sources,
      };
    }

    const digest = uniquePages.length > 0 ? formatResearchDigest(uniquePages) : "";
    const llmResult = digest
      ? await callGeminiJson(
          `You extract factual public profile fields for an influencer/creator strictly from the provided web excerpts.
Return a JSON object with optional fields:
profileUrl (string), country (string), followers (number), averageViews (number), engagementRate (number), mediaKitUrl (string), notes (string summarizing public bio and content focus),
and a "sources" object mapping each populated field name to the exact source URL from the excerpts.
Only include fields clearly supported by the excerpts. Never invent numbers or private contact info.`,
          `Creator display name: ${creator.displayName}
Platform: ${creator.platform}
Current profile URL: ${creator.profileUrl ?? "(none)"}
Current country: ${creator.country ?? "(none)"}

Web excerpts:
${digest}`,
        )
      : null;

    const extractedFromFirecrawl = extractCreatorFromPages(uniquePages);
    const extracted: Record<string, unknown> = {
      ...extractedFromFirecrawl.values,
      ...(llmResult?.data ?? {}),
    };
    const sourceMap: Record<string, string> = {
      ...extractedFromFirecrawl.sourceByField,
      ...(llmResult ? readSourceUrlMap(llmResult.data) : {}),
    };

    // Blend structured live social profile metrics as high-confidence reviewable suggestions.
    if (socialProfile) {
      const socialUrl = isSafeHttpUrl(socialProfile.profileUrl)
        ? socialProfile.profileUrl
        : undefined;
      if (socialUrl) {
        extracted.profileUrl = socialUrl;
        sourceMap.profileUrl = socialUrl;
      }
      if (socialProfile.followers !== undefined) {
        extracted.followers = socialProfile.followers;
        if (socialUrl) sourceMap.followers = socialUrl;
      }
      if (socialProfile.averageViews !== undefined) {
        extracted.averageViews = socialProfile.averageViews;
        if (socialUrl) sourceMap.averageViews = socialUrl;
      }
      if (socialProfile.country) {
        extracted.country = socialProfile.country;
        if (socialUrl) sourceMap.country = socialUrl;
      }
      if (socialProfile.externalUrl) {
        const lowerExt = socialProfile.externalUrl.toLowerCase();
        if (
          lowerExt.includes("mediakit") ||
          lowerExt.includes("media-kit") ||
          lowerExt.includes("beacons.ai") ||
          lowerExt.includes("linktr.ee")
        ) {
          extracted.mediaKitUrl = socialProfile.externalUrl;
          if (socialUrl) sourceMap.mediaKitUrl = socialUrl;
        }
      }
      if (socialProfile.bio) {
        extracted.notes = socialProfile.bio.slice(0, 400);
        if (socialUrl) sourceMap.notes = socialUrl;
      }
    }

    const defaultSourceUrl = socialProfile?.profileUrl ?? uniquePages[0]?.url;

    const fieldSpecs: Array<{
      field:
        | "profileUrl"
        | "country"
        | "followers"
        | "averageViews"
        | "engagementRate"
        | "mediaKitUrl"
        | "notes";
      label: string;
      currentValue?: string;
      isUrl?: boolean;
      isNumber?: boolean;
    }> = [
      {
        field: "profileUrl",
        label: "Profile URL",
        currentValue: creator.profileUrl,
        isUrl: true,
      },
      { field: "country", label: "Country", currentValue: creator.country },
      {
        field: "followers",
        label: "Followers",
        currentValue:
          creator.followers !== undefined
            ? String(creator.followers)
            : undefined,
        isNumber: true,
      },
      {
        field: "averageViews",
        label: "Average Views",
        currentValue:
          creator.averageViews !== undefined
            ? String(creator.averageViews)
            : undefined,
        isNumber: true,
      },
      {
        field: "engagementRate",
        label: "Engagement Rate (%)",
        currentValue:
          creator.engagementRate !== undefined
            ? String(creator.engagementRate)
            : undefined,
        isNumber: true,
      },
      {
        field: "mediaKitUrl",
        label: "Media Kit URL",
        currentValue: creator.mediaKitUrl,
        isUrl: true,
      },
      {
        field: "notes",
        label: "Creator Bio / Niche Summary",
        currentValue: creator.notes,
      },
    ];

    const suggestions: EnrichmentSuggestion[] = [];
    for (const spec of fieldSpecs) {
      const rawSuggested = readStringField(extracted, spec.field);
      if (!rawSuggested) {
        continue;
      }
      let suggestedValue: string | undefined = rawSuggested;
      if (spec.isUrl) {
        suggestedValue = normalizeUrl(rawSuggested);
      } else if (spec.isNumber) {
        const parsed = Number(
          rawSuggested.replaceAll(",", "").replaceAll("%", ""),
        );
        if (!Number.isFinite(parsed) || parsed < 0) {
          continue;
        }
        suggestedValue = String(parsed);
      }
      if (!suggestedValue) {
        continue;
      }
      if (
        spec.currentValue &&
        spec.currentValue.trim().toLowerCase() === suggestedValue.toLowerCase()
      ) {
        continue;
      }
      suggestions.push({
        field: spec.field,
        label: spec.label,
        currentValue: spec.currentValue,
        suggestedValue,
        sourceUrl: sourceMap[spec.field] ?? defaultSourceUrl,
      });
    }

    return {
      message:
        suggestions.length > 0
          ? "Review the suggested updates below and select which fields to apply."
          : "No new differing fields were found from public web sources.",
      suggestions,
      sources,
    };
  },
});

function buildDefaultTemplateForAudience(audience: "brand" | "creator"): {
  subject: string;
  body: string;
} {
  if (audience === "creator") {
    return {
      subject:
        "Partnership opportunity for {{creator.displayName}} — {{campaign.title}}",
      body: `Hi {{creator.displayName}},

We have been following your work on {{creator.platform}} and think your audience would be a strong fit for our upcoming campaign {{campaign.title}} with {{brand.name}}.

Campaign focus: {{campaign.objective}}

If you are interested, reply with your availability and current rates so we can share the full brief.

Best regards,
Partnerships Team`,
    };
  }
  return {
    subject: "Creator partnership proposal for {{brand.name}}",
    body: `Hi {{brand.contactName}},

We work with vetted creators in {{brand.industry}} and put together a tailored shortlist idea for {{brand.name}}.

{{campaign.objective}}

Would you be open to a quick 15-minute call this week to walk through projected reach and deliverables?

Best regards,
Partnerships Team`,
  };
}

export const generateEmailDraft = action({
  args: {
    workspaceId: v.id("workspaces"),
    audience: aiDraftAudienceValidator,
    brandId: v.optional(v.id("brands")),
    creatorId: v.optional(v.id("creators")),
    campaignId: v.optional(v.id("campaigns")),
    emailTemplateId: v.optional(v.id("emailTemplates")),
    goal: v.optional(v.string()),
    includeResearch: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    draftId: Id<"aiDrafts">;
    subject: string;
    body: string;
    recipientName?: string;
    recipientEmail?: string;
    sources: ResearchSource[];
  }> => {
    const context = await ctx.runQuery(internal.aiDrafts.getDraftContext, {
      workspaceId: args.workspaceId,
      brandId: args.brandId,
      creatorId: args.creatorId,
      campaignId: args.campaignId,
      emailTemplateId: args.emailTemplateId,
    });

    const renderContext: EmailRenderContext = {
      brand: context.brand
        ? {
            name: context.brand.name,
            contactName: context.brand.contactName || "Team",
            industry: context.brand.industry || "your category",
            website: context.brand.website,
          }
        : undefined,
      creator: context.creator
        ? {
            displayName: context.creator.displayName,
            platform: context.creator.platform,
            followers: context.creator.followers,
            engagementRate: context.creator.engagementRate,
          }
        : undefined,
      campaign: context.campaign
        ? {
            title: context.campaign.title,
            objective:
              context.campaign.objective ||
              "Drive measurable creator-led conversions and awareness.",
            currencyCode: context.campaign.currencyCode,
          }
        : {
            title: "Upcoming Creator Partnership",
            objective:
              "Drive measurable creator-led conversions and awareness.",
            currencyCode: context.currencyCode,
          },
      fallbackCurrency: context.currencyCode,
    };

    const baseTemplate = context.emailTemplate
      ? {
          subject: context.emailTemplate.subject,
          body: context.emailTemplate.body,
        }
      : buildDefaultTemplateForAudience(args.audience);

    const renderedFallback = renderEmailTemplate(baseTemplate, renderContext);

    let sources: ResearchSource[] = [];
    let researchDigest = "";
    if (args.includeResearch) {
      const targetQuery =
        args.audience === "brand" && context.brand
          ? `${context.brand.name} ${context.brand.industry ?? ""} recent launch`
          : context.creator
            ? `${context.creator.displayName} ${context.creator.platform} content`
            : "";
      if (targetQuery.trim()) {
        try {
          const searchRes = await firecrawl.search(ctx, targetQuery, {
            limit: 3,
            scrapeOptions: {
              formats: ["markdown"],
              onlyMainContent: true,
            },
          });
          const pages = dedupePages(
            (searchRes.web ?? [])
              .map(toResearchPageFromSearchItem)
              .filter((page): page is ResearchPage => page !== null),
          );
          sources = pages.map((page) => ({
            title: page.title,
            url: page.url,
          }));
          researchDigest = formatResearchDigest(pages);
        } catch (error) {
          // Keep drafting functional even if optional research encounters an error.
          await captureConvexException(error, {
            action: "generateEmailDraft.firecrawl",
            partner: "firecrawl",
            workspaceId: args.workspaceId,
          });
          sources = [];
        }
      }
    }

    let subject = renderedFallback.subject.trim();
    let body = renderedFallback.body.trim();
    let model: string | undefined;

    const goal = args.goal?.trim();
    const llmResult = await callGeminiJson(
      `You write concise, natural, high-converting influencer marketing agency emails for ${context.workspaceName}.
Return a JSON object with exact string keys "subject" and "body" (plain text email, no markdown fences, no emojis).
Ground every claim in the provided CRM record and optional web research. Do not invent prices, dates, or fake metrics.`,
      `Audience: ${args.audience}
Goal / Angle: ${goal || "Tailored partnership outreach"}
Brand: ${context.brand ? JSON.stringify({ name: context.brand.name, contactName: context.brand.contactName, industry: context.brand.industry, subNiche: context.brand.subNiche, website: context.brand.website, notes: context.brand.notes }) : "None"}
Creator: ${context.creator ? JSON.stringify({ displayName: context.creator.displayName, platform: context.creator.platform, followers: context.creator.followers, engagementRate: context.creator.engagementRate, categories: context.creator.categories, notes: context.creator.notes }) : "None"}
Campaign: ${context.campaign ? JSON.stringify({ title: context.campaign.title, objective: context.campaign.objective, currencyCode: context.campaign.currencyCode }) : "None"}
Base template draft to adapt:
Subject: ${renderedFallback.subject}
Body:
${renderedFallback.body}
${researchDigest ? `\nPublic web research:\n${researchDigest}` : ""}`,
    );

    if (llmResult) {
      const aiSubject = readStringField(llmResult.data, "subject");
      const aiBody = readStringField(llmResult.data, "body");
      if (aiSubject && aiBody) {
        subject = aiSubject;
        body = aiBody;
        model = llmResult.model;
      }
    } else if (goal) {
      body = `${body}\n\n${goal}`;
    }

    const recipientName =
      args.audience === "brand"
        ? context.brand?.contactName || context.brand?.name
        : context.creator?.displayName;
    const recipientEmail =
      args.audience === "brand"
        ? context.brand?.contactEmail
        : context.creator?.contactEmail;

    const draftId = await ctx.runMutation(
      internal.aiDrafts.insertDraftInternal,
      {
        workspaceId: args.workspaceId,
        audience: args.audience,
        brandId: args.brandId,
        creatorId: args.creatorId,
        campaignId: args.campaignId,
        emailTemplateId: args.emailTemplateId,
        recipientName: recipientName || undefined,
        recipientEmail: recipientEmail || undefined,
        subject,
        body,
        sources: sources.length > 0 ? sources : undefined,
        model,
        createdByUserId: context.userId,
      },
    );

    return {
      draftId,
      subject,
      body,
      recipientName: recipientName || undefined,
      recipientEmail: recipientEmail || undefined,
      sources,
    };
  },
});

export const sendDraftViaComposio = action({
  args: {
    workspaceId: v.id("workspaces"),
    draftId: v.id("aiDrafts"),
    provider: v.optional(v.union(v.literal("gmail"), v.literal("outlook"))),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ sent: boolean; provider: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError({
        code: "UNAUTHENTICATED",
        message: "Authentication required",
      });
    }

    const draft = await ctx.runQuery(internal.aiDrafts.getDraftForSend, {
      workspaceId: args.workspaceId,
      draftId: args.draftId,
    });

    const recipientEmail = draft.recipientEmail?.trim();
    if (!recipientEmail) {
      throw new ConvexError({
        code: "VALIDATION",
        message: "Add a recipient email address to this draft before sending.",
      });
    }

    if (!env.COMPOSIO_API_KEY?.trim()) {
      throw new ConvexError({
        code: "PRECONDITION_FAILED",
        message:
          "Direct inbox sending is currently unavailable. Copy this draft or open it in your mail app instead.",
      });
    }

    const connections = await ctx.runQuery(
      internal.composio.listEmailConnectionsInternal,
      {},
    );
    const emailConnections = connections.filter(
      (connection) =>
        connection.status === "ACTIVE" &&
        (connection.toolkitSlug === "gmail" ||
          connection.toolkitSlug === "outlook"),
    );

    const selected = args.provider
      ? emailConnections.find((c) => c.toolkitSlug === args.provider)
      : emailConnections[0];

    if (!selected) {
      throw new ConvexError({
        code: "PRECONDITION_FAILED",
        message:
          "No active Gmail or Outlook inbox is connected. Connect an inbox under Connected Inboxes or send via your mail app.",
      });
    }

    const isGmail = selected.toolkitSlug === "gmail";
    const toolSlug = isGmail ? "GMAIL_SEND_EMAIL" : "OUTLOOK_OUTLOOK_SEND_EMAIL";
    let result: Awaited<ReturnType<typeof composio.executeTool>>;
    try {
      result = await composio.executeTool(ctx, {
        userId: identity.subject,
        connectedAccountId: selected.connectedAccountId,
        toolSlug,
        arguments: isGmail
          ? {
              recipient_email: recipientEmail,
              subject: draft.subject,
              body: draft.body,
            }
          : {
              to_email: recipientEmail,
              subject: draft.subject,
              body: draft.body,
            },
      });
    } catch (error) {
      await captureConvexException(error, {
        action: "sendDraftViaComposio",
        partner: "composio",
        workspaceId: args.workspaceId,
        tags: { provider: selected.toolkitSlug },
      });
      throw error;
    }

    if (!result.successful) {
      await captureConvexException(
        new Error(`Email provider tool returned unsuccessful: ${toolSlug}`),
        {
          action: "sendDraftViaComposio",
          partner: "composio",
          workspaceId: args.workspaceId,
          tags: { provider: selected.toolkitSlug },
        },
      );
      throw new ConvexError({
        code: "EXTERNAL_ERROR",
        message:
          "Could not send email through the connected inbox. You can still copy this draft or open it in your mail app.",
      });
    }

    await ctx.runMutation(internal.aiDrafts.markDraftSentInternal, {
      draftId: draft._id,
    });

    return {
      sent: true,
      provider: selected.toolkitSlug,
    };
  },
});
