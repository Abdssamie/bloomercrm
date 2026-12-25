# Hackathon log

- **Project:** Bloomshine Revenue Ops
- **Event:** Build Break
- **What it does:** Influencer agency revenue operations CRM built with Next.js, shadcn/ui, Convex, WorkOS AuthKit, and Composio for managing brands, campaigns, creators, deals, contracts, tasks, invoicing, and connected Gmail/Outlook inboxes.
- **Live app:** not deployed
- **Repo:** https://github.com/Abdssamie/bloomercrm
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** @convex-dev/workos-authkit, @composio/convex
- **Partner stack:** convex, workos, composio
- **Convex features:** schema, tables, indexes, full-text search, queries, mutations, actions, internal mutations, HTTP actions, crons, file storage, realtime queries, pagination, registered components
- **Auth:** WorkOS
- **AI models:** none
- **Started:** 2026-12-25T17:56:21Z
- **Last updated:** 2026-12-25T18:38:43Z

## Partner evidence

- **Convex:** schema, indexes, full-text search, queries, mutations, actions, realtime queries, file storage, crons, and HTTP router (`convex/schema.ts`, `convex/deals.ts`, `convex/files.ts`, `convex/crons.ts`, `convex/http.ts`, `components/workspace-context.tsx`)
- **WorkOS:** AuthKit component registered in Convex, webhook sync into `users`, JWT auth config, `authkitProxy`, safe `returnTo` sign-in/sign-up/sign-out/callback routes, error recovery page, impersonation banner, automatic session-to-Convex user and default workspace sync, live workspace switcher, and account/workspace/members settings UI (`convex/convex.config.ts`, `convex/auth.config.ts`, `convex/auth.ts`, `proxy.ts`, `lib/auth-redirect.ts`, `components/ConvexClientProvider.tsx`, `components/workspace-context.tsx`, `components/workspace-switcher.tsx`, `components/nav-user.tsx`, `components/settings/settings-view.tsx`, `app/callback/route.ts`, `app/sign-in/route.ts`, `app/sign-up/route.ts`, `app/sign-out/route.ts`, `app/auth-error/page.tsx`)
- **Composio:** optional `@composio/convex` component registered in Convex (env vars declared optional until configured) with auth-scoped Gmail/Outlook OAuth connect helpers, webhook route (`/composio/webhook`), and maintenance crons (`convex/convex.config.ts`, `convex/composio.ts`, `convex/composioJobs.ts`, `convex/http.ts`, `convex/crons.ts`)

## Log

### 2026-12-25 - 5d615be
Scaffolded the fresh `nextjs-shadcn` Convex starter (package name `buildbreak`), upgraded Tailwind to v4 with the custom OKLCH theme, and replaced the starter chat demo with the `convex-zen` shadcn `inset` sidebar dashboard shell covering Overview, Brands, Campaigns, Creators, Deals, Contracts, Tasks, Templates, and Settings. Installed and wired `@convex-dev/workos-authkit` and `@workos-inc/authkit-nextjs` with user webhook syncing and AuthKit routes. Built the complete multi-tenant Convex backend (`users`, `workspaces`, `workspaceMembers`, `brands`, `creators`, `campaigns`, `deals`, `contracts`, `tasks`, `emailTemplates`), server-computed deal margins, Convex file storage helpers, and a daily `08:00 UTC` overdue-invoice audit cron.

### 2026-12-25 - d892c95
Migrated Next.js `middleware.ts` to `proxy.ts` to clear the Next.js 16 deprecation warning.

### 2026-12-25 - 574eee4
Integrated `@composio/convex` (optional env vars until configured) for managed Gmail and Outlook OAuth connections with auth-checked `connectEmailAccount` (callback origin validation), `listEmailConnections`, `/composio/webhook`, and maintenance crons to expire stale connections every 10 minutes and prune old trigger events daily (`convex/convex.config.ts`, `convex/composio.ts`, `convex/composioJobs.ts`, `convex/http.ts`, `convex/crons.ts`, `.env.example`). Completed WorkOS AuthKit end-to-end: migrated `proxy.ts` to `authkitProxy`, added safe `returnTo` handling across `/sign-in` and `/sign-up`, added `/sign-out` and `/auth-error`, enabled `<Impersonation />`, added automatic WorkOS-to-Convex user and default workspace sync (`WorkspaceProvider`), wired `WorkspaceSwitcher` and `NavUser` to live Convex queries, and shipped the `/settings` view (Account, Workspace, Members) with URL-driven `?tab=` state synced from `NavUser` and `WorkspaceSwitcher` (`app/settings/page.tsx`, `components/settings/settings-view.tsx`, `components/nav-user.tsx`, `components/workspace-switcher.tsx`).
