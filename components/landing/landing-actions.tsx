"use client";

import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const SIGN_IN_HREF = "/sign-in?returnTo=/dashboard";
const SIGN_UP_HREF = "/sign-up?returnTo=/dashboard";

export function LandingHeaderActions() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <Button asChild size="sm">
        <Link href="/dashboard">
          Open dashboard
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
        <Link href={SIGN_IN_HREF}>Sign in</Link>
      </Button>
      <Button asChild size="sm">
        <Link href={SIGN_UP_HREF}>Get started</Link>
      </Button>
    </div>
  );
}

export function LandingHeroActions() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="lg">
          <Link href="/dashboard">
            Open dashboard
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="#features">Explore features</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button asChild size="lg">
        <Link href={SIGN_UP_HREF}>
          Start free workspace
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Button>
      <Button asChild variant="outline" size="lg">
        <Link href={SIGN_IN_HREF}>Sign in</Link>
      </Button>
    </div>
  );
}

export function LandingCtaActions() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="lg">
          <Link href="/dashboard">
            Go to dashboard
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button asChild size="lg">
        <Link href={SIGN_UP_HREF}>
          Create workspace
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Button>
      <Button asChild variant="outline" size="lg">
        <Link href={SIGN_IN_HREF}>Sign in</Link>
      </Button>
    </div>
  );
}
