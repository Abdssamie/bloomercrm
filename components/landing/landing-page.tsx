import {
  Building2,
  Check,
  CheckSquare,
  FileText,
  Handshake,
  LayoutDashboard,
  Lock,
  Mail,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import {
  LandingCtaActions,
  LandingHeaderActions,
  LandingHeroActions,
} from "@/components/landing/landing-actions";
import { ModeToggle } from "@/components/mode-toggle";
import { Badge } from "@/components/ui/badge";

const FEATURES = [
  {
    icon: Handshake,
    title: "Pipeline and margins",
    description:
      "Track deals from first shortlist to paid invoice with agency margins calculated automatically in your workspace currency.",
  },
  {
    icon: ShieldCheck,
    title: "Brand shortlist portals",
    description:
      "Share a private link where clients approve or reject creators with feedback. Payouts and margins stay hidden.",
  },
  {
    icon: FileText,
    title: "Signer-aware contracts",
    description:
      "Store draft and signed agreements with clean document previews tailored separately for brands and creators.",
  },
  {
    icon: Users,
    title: "Creator roster and rates",
    description:
      "Keep vetted creators organized with platform metrics, estimated CPM, typical payouts, and shipping details.",
  },
  {
    icon: Mail,
    title: "Outreach and templates",
    description:
      "Build reusable email playbooks with safe merge variables, pre-flight warnings, and connected Gmail or Outlook sending.",
  },
  {
    icon: MessageSquare,
    title: "Built-in assistant",
    description:
      "Ask pipeline questions, research brands and creators, and save outreach drafts directly inside your workspace.",
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Source",
    description:
      "Add brands and vetted creators, or pull public profile details with review before applying updates.",
  },
  {
    step: "02",
    title: "Shortlist",
    description:
      "Launch campaigns and share a live client portal so brands approve creators without back-and-forth spreadsheets.",
  },
  {
    step: "03",
    title: "Close",
    description:
      "Move approved deals across Kanban stages, send contracts, and keep deal progress in sync as agreements sign.",
  },
  {
    step: "04",
    title: "Invoice",
    description:
      "Preview printable invoices, monitor overdue balances, and coordinate follow-up tasks with your team.",
  },
] as const;

const PREVIEW_NAV = [
  { icon: LayoutDashboard, label: "Overview", active: true },
  { icon: Building2, label: "Brands", active: false },
  { icon: Megaphone, label: "Campaigns", active: false },
  { icon: Users, label: "Creators", active: false },
  { icon: Handshake, label: "Deals", active: false },
  { icon: FileText, label: "Contracts", active: false },
  { icon: CheckSquare, label: "Tasks", active: false },
] as const;

const PREVIEW_KPIS = [
  { label: "Gross pipeline", value: "€142,500", note: "12 open deals" },
  { label: "Net agency margin", value: "€38,400", note: "26.9% avg margin" },
  { label: "Active campaigns", value: "6", note: "3 portals live" },
  { label: "Open tasks", value: "9", note: "2 due today" },
] as const;

const PREVIEW_DEALS = [
  {
    brand: "Northstar Skincare",
    campaign: "Spring Glow Launch",
    stage: "Contract sent",
    amount: "€18,000",
    margin: "€4,800",
  },
  {
    brand: "Lumen Athletics",
    campaign: "Summer Run Club",
    stage: "Brand approved",
    amount: "€24,500",
    margin: "€6,600",
  },
  {
    brand: "Atelier Roasters",
    campaign: "Cold Brew Series",
    stage: "Invoice paid",
    amount: "€12,000",
    margin: "€3,250",
  },
] as const;

const PORTAL_HIGHLIGHTS = [
  "No client account required to review a shared shortlist link",
  "Live approve or reject decisions with written brand feedback",
  "Creator payouts and agency margins are strictly excluded",
] as const;

const PORTAL_PREVIEW_ITEMS = [
  {
    creator: "Maya Lindqvist",
    meta: "Instagram · 184k followers · 4.2% eng.",
    deliverable: "2 Reels + 1 Story set",
    status: "Approved",
    approved: true,
    note: "Great visual fit for the spring launch brief.",
  },
  {
    creator: "Tomasz Nowak",
    meta: "YouTube · 96k subscribers · 5.1% eng.",
    deliverable: "1 Dedicated integration",
    status: "Pending review",
    approved: false,
    note: "Awaiting feedback from brand marketing lead.",
  },
] as const;

function BrandMark() {
  return (
    <span className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-md text-sm font-bold leading-none">
      B
    </span>
  );
}

export function LandingPage() {
  return (
    <div className="bg-background text-foreground min-h-svh">
      <header className="border-border/70 bg-background/85 sticky top-0 z-40 border-b backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight"
          >
            <BrandMark />
            <span>Bloomshine</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm md:flex"
          >
            <Link
              href="#features"
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Features
            </Link>
            <Link
              href="#workflow"
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Workflow
            </Link>
            <Link
              href="#portal"
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Client portal
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ModeToggle variant="ghost" />
            <LandingHeaderActions />
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge
              variant="outline"
              className="border-border bg-card text-muted-foreground mb-6 px-3 py-1 text-xs font-medium"
            >
              Revenue operations for influencer agencies
            </Badge>
            <h1 className="text-foreground text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
              Run every campaign, deal, and invoice in one calm workspace.
            </h1>
            <p className="text-muted-foreground mx-auto mt-6 max-w-xl text-base leading-relaxed text-pretty sm:text-lg">
              Manage brands, creator shortlists, signer-aware contracts, and
              outreach from first pitch to paid invoice—with clear agency
              margins at every stage.
            </p>
            <div className="mt-8">
              <LandingHeroActions />
            </div>
            <p className="text-muted-foreground mt-4 text-xs">
              Includes an isolated demo workspace to explore the full pipeline
              immediately.
            </p>
          </div>

          <figure
            className="mx-auto mt-14 max-w-5xl sm:mt-16"
            aria-label="Illustrative preview of the Bloomshine Revenue Ops dashboard"
          >
            <div className="border-border bg-card overflow-hidden rounded-xl border shadow-lg">
              <div className="border-border bg-muted/40 flex items-center justify-between border-b px-4 py-2.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="bg-border size-2.5 rounded-full" />
                  <span className="bg-border size-2.5 rounded-full" />
                  <span className="bg-border size-2.5 rounded-full" />
                </div>
                <span className="text-muted-foreground font-mono text-[11px]">
                  Overview · Bloomshine Demo Agency
                </span>
                <span className="text-muted-foreground font-mono text-[11px]">
                  EUR
                </span>
              </div>

              <div className="grid min-h-[340px] md:grid-cols-[190px_1fr]">
                <div
                  className="border-border bg-sidebar/60 hidden border-r p-3 md:flex md:flex-col md:gap-1"
                  aria-hidden="true"
                >
                  <div className="mb-3 flex items-center gap-2 px-2 py-1.5">
                    <BrandMark />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">
                        Bloomshine
                      </p>
                      <p className="text-muted-foreground truncate text-[10px]">
                        Agency workspace
                      </p>
                    </div>
                  </div>
                  {PREVIEW_NAV.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className={
                          item.active
                            ? "bg-sidebar-accent text-sidebar-accent-foreground flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium"
                            : "text-muted-foreground flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs"
                        }
                      >
                        <Icon className="size-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-5 p-4 sm:p-6" aria-hidden="true">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold tracking-tight">
                        Overview
                      </p>
                      <p className="text-muted-foreground text-xs">
                        Live pipeline value, agency margin, and active work
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-[11px]">
                      Demo preview
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {PREVIEW_KPIS.map((kpi) => (
                      <div
                        key={kpi.label}
                        className="border-border bg-background/60 rounded-lg border p-3"
                      >
                        <p className="text-muted-foreground text-[11px]">
                          {kpi.label}
                        </p>
                        <p className="mt-1 font-mono text-base font-semibold tracking-tight sm:text-lg">
                          {kpi.value}
                        </p>
                        <p className="text-muted-foreground mt-0.5 text-[11px]">
                          {kpi.note}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="border-border overflow-hidden rounded-lg border">
                    <div className="border-border bg-muted/40 text-muted-foreground grid grid-cols-[1.4fr_1fr_auto] gap-3 border-b px-3.5 py-2 text-[11px] font-medium sm:grid-cols-[1.4fr_1.2fr_1fr_auto_auto]">
                      <span>Brand</span>
                      <span className="hidden sm:block">Campaign</span>
                      <span>Stage</span>
                      <span className="hidden text-right sm:block">Value</span>
                      <span className="text-right">Margin</span>
                    </div>
                    <div className="divide-border divide-y">
                      {PREVIEW_DEALS.map((deal) => (
                        <div
                          key={deal.brand}
                          className="grid grid-cols-[1.4fr_1fr_auto] items-center gap-3 px-3.5 py-2.5 text-xs sm:grid-cols-[1.4fr_1.2fr_1fr_auto_auto]"
                        >
                          <span className="truncate font-medium">
                            {deal.brand}
                          </span>
                          <span className="text-muted-foreground hidden truncate sm:block">
                            {deal.campaign}
                          </span>
                          <span className="text-muted-foreground truncate">
                            {deal.stage}
                          </span>
                          <span className="hidden text-right font-mono tabular-nums sm:block">
                            {deal.amount}
                          </span>
                          <span className="text-primary text-right font-mono font-medium tabular-nums">
                            {deal.margin}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <figcaption className="text-muted-foreground mt-3 text-center text-xs">
              Illustrative sample workspace view with fictional campaign records.
            </figcaption>
          </figure>
        </section>

        <section
          id="features"
          className="border-border/70 border-t py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-xl">
              <p className="text-primary font-mono text-xs font-medium uppercase tracking-wider">
                Features
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Everything an agency team needs, without the clutter.
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
                Replace disconnected spreadsheets, loose email threads, and
                manual margin tracking with one structured system.
              </p>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="border-border bg-card rounded-xl border p-6 transition-colors hover:border-foreground/20"
                  >
                    <div className="bg-accent text-accent-foreground flex size-9 items-center justify-center rounded-lg">
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold tracking-tight">
                      {feature.title}
                    </h3>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section
          id="workflow"
          className="border-border/70 bg-card/50 border-t py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-xl">
              <p className="text-primary font-mono text-xs font-medium uppercase tracking-wider">
                Workflow
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Built around how campaigns actually ship.
              </h2>
            </div>

            <div className="border-border mt-12 grid gap-8 border-t pt-8 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step} className="space-y-2.5">
                  <span className="text-muted-foreground font-mono text-xs">
                    {item.step}
                  </span>
                  <h3 className="text-base font-semibold tracking-tight">
                    {item.title}
                  </h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          id="portal"
          className="border-border/70 border-t py-20 sm:py-24"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
            <div>
              <p className="text-primary font-mono text-xs font-medium uppercase tracking-wider">
                Client portal
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Clear brand approvals. Zero margin exposure.
              </h2>
              <p className="text-muted-foreground mt-4 text-sm leading-relaxed sm:text-base">
                Give every campaign a dedicated shortlist link clients can
                review in seconds. They see deliverables, metrics, and brand
                pricing—never creator payouts or internal margins.
              </p>
              <ul className="mt-6 space-y-3">
                {PORTAL_HIGHLIGHTS.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-relaxed"
                  >
                    <span className="bg-accent text-primary mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
                      <Check className="size-3" aria-hidden="true" />
                    </span>
                    <span className="text-foreground/90">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-border bg-card rounded-xl border p-5 shadow-sm sm:p-6">
              <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b pb-4">
                <div>
                  <p className="text-sm font-semibold tracking-tight">
                    Spring Glow Launch
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Northstar Skincare · Client shortlist
                  </p>
                </div>
                <span className="text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]">
                  <Lock className="size-3" aria-hidden="true" />
                  Private link
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {PORTAL_PREVIEW_ITEMS.map((item) => (
                  <div
                    key={item.creator}
                    className="border-border bg-background/60 rounded-lg border p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">{item.creator}</p>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {item.meta}
                        </p>
                      </div>
                      <Badge
                        variant={item.approved ? "default" : "secondary"}
                        className="text-[11px]"
                      >
                        {item.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-3 text-xs">
                      {item.deliverable}
                    </p>
                    <p className="border-border text-muted-foreground mt-2 border-t pt-2 text-xs italic">
                      &ldquo;{item.note}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-border/70 border-t py-20 sm:py-24">
          <div className="mx-auto max-w-2xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Ready to streamline your agency pipeline?
            </h2>
            <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
              Create your workspace or explore the included demo agency to see
              every workflow live.
            </p>
            <div className="mt-8">
              <LandingCtaActions />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-border/70 border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-muted-foreground">
              Bloomshine Revenue Ops
            </span>
          </div>
          <nav
            aria-label="Footer"
            className="text-muted-foreground flex flex-wrap items-center justify-center gap-5"
          >
            <Link
              href="#features"
              className="hover:text-foreground transition-colors"
            >
              Features
            </Link>
            <Link
              href="#workflow"
              className="hover:text-foreground transition-colors"
            >
              Workflow
            </Link>
            <Link
              href="#portal"
              className="hover:text-foreground transition-colors"
            >
              Client portal
            </Link>
            <Link
              href="/sign-in?returnTo=/dashboard"
              className="hover:text-foreground transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="hover:text-foreground transition-colors"
            >
              Dashboard
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
