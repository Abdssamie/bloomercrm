import type { Step } from "react-joyride";

export const PRODUCT_TOUR_STEPS: Step[] = [
  {
    target: '[data-tour="workspace-switcher"]',
    title: "Welcome & workspaces",
    content:
      "Switch between agency or client workspaces here, each with its own currency, team members, and records. You can also launch or reset an isolated Demo Sandbox from Settings → Workspace.",
    placement: "right",
  },
  {
    target: '[data-tour="command-search"]',
    title: "Instant global search",
    content:
      "Press Command+K (or Ctrl+K) from any screen to search brands, creators, and campaigns and jump straight to the record you need.",
    placement: "bottom",
  },
  {
    target: '[data-tour="overview-kpis"]',
    title: "Revenue overview & analytics",
    content:
      "Track gross pipeline value, net agency margin, overdue revenue, and open deals in real time. Below the KPIs you'll find workflow, shortlist, invoice, and contract charts plus clickable recent deals and upcoming tasks.",
    placement: "bottom",
  },
  {
    target: '[data-tour="nav-brands"]',
    title: "Brands & lead enrichment",
    content:
      "Manage prospect and active brand accounts, contact details, reply statuses, and notes. Open a row menu to copy emails, run opt-in web research & enrichment, or draft tailored outreach.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-campaigns"]',
    title: "Campaigns & shortlist portals",
    content:
      "Track campaign budgets, timelines, and live deal rollups. Inside any campaign you can enable a private, shareable Brand Shortlist Portal where clients approve or reject creators with feedback—strictly hiding payouts and agency margins.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-creators"]',
    title: "Creators & rates",
    content:
      "Maintain your vetted creator roster with platform metrics, estimated CPM, typical payouts, rates in your workspace currency, legal and shipping addresses, and review-and-apply profile enrichment.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-deals"]',
    title: "Deal pipeline & invoicing",
    content:
      "Work in Kanban or List view to move deals across workflow stages, track shortlist decisions, and view automatically calculated agency margins. Preview printable invoices and mark invoices paid right from the list.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-contracts"]',
    title: "Contracts & document previews",
    content:
      "Track Draft, Sent, Signed, Declined, and Voided agreements, attach draft or signed copies, and preview signer-aware contracts that avoid exposing agency margin to creators. Marking sent or signed syncs the parent deal stage automatically.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-tasks"]',
    title: "Tasks & follow-ups",
    content:
      "Coordinate team action items across To Do, In Progress, and Done on the drag-and-drop Kanban board or inline-editable List view, linked directly to campaigns and deals with priority signals and overdue dates.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-templates"]',
    title: "Email & document templates",
    content:
      "Create reusable email outreach playbooks with live merge variables and safe fallbacks, plus customizable HTML/CSS invoice and contract templates for workspace owners and admins.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-drafts"]',
    title: "Email drafts & direct sending",
    content:
      "Review, edit, copy, open in your mail app, or send personalized single and batch outreach drafts directly from your connected Gmail or Outlook inbox.",
    placement: "right",
  },
  {
    target: '[data-tour="copilot-trigger"]',
    title: "Revenue Ops Copilot",
    content:
      "Press Command+J (or Ctrl+J) anywhere to open Copilot. Ask pipeline questions, research brands and creators, run multi-page site scans, create or update CRM records, and save email drafts with searchable conversation history.",
    placement: "bottom",
  },
  {
    target: '[data-tour="nav-settings"]',
    title: "Settings & connected inboxes",
    content:
      "Manage your account, workspace currency, email signature and custom template variables, team member roles, connected Gmail or Outlook inboxes, and the Demo Sandbox.",
    placement: "right",
  },
  {
    target: '[data-tour="tour-replay"]',
    title: "Replay this guide anytime",
    content:
      "You're all set! Click Product tour in the header from any page whenever you want to jump back to Overview and walk through these features again.",
    placement: "bottom",
  },
];
