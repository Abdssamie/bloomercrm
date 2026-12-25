import { internalMutation } from "./_generated/server";
import { composio } from "./composio";

export const expireStaleConnections = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await composio.expireStaleConnections(ctx);
  },
});

export const pruneTriggerEvents = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await composio.pruneTriggerEvents(ctx);
  },
});
