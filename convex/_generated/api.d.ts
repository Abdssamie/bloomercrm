/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as aiAgent from "../aiAgent.js";
import type * as aiDrafts from "../aiDrafts.js";
import type * as auth from "../auth.js";
import type * as brands from "../brands.js";
import type * as campaigns from "../campaigns.js";
import type * as composio from "../composio.js";
import type * as composioJobs from "../composioJobs.js";
import type * as contracts from "../contracts.js";
import type * as creators from "../creators.js";
import type * as crmAgent from "../crmAgent.js";
import type * as crmAgentTools from "../crmAgentTools.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as deals from "../deals.js";
import type * as demoSandbox from "../demoSandbox.js";
import type * as emailTemplates from "../emailTemplates.js";
import type * as files from "../files.js";
import type * as firecrawlCrawls from "../firecrawlCrawls.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_documentTemplates from "../lib/documentTemplates.js";
import type * as lib_emailTemplates from "../lib/emailTemplates.js";
import type * as lib_sentry from "../lib/sentry.js";
import type * as lib_treg from "../lib/treg.js";
import type * as lib_validators from "../lib/validators.js";
import type * as pdfTemplates from "../pdfTemplates.js";
import type * as portal from "../portal.js";
import type * as revenueOps from "../revenueOps.js";
import type * as search from "../search.js";
import type * as tasks from "../tasks.js";
import type * as workspaceData from "../workspaceData.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  aiAgent: typeof aiAgent;
  aiDrafts: typeof aiDrafts;
  auth: typeof auth;
  brands: typeof brands;
  campaigns: typeof campaigns;
  composio: typeof composio;
  composioJobs: typeof composioJobs;
  contracts: typeof contracts;
  creators: typeof creators;
  crmAgent: typeof crmAgent;
  crmAgentTools: typeof crmAgentTools;
  crons: typeof crons;
  dashboard: typeof dashboard;
  deals: typeof deals;
  demoSandbox: typeof demoSandbox;
  emailTemplates: typeof emailTemplates;
  files: typeof files;
  firecrawlCrawls: typeof firecrawlCrawls;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/documentTemplates": typeof lib_documentTemplates;
  "lib/emailTemplates": typeof lib_emailTemplates;
  "lib/sentry": typeof lib_sentry;
  "lib/treg": typeof lib_treg;
  "lib/validators": typeof lib_validators;
  pdfTemplates: typeof pdfTemplates;
  portal: typeof portal;
  revenueOps: typeof revenueOps;
  search: typeof search;
  tasks: typeof tasks;
  workspaceData: typeof workspaceData;
  workspaces: typeof workspaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  agent: import("@convex-dev/agent/_generated/component.js").ComponentApi<"agent">;
  workOSAuthKit: import("@convex-dev/workos-authkit/_generated/component.js").ComponentApi<"workOSAuthKit">;
  composio: import("@composio/convex/_generated/component.js").ComponentApi<"composio">;
  firecrawl: import("@firecrawl/firecrawl-convex/_generated/component.js").ComponentApi<"firecrawl">;
};
