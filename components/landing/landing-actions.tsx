"use client";

import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const SIGN_IN_HREF = "/sign-in?returnTo=/dashboard";
const SIGN_UP_HREF = "/sign-up?returnTo=/dashboard";

const LIME_CTA_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-[14px] border-2 border-[#111322] bg-[#D9FF00] px-6 py-3 text-sm font-semibold text-[#111322] shadow-[0_4px_0_0_#111322] transition-all hover:translate-y-0.5 hover:bg-[#e3ff3d] hover:shadow-[0_2px_0_0_#111322] active:translate-y-1 active:shadow-none";

const LIME_CTA_SM_CLASS =
  "inline-flex items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#111322] bg-[#D9FF00] px-5 py-2.5 text-sm font-semibold text-[#111322] shadow-[0_3px_0_0_#111322] transition-all hover:translate-y-0.5 hover:bg-[#e3ff3d] hover:shadow-[0_1px_0_0_#111322] active:translate-y-1 active:shadow-none";

export function LandingHeaderActions() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <Link href="/dashboard" className={LIME_CTA_SM_CLASS}>
        <span>Open dashboard</span>
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <Link
        href={SIGN_IN_HREF}
        className="text-sm font-medium text-white/95 transition-opacity hover:opacity-80"
      >
        Log in
      </Link>
      <Link href={SIGN_UP_HREF} className={LIME_CTA_SM_CLASS}>
        Start workspace
      </Link>
    </div>
  );
}

export function LandingHeroActions({ className }: { className?: string }) {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <div className={cn("flex flex-wrap items-center gap-4", className)}>
        <Link href="/dashboard" className={LIME_CTA_CLASS}>
          <span>Open dashboard</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <Link
          href="#features"
          className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-white/90 underline-offset-4 hover:text-white hover:underline"
        >
          See how it works
        </Link>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-4", className)}>
      <Link href={SIGN_UP_HREF} className={LIME_CTA_CLASS}>
        <span>Start free workspace</span>
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
      <Link
        href={SIGN_IN_HREF}
        className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-white/90 underline-offset-4 hover:text-white hover:underline"
      >
        Sign in
      </Link>
    </div>
  );
}

export function LandingCtaActions() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link href="/dashboard" className={LIME_CTA_CLASS}>
          <span>Go to dashboard</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <Link href={SIGN_UP_HREF} className={LIME_CTA_CLASS}>
        <span>Create workspace</span>
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
      <Link
        href={SIGN_IN_HREF}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white/90 underline-offset-4 hover:text-white hover:underline"
      >
        Sign in
      </Link>
    </div>
  );
}
