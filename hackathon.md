# Hackathon log

- **Project:** buildbreak
- **Event:** Build Break
- **What it does:** Influencer agency revenue operations CRM built with Next.js, shadcn/ui, Convex, and WorkOS AuthKit for managing brands, campaigns, creators, deals, contracts, tasks, and invoicing.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** @convex-dev/workos-authkit
- **Partner stack:** convex, workos
- **Convex features:** schema, tables, indexes, full-text search, queries, mutations, internal mutations, HTTP actions, crons, file storage, pagination, registered component
- **Auth:** WorkOS
- **AI models:** none
- **Started:** 2026-12-25T16:33:25Z
- **Last updated:** 2026-12-25T17:02:04Z

## Partner evidence

- **Convex:** schema, indexes, full-text search, queries, mutations, file storage, daily overdue-invoice cron, and HTTP router (`convex/schema.ts`, `convex/deals.ts`, `convex/files.ts`, `convex/crons.ts`, `convex/http.ts`)
- **WorkOS:** AuthKit component registered in Convex, webhook sync into `users`, JWT auth config, Next.js AuthKit middleware and sign-in/sign-up/callback routes (`convex/convex.config.ts`, `convex/auth.config.ts`, `convex/auth.ts`, `middleware.ts`, `components/ConvexClientProvider.tsx`, `app/callback/route.ts`, `app/sign-in/route.ts`, `app/sign-up/route.ts`)

## Log

### 2026-12-25
Scaffolded the fresh `nextjs-shadcn` Convex starter (package name `buildbreak`), upgraded Tailwind to v4 with the custom OKLCH theme, and replaced the starter chat demo with a clean dashboard shell covering Overview, Brands, Campaigns, Creators, Deals, Contracts, Tasks, Templates, and Settings (no product UI features yet). Installed and wired `@convex-dev/workos-authkit` and `@workos-inc/authkit-nextjs` with user webhook syncing and AuthKit routes. Built the complete multi-tenant Convex backend (`users`, `workspaces`, `workspaceMembers`, `brands`, `creators`, `campaigns`, `deals`, `contracts`, `tasks`, `emailTemplates`), server-computed deal margins, Convex file storage helpers, and a daily `08:00 UTC` overdue-invoice audit cron. No Git repository is initialized yet, and no Convex deployment is linked yet, so `npx convex codegen` still needs to run after linking a project. Verified `npm run lint` and `npx next build` pass cleanly.
