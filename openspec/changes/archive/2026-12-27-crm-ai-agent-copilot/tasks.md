## 1. Dependencies, Skills, Schema & Env Config

- [x] 1.1 Install `@convex-dev/agent`, `@ai-sdk/google`, `ai`, `zod`, and `@supermemory/tools` via `pnpm`.
- [x] 1.2 Fetch and save the `@convex-dev/agent` skill to `.agents/skills/convex-dev-agent/SKILL.md`.
- [x] 1.3 Configure `GOOGLE_GENERATIVE_AI_API_KEY` (from shell `GEMINI_API_KEY`) and `SUPERMEMORY_API_KEY` (from shell) in Convex dev env without printing or exposing values.
- [x] 1.4 Update `convex/convex.config.ts` to register `@convex-dev/agent/convex.config` and declare `GOOGLE_GENERATIVE_AI_API_KEY`, optional `SUPERMEMORY_API_KEY`, and optional `TREG_TOKEN`; add names-only entries to `.env.example`.
- [x] 1.5 Update `convex/schema.ts` to add the `agentThreads` table (`workspaceId`, `userId`, `threadId`, `title`, `updatedAt`) with `by_workspace_user` and `by_thread_id` indexes.

## 2. Treg Client & Enriched Brand/Creator Research

- [x] 2.1 Create `convex/lib/treg.ts` implementing a typed HTTP proxy helper (`POST https://treg.to/call/<id>`, `X-Treg-Token`, `X-Treg-Route-Max-Cost: "0.05"`, 15s timeout) with helpers for TikTok (`treg.tiktok.user.profile`), Instagram (`treg.instagram.user.profile`), YouTube (`treg.youtube.channel.videos`), Meta Ad Library (`treg.meta-ads.library.advertiser`), and verified brand email lookup (`treg.people.email.find` / `treg.people.email.verify` requiring `_treg.verification.verdict === "valid"`).
- [x] 2.2 Upgrade `convex/aiAgent.ts` (`enrichBrand`, `enrichCreator`) to blend Treg social metrics, verified contact emails, and active Meta ads (when `TREG_TOKEN` is set) alongside Firecrawl web research as review-and-apply suggestions without silently overwriting CRM records.

## 3. CRM AI Agent & Supermemory Backend

- [x] 3.1 Create `convex/crmAgentTools.ts` with workspace-scoped bounded `internalQuery` / `internalMutation` helpers (`.withIndex(...)`, `.withSearchIndex(...)`, `.take(50)`) backing tools for `getDashboardSummary`, `searchCrm`, `listBrands`, `listCreators`, `listCampaigns`, `getCampaignDetail`, `listDeals`, `listContracts`, `listTasks`, `listEmailTemplates`, `listEmailDrafts`, `researchWeb` (Firecrawl), Treg social/email/ad lookups, `saveEmailDraft`, and `createTask`.
- [x] 3.2 Create `convex/crmAgent.ts` wiring `new Agent(components.agent, ...)` with `@ai-sdk/google` (`gemini-2.5-flash`), workspace-namespaced `@supermemory/tools` memory (`namespace: workspaceId`, graceful fallback when unset or failing), and workspace/thread-ownership-checked `listThreads`, `createThread`, `deleteThread`, `listThreadMessages` (`listUIMessages` + `syncStreams`), `sendMessage`, and scheduled `generateReply` (`streamText` with `saveStreamDeltas: true`, `maxSteps: 8`).

## 4. Right Slide-Over Copilot Drawer UI (shadcn AI Elements)

- [x] 4.1 Install and adapt official shadcn AI Elements Radix primitives (`message`, `message-scroller`, `bubble`, `trace`, `input-group`) from `https://ui.shadcn.com/docs/ai-elements` into `components/ui/`.
- [x] 4.2 Build `components/ai/copilot-drawer.tsx` as a right-side sliding `Sheet` with thread switcher, new/delete thread actions, starter `Suggestion` prompt chips, real-time `useUIMessages` streaming inside `MessageScroller`, collapsible `Trace` tool-call indicators, and `InputGroup` composer (zero API-key, env-var, or server-implementation copy; no `setState` in `useEffect`).
- [x] 4.3 Wire the Copilot trigger button (with `⌘J` / `Ctrl+J` shortcut) and `<CopilotDrawer />` into `components/site-header.tsx` so it is available across all authenticated dashboard routes.

## 5. Verification & Build Break Log

- [x] 5.1 Run `npx convex codegen && pnpm typecheck && pnpm lint && npx next build` and confirm zero errors or warnings.
- [x] 5.2 Smoke-check auth/tenant isolation on `crmAgent` threads, verify live streaming replies with CRM tool calls and Supermemory recall, confirm Treg fallback when `TREG_TOKEN` is unset, and audit UI copy for zero API-key or server references.
- [x] 5.3 Update `hackathon.md` from checked-in evidence (adding `@convex-dev/agent` to `Components`, `supermemory` and `treg` to `Partner stack`, and `gemini-2.5-flash` to `AI models`) and pass the redaction scan.
