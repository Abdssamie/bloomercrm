<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Project Standards & Guidelines

## Overview

**Bloomshine Revenue Ops** (`buildbreak`) is a multi-tenant influencer marketing agency revenue operations CRM built for Build Break (`https://buildbreak.sh`).

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui (`new-york` style), Convex (`^1.51.2`), WorkOS AuthKit (`@convex-dev/workos-authkit` + `@workos-inc/authkit-nextjs`), Composio (`@composio/convex`), Firecrawl (`@firecrawl/firecrawl-convex`), AI Agent (`@convex-dev/agent`, `@ai-sdk/google`), Supermemory (`@supermemory/tools`), and Treg (`convex/lib/treg.ts`).
- **Package manager:** **`pnpm`** — always use `pnpm` (`pnpm add`, `pnpm typecheck`, `pnpm lint`, `pnpm dev`). Do not introduce `npm`/`yarn` lockfiles.
- **Node:** `>=22.0.0`.

## Repository Layout

- `app/` — App Router routes, auth handlers (`/sign-in`, `/sign-up`, `/sign-out`, `/callback`, `/auth-error`), global CSS theme (`app/globals.css`), and root layout (`app/layout.tsx`).
- `components/` — Shared layout (`layouts/base-layout.tsx`, `app-sidebar.tsx`, `site-header.tsx`, `command-search.tsx`), providers (`ConvexClientProvider.tsx`, `workspace-context.tsx`), feature views (`dashboard/`, `brands/`, `creators/`, `campaigns/`, `deals/`, `contracts/`, `tasks/`, `templates/`, `settings/`), AI Copilot (`ai/`), Brand Shortlist Portal (`portal/`), shared CRM helpers (`components/crm/`), ReUI primitives (`components/reui/` — `kanban.tsx`, `frame.tsx`), and shadcn/AI Elements primitives (`components/ui/`).
- `convex/` — Schema (`schema.ts`), shared auth/helpers (`lib/auth.ts`), shared validators (`lib/validators.ts`), pure template engines (`lib/documentTemplates.ts`, `lib/emailTemplates.ts`), Treg client (`lib/treg.ts`), domain modules (`workspaces.ts`, `brands.ts`, `creators.ts`, `campaigns.ts`, `deals.ts`, `contracts.ts`, `tasks.ts`, `emailTemplates.ts`, `pdfTemplates.ts`, `files.ts`, `dashboard.ts`, `workspaceData.ts`, `revenueOps.ts`, `portal.ts`, `search.ts`, `aiDrafts.ts`, `aiAgent.ts`, `crmAgent.ts`, `crmAgentTools.ts`), integrations (`auth.ts`, `auth.config.ts`, `composio.ts`, `composioJobs.ts`, `http.ts`, `crons.ts`).
- `hooks/` — Custom hooks (`use-mobile.ts`, `use-circular-transition.ts`).
- `lib/` — Shared utilities (`utils.ts`, `auth-redirect.ts`, `format.ts`).
- `proxy.ts` — Next.js 16 auth proxy (`authkitProxy`), replacing deprecated `middleware.ts`.
- `hackathon.md` — Evidence-based Build Break log (see `.agents/skills/buildbreak/SKILL.md`).

## TypeScript Standards

- **Never use `any`.** Use proper types, `Doc<"table">` / `Id<"table">` from `@/convex/_generated/dataModel`, `Infer<typeof validator>` from `convex/lib/validators.ts`, or `unknown` with narrowing.
- Keep `strict: true` clean across both the app and `convex/` (`pnpm typecheck`).
- Prefer shared validator definitions in `convex/lib/validators.ts` as the single source of truth for enums and nested object shapes.

## React & Next.js Conventions

