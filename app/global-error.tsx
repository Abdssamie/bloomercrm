"use client";

import * as Sentry from "@sentry/nextjs";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                <AlertTriangle className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-base font-semibold tracking-tight">
                  Something went wrong
                </h1>
                <p className="text-sm text-muted-foreground">
                  An unexpected error interrupted this page. Try reloading the
                  view or return to the overview.
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Button type="button" onClick={reset}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Try again
              </Button>
              <Button asChild variant="outline">
                <Link href="/">
                  <Home className="size-4" aria-hidden="true" />
                  Return to overview
                </Link>
              </Button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
