"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function WorkspaceAuthGate({
  returnTo,
  title = "Sign in required",
  description = "Sign in with WorkOS AuthKit to access your agency workspace.",
}: {
  returnTo: string;
  title?: string;
  description?: string;
}) {
  return (
    <div className="px-4 lg:px-6">
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardFooter className="flex gap-2">
          <Button asChild>
            <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>
              Sign in
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/sign-up?returnTo=${encodeURIComponent(returnTo)}`}>
              Create account
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export function CrmEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center">
      <div className="bg-muted text-muted-foreground mb-3 flex size-10 items-center justify-center rounded-lg">
        <Icon className="size-5" />
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-muted-foreground mt-1 max-w-sm text-xs">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
