import agent from "@convex-dev/agent/convex.config";
import composio from "@composio/convex/convex.config";
import workOSAuthKit from "@convex-dev/workos-authkit/convex.config";
import firecrawl from "@firecrawl/firecrawl-convex/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    WORKOS_CLIENT_ID: v.string(),
    WORKOS_API_KEY: v.string(),
    WORKOS_WEBHOOK_SECRET: v.string(),
    WORKOS_ACTION_SECRET: v.optional(v.string()),
    COMPOSIO_API_KEY: v.optional(v.string()),
    COMPOSIO_WEBHOOK_SECRET: v.optional(v.string()),
    COMPOSIO_ALLOWED_CALLBACK_ORIGINS: v.optional(v.string()),
    FIRECRAWL_API_KEY: v.string(),
    FIRECRAWL_WEBHOOK_SECRET: v.optional(v.string()),
    GOOGLE_GENERATIVE_AI_API_KEY: v.string(),
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    TREG_TOKEN: v.optional(v.string()),
    AI_API_KEY: v.optional(v.string()),
    AI_BASE_URL: v.optional(v.string()),
    AI_MODEL: v.optional(v.string()),
  },
});

app.use(agent);
app.use(workOSAuthKit);
app.use(composio);
app.use(firecrawl, {
  httpPrefix: "/firecrawl/",
  env: {
    FIRECRAWL_API_KEY: app.env.FIRECRAWL_API_KEY,
    FIRECRAWL_WEBHOOK_SECRET: app.env.FIRECRAWL_WEBHOOK_SECRET,
  },
});

export default app;
