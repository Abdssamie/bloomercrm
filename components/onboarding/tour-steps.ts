import type { Step } from "react-joyride";

export const PRODUCT_TOUR_STEPS: Step[] = [
  {
    target: '[data-tour="workspace-switcher"]',
    title: "Switch agency workspaces",
    content:
      "Move between client workspaces or launch a dedicated demo sandbox without mixing live records.",
    placement: "right",
  },
  {
    target: '[data-tour="command-search"]',
    title: "Jump anywhere fast",
    content:
      "Press Command+K (or Ctrl+K) to search brands, creators, and campaigns from any screen.",
    placement: "bottom",
  },
  {
    target: '[data-tour="overview-kpis"]',
    title: "Track revenue at a glance",
    content:
      "Monitor gross pipeline value, net agency margin, open deals, and overdue invoices in real time.",
    placement: "bottom",
  },
  {
    target: '[data-tour="nav-campaigns"]',
    title: "Campaigns and shortlist portals",
    content:
      "Open any campaign to share a private shortlist review link where brands approve creators without seeing margins.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-deals"]',
    title: "Deal pipeline and billing",
    content:
      "Drag deals across workflow stages, track deliverables and contracts, and monitor invoice statuses.",
    placement: "right",
  },
  {
    target: '[data-tour="nav-templates"]',
    title: "Templates and outreach drafts",
    content:
      "Author reusable merge-variable email templates and review outreach drafts before sending.",
    placement: "right",
  },
  {
    target: '[data-tour="tour-replay"]',
    title: "Replay this walkthrough anytime",
    content:
      "Come back to this guide whenever you want a quick refresher on the core workspace flow.",
    placement: "bottom",
  },
];
