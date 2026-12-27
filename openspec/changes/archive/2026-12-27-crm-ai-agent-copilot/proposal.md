## Why

Bloomshine Revenue Ops now connects brands, creators, campaigns, live brand shortlist portals, deals, contracts, tasks, email templates, and AI drafts across Convex — but agency operators still have to click across multiple tables to answer cross-entity questions, remember unwritten client/creator rules across sessions, or pull real social platform metrics (TikTok/Instagram/YouTube) and verified brand contact emails. Adding a persistent, slide-over CRM AI Agent backed by `@convex-dev/agent`, Google Gemini (`@ai-sdk/google`), **Supermemory**, and **Treg** (alongside our mounted **Firecrawl** and **Composio** components) gives operators one intelligent copilot with live access to the entire workspace and real external creator/lead intelligence.

## What Changes

- **CRM-Wide AI Agent Backend (`@convex-dev/agent` + Google Gemini):**
  - Install and register `@convex-dev/agent` in `convex/convex.config.ts`, powered by `@ai-sdk/google` using the user's Google Gemini API key stored in Convex env (`GOOGLE_GENERATIVE_AI_API_KEY`).
  - Add a workspace-owned `agentThreads` table in `convex/schema.ts` enforcing strict tenant isolation (`requireWorkspaceMember` + thread ownership checks) across all thread listing, creation, streaming, and deletion operations.
  - Expose bounded, workspace-scoped CRM tools covering all CRM entities: dashboard KPIs/margins/overdue revenue, full-text CRM search, brands, creators, campaigns (including budget/margin/shortlist rollups), deals, contracts, tasks, email templates, and AI drafts, plus safe human-in-the-loop write tools (`saveEmailDraft` into `aiDrafts`, `createTask` into `tasks`) and live web research via our already-mounted `@firecrawl/firecrawl-convex` component.
- **Workspace Institutional Memory (Supermemory):**
  - Integrate `@supermemory/tools` (`SUPERMEMORY_API_KEY` stored in Convex env) scoped per workspace (`namespace: workspaceId`) so the agent remembers agency preferences, brand tone/constraints, creator rate preferences, and past decisions across threads, plus explicit memory search/save tools.
- **Live Social, Verified Lead & Ad Intelligence (Treg):**
  - Add a server-side Treg HTTP client (`convex/lib/treg.ts` calling `https://treg.to/call/<id>` with `X-Treg-Token` and strict per-call `X-Treg-Route-Max-Cost` ceilings, optional `TREG_TOKEN` in Convex env so the app degrades cleanly when unset).
  - Expose Treg capabilities both as CRM AI Agent tools and inside the existing Brand/Creator review-and-apply enrichment flow (`convex/aiAgent.ts`): TikTok/Instagram/YouTube creator profile metrics, verified brand work email lookup (requiring `_treg.verification.verdict === "valid"`), and live Meta Ad Library ad intelligence.
- **Right Slide-Over AI Copilot Drawer (shadcn AI Elements):**
  - Install/adopt official shadcn AI Elements Radix patterns (`Message`, `MessageScroller`, `Bubble`, `Trace` for collapsible tool steps, `InputGroup` prompt composer, and `Suggestion` starter chips) from `https://ui.shadcn.com/docs/ai-elements`.
  - Add a right-side sliding Copilot drawer wired into `SiteHeader` / `BaseLayout` (accessible from every authenticated dashboard route) with live websocket streaming (`useUIMessages`), thread switcher, new-thread button, tool-call traces, and zero API-key or server-implementation copy in the UI.

## Capabilities

### New Capabilities
- `crm-ai-agent`: Multi-tenant `@convex-dev/agent` + Google Gemini (`@ai-sdk/google`) backend with workspace-owned `agentThreads`, websocket streaming, bounded tools spanning all CRM tables, Firecrawl web research, and safe draft/task creation.
- `workspace-supermemory`: Cross-session workspace institutional memory via `@supermemory/tools` scoped strictly by `workspaceId` namespace with graceful fallback when unconfigured.
- `treg-social-and-lead-intelligence`: Cost-capped Treg HTTP integration (`https://treg.to/call/<id>`) for TikTok/Instagram/YouTube creator metrics, verified brand work emails, and Meta Ad Library checks inside both the AI Agent and Brand/Creator review-and-apply enrichment.
- `ai-copilot-drawer`: Right slide-over AI Copilot drawer wired into `SiteHeader` / `BaseLayout`, built with shadcn AI Elements Radix patterns (`Message`, `MessageScroller`, `Bubble`, `Trace`, `InputGroup`, `Suggestion`), live websocket streaming, and thread management.

### Modified Capabilities
<!-- No archived openspec/specs/ entries exist yet. -->

## Impact

- **Dependencies (`pnpm`):** `@convex-dev/agent`, `@ai-sdk/google`, `ai`, `zod`, `@supermemory/tools` (plus shadcn AI Elements primitives copied into `components/ui/`).
- **Convex backend:**
  - `convex/convex.config.ts`: Register `@convex-dev/agent/convex.config`; declare `GOOGLE_GENERATIVE_AI_API_KEY`, `SUPERMEMORY_API_KEY` (optional), and `TREG_TOKEN` (optional).
  - `convex/schema.ts`: Add `agentThreads` table indexed by `by_workspace_user` and `by_thread_id`.
  - New modules: `convex/crmAgent.ts`, `convex/crmAgentTools.ts`, `convex/lib/treg.ts`.
  - Updated modules: `convex/aiAgent.ts` (integrate Treg social/email/ad enrichment alongside Firecrawl in `enrichBrand` and `enrichCreator`).
- **Next.js UI:**
  - New components: `components/ai/copilot-drawer.tsx`, shadcn AI Elements primitives in `components/ui/`.
  - Updated components: `components/site-header.tsx` (and `components/layouts/base-layout.tsx` if needed).
- **Documentation & Skills:**
  - Save `@convex-dev/agent` skill to `.agents/skills/convex-dev-agent/SKILL.md`.
  - Update `.env.example` (names-only) and `hackathon.md` (adding `supermemory` and `treg` to `Partner stack` and `@convex-dev/agent` to `Components` once wired).
