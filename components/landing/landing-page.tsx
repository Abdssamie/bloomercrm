import {
  Check,
  FileText,
  Handshake,
  Lock,
  Mail,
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

/**
 * True SVG mask die-cut collage: white reveals the photo, black punches
 * seamlessly through to the hero background (zero seams or rectangular drop shadows).
 */
function HeroCollage() {
  return (
    <div className="relative mx-auto w-full max-w-[590px] lg:ml-auto lg:mr-0">
      <svg
        viewBox="0 0 600 620"
        className="block h-auto w-full select-none"
        role="img"
        aria-label="Creator holding a minimalist skincare serum bottle framed by geometric die-cut shapes"
      >
        <defs>
          <mask id="bloomshine-hero-mask">
            {/* Base canvas hidden */}
            <rect width="600" height="620" fill="black" />

            {/* Main tall editorial photo column */}
            <rect x="110" y="0" width="415" height="620" fill="white" />

            {/* Top-right mosaic: protruding photo triangle + punched inner triangles */}
            <polygon points="525,0 595,70 525,70" fill="white" />
            <polygon points="455,0 525,0 525,70" fill="black" />
            <polygon points="455,70 525,70 525,140" fill="black" />

            {/* Mid-left geometric pinwheel: two photo triangles sticking left + two punched bites */}
            <polygon points="10,170 110,270 10,270" fill="white" />
            <polygon points="10,270 110,270 110,370" fill="white" />
            <polygon points="110,170 185,245 110,245" fill="black" />
            <polygon points="110,270 185,270 185,345" fill="black" />

            {/* Mid-right square cutout with 8-point photo star inside */}
            <rect x="462" y="295" width="128" height="128" fill="black" />
            <path
              d="M526 309 L541 334 L568 325 L560 352 L584 359 L560 374 L568 401 L541 392 L526 416 L511 392 L484 401 L492 374 L468 359 L492 352 L484 325 L511 334 Z"
              fill="white"
            />

            {/* Lower-right 8-point starburst punched into right edge */}
            <path
              d="M526 456 L543 485 L575 475 L565 507 L594 524 L565 541 L575 573 L543 563 L526 592 L509 563 L477 573 L487 541 L458 524 L487 507 L477 475 L509 485 Z"
              fill="black"
            />

            {/* Bottom-left pair: photo-masked flower sticking OUT left + solid punched flower on bottom edge */}
            <g transform="translate(64 552)" fill="white">
              <rect x="-13" y="-56" width="26" height="112" rx="3" />
              <rect
                x="-13"
                y="-56"
                width="26"
                height="112"
                rx="3"
                transform="rotate(45)"
              />
              <rect
                x="-13"
                y="-56"
                width="26"
                height="112"
                rx="3"
                transform="rotate(90)"
              />
              <rect
                x="-13"
                y="-56"
                width="26"
                height="112"
                rx="3"
                transform="rotate(135)"
              />
            </g>

            <g transform="translate(184 552)" fill="black">
              <rect x="-15" y="-62" width="30" height="124" rx="3" />
              <rect
                x="-15"
                y="-62"
                width="30"
                height="124"
                rx="3"
                transform="rotate(45)"
              />
              <rect
                x="-15"
                y="-62"
                width="30"
                height="124"
                rx="3"
                transform="rotate(90)"
              />
              <rect
                x="-15"
                y="-62"
                width="30"
                height="124"
                rx="3"
                transform="rotate(135)"
              />
            </g>
          </mask>
        </defs>

        <image
          href="/images/hero-creator.jpg"
          x="0"
          y="0"
          width="600"
          height="620"
          preserveAspectRatio="xMidYMid slice"
          mask="url(#bloomshine-hero-mask)"
        />
      </svg>
    </div>
  );
}

export function LandingPage() {
  return (
    <div className="bg-background text-foreground min-h-svh">
      {/* Full-Bleed Primary Purple Editorial Hero & Header */}
      <div className="bg-primary text-primary-foreground relative overflow-hidden">
        <header className="relative z-20 mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-4 px-6 sm:px-10 lg:px-14">
          <div className="flex items-center gap-12">
            <Link href="/" className="group flex flex-col leading-none">
              <span className="font-serif text-[1.85rem] font-bold italic tracking-tight text-white">
                Bloomshine
              </span>
              <span className="mt-0.5 text-[11px] font-medium tracking-wide text-white/80">
                influencer agency workspace
              </span>
            </Link>

            <nav
              aria-label="Primary"
              className="hidden items-center gap-8 text-sm font-medium text-white/90 md:flex"
            >
              <Link
                href="#features"
                className="transition-opacity hover:opacity-75"
              >
                Features
              </Link>
              <Link
                href="#workflow"
                className="transition-opacity hover:opacity-75"
              >
                Workflow
              </Link>
              <Link
                href="#portal"
                className="transition-opacity hover:opacity-75"
              >
                Client portal
              </Link>
            </nav>
          </div>

          <LandingHeaderActions />
        </header>

        <section className="relative mx-auto grid max-w-[1440px] items-center gap-10 px-6 pt-4 pb-10 sm:px-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-6 lg:px-14 lg:pt-2 lg:pb-10">
          <div className="relative z-10 max-w-2xl">
            <h1 className="text-[2.75rem] leading-[1.05] font-semibold tracking-[-0.03em] text-white sm:text-[3.75rem] xl:text-[4.5rem]">
              <span className="sm:whitespace-nowrap">Influencer Campaigns</span>
              <br />
              <span className="relative inline-block px-2 font-serif font-normal italic">
                <span className="relative z-10">that close</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 290 96"
                  fill="none"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute -inset-x-3 -inset-y-2 h-[calc(100%+16px)] w-[calc(100%+24px)]"
                >
                  <path
                    d="M34 18 C108 3, 252 6, 276 42 C292 67, 224 91, 134 90 C44 89, 5 66, 13 38 C20 14, 114 9, 214 14"
                    stroke="#D9FF00"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>{" "}
              in one
              <br />
              workspace
            </h1>

            <p className="mt-7 max-w-lg text-base leading-relaxed text-white/90 sm:text-lg">
              Pitch brands, share private creator shortlists for client
              approval, track real agency margins, and get every invoice paid.
            </p>

            <LandingHeroActions className="mt-9" />
          </div>

          <div className="relative z-10">
            <HeroCollage />
          </div>
        </section>
      </div>

      <main>
        {/* Features */}
        <section
          id="features"
          className="mx-auto max-w-[1440px] px-6 py-20 sm:px-10 sm:py-24 lg:px-14"
        >
          <div className="max-w-2xl">
            <p className="text-primary font-mono text-xs font-semibold uppercase tracking-widest">
              Platform
            </p>
            <h2 className="mt-2.5 text-3xl font-semibold tracking-tight sm:text-4xl">
              Everything your agency needs,{" "}
              <span className="font-serif font-normal italic">
                without the spreadsheets.
              </span>
            </h2>
            <p className="text-muted-foreground mt-3.5 text-base leading-relaxed">
              Replace scattered trackers, loose outreach threads, and manual
              margin math with one structured workflow built for creator deals.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="border-border bg-card group rounded-2xl border p-6 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-xl">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Workflow */}
        <section
          id="workflow"
          className="border-border/70 bg-muted/40 border-y py-20 sm:py-24"
        >
          <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-14">
            <div className="max-w-xl">
              <p className="text-primary font-mono text-xs font-semibold uppercase tracking-widest">
                Workflow
              </p>
              <h2 className="mt-2.5 text-3xl font-semibold tracking-tight sm:text-4xl">
                Built around how campaigns{" "}
                <span className="font-serif font-normal italic">
                  actually ship.
                </span>
              </h2>
            </div>

            <div className="border-border mt-12 grid gap-8 border-t pt-10 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step} className="space-y-2.5">
                  <span className="inline-flex rounded-md bg-[#D9FF00] px-2 py-0.5 font-mono text-xs font-bold text-[#111322]">
                    {item.step}
                  </span>
                  <h3 className="pt-1 text-base font-semibold tracking-tight">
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

        {/* Client Shortlist Portal */}
        <section
          id="portal"
          className="mx-auto grid max-w-[1440px] items-center gap-12 px-6 py-20 sm:px-10 sm:py-24 lg:grid-cols-2 lg:gap-16 lg:px-14"
        >
          <div>
            <p className="text-primary font-mono text-xs font-semibold uppercase tracking-widest">
              Client portal
            </p>
            <h2 className="mt-2.5 text-3xl font-semibold tracking-tight sm:text-4xl">
              Fast brand approvals.{" "}
              <span className="font-serif font-normal italic">
                Zero margin exposure.
              </span>
            </h2>
            <p className="text-muted-foreground mt-4 text-base leading-relaxed">
              Give every campaign a dedicated shortlist link clients can review
              in seconds. They see deliverables, metrics, and brand pricing —
              never creator payouts or internal margins.
            </p>
            <ul className="mt-6 space-y-3">
              {PORTAL_HIGHLIGHTS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm leading-relaxed"
                >
                  <span className="bg-primary text-primary-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                  <span className="text-foreground/90">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-border bg-card rounded-2xl border p-5 shadow-sm sm:p-6">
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
                  className="border-border bg-background/60 rounded-xl border p-4"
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
        </section>

        {/* Bottom Primary CTA Band */}
        <section className="bg-primary text-primary-foreground py-20 sm:py-24">
          <div className="mx-auto max-w-2xl px-6 text-center sm:px-10">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Ready to run your agency{" "}
              <span className="font-serif font-normal italic">
                from one place?
              </span>
            </h2>
            <p className="mt-4 text-base leading-relaxed text-white/85">
              Sign in and explore a pre-loaded demo agency immediately — brands,
              creators, shortlist portal, contracts, and billing ready to test.
            </p>
            <div className="mt-8">
              <LandingCtaActions />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-border/70 border-t">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 px-6 py-8 text-xs sm:flex-row sm:px-10 lg:px-14">
          <Link href="/" className="font-serif text-lg font-bold italic">
            Bloomshine
          </Link>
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
              Log in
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