- **Never call `setState` inside `useEffect`.**
- **Minimize `useEffect`.** Use it only to synchronize with external systems (as `WorkspaceProvider` does once per authenticated session using a `useRef` guard).
- Derive state during render (or `useMemo` when genuinely needed) and put event logic inside event handlers.
- Key form sheet bodies by record ID (or `"new"`) instead of syncing form state in `useEffect`.
- Wrap client components using `useSearchParams()` in `<Suspense>` (see `app/settings/page.tsx` and `app/templates/page.tsx`).
- Use `useSyncExternalStore` for browser subscriptions (`localStorage`, media queries) with SSR-safe server snapshots (see `components/workspace-context.tsx` and `hooks/use-mobile.ts`).
- **Next.js 16 routing & auth:**
  - Keep request auth protection in `proxy.ts` using `authkitProxy` (do not recreate `middleware.ts` or use deprecated `authkitMiddleware`).
  - Always sanitize redirect targets with `sanitizeReturnTo` in `lib/auth-redirect.ts`.
  - Keep `/sign-in`, `/sign-up`, `/sign-out`, `/callback`, `/auth-error`, `/portal`, and `/portal/(.*)` listed in `unauthenticatedPaths` in `proxy.ts` so public Brand Shortlist Portals remain accessible without authentication while `/` redirects unauthenticated visitors to sign in.

## UI, Styling & Design System

- **Do not hand-roll custom UI primitives.** Reuse existing components in `components/ui/` and `components/reui/`, port from the project's shadcn baseline (`convex-zen`), or install via the shadcn CLI / docs (for ReUI registry items, use `https://reui.io/r/styles/radix-nova/<name>.json` and adapt `radix-ui` -> `@radix-ui/react-slot` and `cn` -> `@/lib/utils`). Ask the user before introducing a new UI library or bespoke primitive.
- **Dashboard shell:** Wrap app pages in `BaseLayout` (`components/layouts/base-layout.tsx`), which provides the `inset` `AppSidebar`, `SidebarInset`, and `SiteHeader`.
- **Commercial product copy (no tech-stack, API-key, or server leaks):** Never surface internal technologies, vendors, API key names, env vars, CLI commands, server implementation notes, or raw protocols (`WorkOS`, `AuthKit`, `Convex`, `Composio`, `Firecrawl`, `Supermemory`, `Treg`, `Sentry`, `Gemini`, `OAuth`, `*_API_KEY`, `npx convex`, `Server recomputes`, `mailto:`) in user-facing labels, descriptions, tooltips, empty states, or error toasts. Use plain agency product copy (`Sign in`, `Account ID`, `Connect Gmail`, `Enrich profile`, `Web research sources`, `Open in mail app`, `Calculated automatically`). Keep partner evidence strictly in `hackathon.md`, code, and specs.
- **Sidebar & Navigation UX:** Use `collapsible="icon"` on `AppSidebar` (never hide desktop navigation icons completely via `offcanvas`), keep `WorkspaceSwitcher` and `NavUser` aligned cleanly in the collapsed icon rail with hover tooltips, and keep query-param active nav matching wrapped safely in `<Suspense>` so links such as `/templates?tab=drafts` highlight accurately.
- **Streamlined forms & progressive disclosure:** Never dump 15+ inputs into a single ungrouped scrolling sheet. Split complex entity forms into focused tabs with essential/required fields on Tab 1 and secondary metadata, terms, invoicing, or addresses in follow-up tabs, and pre-fill smart defaults (auto-suggested titles, currency, typical payout, live margin + %).
- **AI Copilot & Agent UX:** Use the shadcn AI Elements Radix primitives in `components/ui/` (`message`, `message-scroller`, `bubble`, `trace`, `input-group`). Provide scannable, searchable, renameable conversation history, readable tool-call traces, and route-aware suggestions without exposing raw backend errors or configuration jargon.
- **Reliable outreach & email templates:** Keep pure-TS `Object.hasOwn` plain-text rendering in `convex/lib/emailTemplates.ts`, support safe fallback syntax (`{{var | "fallback"}}`), surface pre-flight warnings for missing recipient emails or unresolved empty variables, and require explicit human review before applying AI enrichments or sending outreach.
- **Self-explanatory UI semantics:** Do not show ambiguous bare labels (e.g., `"Normal"` or linked record names without context). Pair metadata with clear `lucide-react` icons, concise labels, and tooltips (e.g., signal icons + `Priority: ...` tooltips, `Megaphone`/`Handshake` context chips, `CalendarClock` overdue states). Use `FramePanel` or explicitly override shadcn `Card`'s default `py-6 gap-6` for compact cards (such as Kanban items).
- **Theme:** Use only the Tailwind v4 OKLCH CSS variables defined in `app/globals.css` (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, `bg-destructive`, `--chart-1`..`--chart-5`, etc.) and configured fonts (`Poppins` sans, `Merriweather` serif, `JetBrains Mono` mono). Support both light and dark modes.
- **Visual restraint:**
  - No emojis in UI copy, navigation, badges, or headings.
  - No childish/decorative icons or heavy color variation; keep surfaces neutral and reserve `primary`/`destructive` for clear actions and states.
  - Use **`lucide-react`** as the single icon library.
  - Use `sonner` (`<Toaster />` in `app/layout.tsx`) for toast notifications.
