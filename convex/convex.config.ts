import composio from "@composio/convex/convex.config";
import workOSAuthKit from "@convex-dev/workos-authkit/convex.config";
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
  },
});

app.use(workOSAuthKit);
app.use(composio);

export default app;
