import type { Placement } from "react-joyride";

export type JudgeStepAutoAction =
  | "deals-kanban"
  | "deals-list"
  | "tasks-kanban"
  | "open-first-campaign"
  | "open-copilot"
  | "close-copilot";

export interface JudgeTourStep {
  id: string;
  title: string;
  route: string;
  target: string;
  fallbackTarget?: string;
  placement: Placement;
  description: string;
  autoAction?: JudgeStepAutoAction;
}

export const JUDGE_TOUR_STEPS: readonly JudgeTourStep[] = [
  {
    id: "overview-kpis",
    title: "Real-Time Revenue Ops Dashboard",
    route: "/dashboard",
    target: '[data-tour="overview-kpis"]',
    fallbackTarget: '[data-tour="page-content"]',
    placement: "bottom",
    description:
      "Every KPI card, chart, and summary row subscribes to bounded, workspace-scoped Convex queries that update live across tabs. Launch a seeded Demo Sandbox anytime from Quick Start or Settings → Workspace.",
  },
  {
    id: "global-search",
    title: "Full-Text Search (⌘K)",
    route: "/dashboard",
    target: '[data-tour="command-search"]',
    placement: "bottom",
    description:
      "Press Command+K / Ctrl+K anywhere to query Convex full-text search indexes across brands, creators, and campaigns with strict server-side workspace isolation.",
  },
  {
    id: "brands-enrichment",
    title: "Brands, Firecrawl & Treg Enrichment",
    route: "/brands",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Each brand row's ⋯ menu launches review-and-apply enrichment. Firecrawl v2 scrapes and summarizes the brand website, while Treg fetches strictly verified contact emails and active Meta Ad Library checks before you choose which fields to apply.",
  },
  {
    id: "campaigns-list",
    title: "Campaigns & Server Rollups",
    route: "/campaigns",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Campaigns track budgets, timelines, and server-computed rollups for projected margin, budget utilization, and brand shortlist approval counts.",
  },
  {
    id: "campaign-portal",
    title: "Public Brand Shortlist Portal",
    route: "/campaigns",
    target: '[data-tour="campaign-portal-card"]',
    fallbackTarget: '[data-tour="page-content"]',
    placement: "bottom",
    autoAction: "open-first-campaign",
    description:
      "WorkOS AuthKit keeps /portal/* publicly accessible while protecting every CRM route. Shareable tokens power live approve/reject feedback via Convex queries that strictly strip creator payouts and agency margins.",
  },
  {
    id: "creators-treg",
    title: "Creators & Live Social Metrics",
    route: "/creators",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Creator profiles support cost-capped Treg lookups for TikTok, Instagram, and YouTube metrics alongside Firecrawl profile enrichment, with estimated CPM and typical payout tracking in your workspace currency.",
  },
  {
    id: "deals-kanban",
    title: "Deal Pipeline Kanban",
    route: "/deals",
    target: '[data-tour="page-content"]',
    placement: "top",
    autoAction: "deals-kanban",
    description:
      "Deals auto-switch into the drag-and-drop Kanban board here. Stage moves update optimistically and persist to Convex, while agency margins are always recomputed server-side.",
  },
  {
    id: "deals-list",
    title: "Deal Billing & Printable Invoices",
    route: "/deals",
    target: '[data-tour="page-content"]',
    placement: "top",
    autoAction: "deals-list",
    description:
      "In List view you can update workflow stages inline, mark invoices paid, or open printable invoice previews inside a strict CSP-sandboxed iframe via each row's ⋯ menu.",
  },
  {
    id: "contracts-storage",
    title: "Contracts, File Storage & Margin Safety",
    route: "/contracts",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Uploads are validated in Convex file storage (MIME allowlist, 20 MB cap, automatic orphan cleanup). Default previews are signer-aware so creator contracts omit Brand Price and brand contracts omit Creator Payout.",
  },
  {
    id: "tasks-kanban",
    title: "Tasks Kanban & Collaboration",
    route: "/tasks",
    target: '[data-tour="page-content"]',
    placement: "top",
    autoAction: "tasks-kanban",
    description:
      "Drag tasks across To Do, In Progress, and Done or edit inline in List view. Every update syncs live across workspace members via Convex subscriptions.",
  },
  {
    id: "email-templates",
    title: "Email Templates & Playbooks",
    route: "/templates",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Author reusable outreach playbooks with safe merge-variable fallback syntax, pre-flight warnings for missing data, and one-click single or batch drafting.",
  },
  {
    id: "document-templates",
    title: "Admin HTML/CSS Document Templates",
    route: "/templates?tab=documents",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Workspace owners and admins can customize invoice and contract templates with live CSP-sandboxed previews and strict placeholder and HTML/CSS validation.",
  },
  {
    id: "email-drafts",
    title: "Research Drafts & Direct Sending",
    route: "/templates?tab=drafts",
    target: '[data-tour="page-content"]',
    placement: "top",
    description:
      "Review drafts generated with opt-in Firecrawl web research, copy or open them in your mail app, or send them directly through your connected Gmail or Outlook inbox via Composio.",
  },
  {
    id: "copilot-agent",
    title: "AI Copilot, Durable Crawls & Memory",
    route: "/dashboard",
    target: '[data-slot="copilot-panel"]',
    placement: "left",
    autoAction: "open-copilot",
    description:
      "Copilot uses @convex-dev/agent for streaming threads, formatted Markdown responses, and bounded CRM CRUD tools. It runs durable multi-page Firecrawl crawls, recalls workspace-namespaced Supermemory context, and invokes Treg for live research.",
  },
  {
    id: "composio-inboxes",
    title: "Connected Gmail & Outlook Inboxes",
    route: "/settings?tab=inboxes",
    target: '[role="tabpanel"][data-state="active"]',
    fallbackTarget: '[data-tour="page-content"]',
    placement: "top",
    autoAction: "close-copilot",
    description:
      "Managed OAuth connections run through Composio with callback origin validation, automatic callback redirect sync, webhook handling, and scheduled crons to expire stale links and prune trigger events.",
  },
  {
    id: "workos-and-sentry",
    title: "AuthKit Multi-Tenancy & Sentry Observability",
    route: "/settings?tab=account",
    target: '[role="tabpanel"][data-state="active"]',
    fallbackTarget: '[data-tour="page-content"]',
    placement: "top",
    description:
      "WorkOS AuthKit handles sign-in, webhooks, user sync, and workspace RBAC. Sentry v11 instruments Next.js client and server (scrubbing sensitive /portal/* and /callback URL tokens) plus Convex exception reporting for external integrations.",
  },
];