- Note: `components.json` still references `tailwind.config.ts`, though Tailwind v4 is configured directly in `app/globals.css` via `@import "tailwindcss"` and `@theme inline`.
- Mark interactive client components and Radix UI wrappers with `"use client";`.

## Convex Backend & Multi-Tenancy

- Follow the version-matched docs in `node_modules/convex/docs/what-to-use-when.md` before changing backend code.
- **Explicit table names:** Always pass the table name to `ctx.db` operations (`ctx.db.get("table", id)`, `ctx.db.patch("table", id, ...)`, `ctx.db.delete("table", id)`).
- **Authorization & tenant isolation:**
  - Never trust a client-supplied `userId`. Derive identity from `ctx.auth.getUserIdentity()`.
  - Scope every workspace query/mutation through `requireWorkspaceMember(ctx, workspaceId)` or `requireWorkspaceAdmin(ctx, workspaceId)` in `convex/lib/auth.ts`.
  - Verify cross-table foreign keys belong to the same `workspaceId` before linking or mutating.
- **Safe updates & clearing optional fields:** Wrap partial update objects in `omitUndefined(...)` from `convex/lib/auth.ts` so omitted args do not delete fields on `ctx.db.patch`. Because `omitUndefined` ignores `undefined`, edit forms that clear previously set optional fields must pass their keys via `clearFields` and apply `applyClearFields(...)` after `omitUndefined(...)`.
- **Workflow & status integrity:** Do not accept raw `status` in `contracts.update`; route transitions through `markSent`, `markSigned`, and `setTerminalStatus`. Use `canAdvanceDealWorkflow(...)` in `convex/lib/auth.ts` so contract actions and signed uploads never regress a deal that is further along.
- **Server-owned calculations:** Recompute derived business values server-side (e.g., `computeAgencyMargin` for deal margins).
- **Bounded reads:** Never collect unbounded tables in queries. Use `.withIndex(...)` with `.order("desc")` and `.paginate()` or `.take(...)`, and search indexes (`search_name`, `search_display_name`, `search_title`) for text search. Keep summary/options truncation honest (e.g., `truncated` flag in `convex/dashboard.ts`).
- **File storage & cleanup:** Validate uploads in `convex/files.ts` via `ctx.db.system.get("_storage", storageId)` (existence, 20 MB cap, MIME allowlist). Delete replaced or orphaned storage blobs on replace and in `remove` mutations (`deals`, `contracts`, `pdfTemplates`).
- **Document templates & preview security:** Keep `convex/pdfTemplates.ts` writes gated by `requireWorkspaceAdmin`. Validate user-authored HTML/CSS with `findForbiddenTemplateContent` and `Object.hasOwn` placeholder lookups in `convex/lib/documentTemplates.ts`, and include a strict CSP `<meta>`. Render previews in `<iframe srcDoc={html} sandbox="allow-same-origin allow-modals">` (no `allow-scripts`) and print via `iframeRef.current?.contentWindow?.print()` — never use `window.open(..., "noopener")` + `document.write`.
- **Environment variables:** Declare backend env vars in `convex/convex.config.ts` (`defineApp({ env })`) and access them typed via `./_generated/server`. Keep optional integration vars (`COMPOSIO_*`, `WORKOS_ACTION_SECRET`, `FIRECRAWL_WEBHOOK_SECRET`, `SUPERMEMORY_API_KEY`, `TREG_TOKEN`, `SENTRY_DSN`, `AI_*`) `v.optional(v.string())` so deployments work before optional keys are set.
- **Integrations:**
  - **WorkOS AuthKit:** User lifecycle sync runs through `convex/auth.ts` (`authKitEvent` + `/workos/webhook`) and client session bootstrap via `WorkspaceProvider` (`syncCurrentUser` + `ensureDefault`).
  - **Composio:** Keep email connect flows scoped to `"gmail" | "outlook"` and always route link creation through `connectEmailAccount` with `assertAllowedCallbackUrl` (do not re-export raw `composio.api().createConnectLink`). Maintenance crons live in `convex/crons.ts` and `convex/composioJobs.ts`.
  - **Firecrawl:** Use `FirecrawlClient(components.firecrawl)` from `@firecrawl/firecrawl-convex` (never hand-roll REST calls); track durable crawls in an app-owned workspace table, cap crawl limits, and default to `mode: "poll"` when `FIRECRAWL_WEBHOOK_SECRET` is unset.
  - **AI Agent & Supermemory:** Gate `@convex-dev/agent` threads via app-owned `agentThreads` ownership checks (`requireWorkspaceMember` + `userId`), inject verified `workspaceId` into tool closures, use `@ai-sdk/google` (`GOOGLE_GENERATIVE_AI_API_KEY`, not Convex AI Gateway), and namespace Supermemory strictly by `workspaceId` with graceful fallback.
  - **Treg:** Route structured social/contact/ad lookups through `convex/lib/treg.ts` with `X-Treg-Route-Max-Cost` ceilings, never loop Treg calls over unbounded tables, and treat emails as confirmed only when `_treg.verification.verdict === "valid"`.
- **Tooling philosophy:** Before building custom tools or infrastructure from scratch, consider existing prebuilt or open-source alternatives and confirm with the user.

## Security & Secrets

- Never read, print, hardcode, or commit `.env.local` or any API keys, webhook secrets, or tokens. Keep `.env.example` limited to variable names and comments.
- Do not include personal email addresses, secrets, or local machine paths in `hackathon.md` or committed docs.

## Build Break, OpenSpec & Git Workflow

- **OpenSpec workflow:** Check `openspec list --json` before modifying shared files (`convex/schema.ts`, `convex/crmAgent.ts`, `convex/crmAgentTools.ts`, `components/ai/copilot-drawer.tsx`, `components/site-header.tsx`). Enforce all UI copy, icon-rail sidebar, progressive-disclosure form, and human-in-the-loop standards up front while implementing any OpenSpec change so follow-up polish is not needed.
- **Do not commit or push** unless the user explicitly asks. Never push to the remote repository until the user confirms the changes work and are ready.
- Keep `hackathon.md` accurate and updated from checked-in code/config evidence only (follow `.agents/skills/buildbreak/SKILL.md`). Only list partners from `.agents/skills/buildbreak/references/partners.md`.
- Preserve the auto-managed `convex-agent-rules`, `nextjs-agent-rules`, and `nextjs-agent-upgrade` blocks at the top of this file.

## Verification

Run these before finishing changes:

```bash
pnpm typecheck && pnpm lint && npx next build
```

For backend-only edits, confirm `convex dev` stays clean alongside `pnpm typecheck && pnpm lint`. For UI or auth flow edits, also smoke-check the affected routes against the running dev server (`http://localhost:3000`).
