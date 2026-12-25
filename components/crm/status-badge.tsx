"use client";

import { Badge } from "@/components/ui/badge";
import { formatEnumLabel } from "@/lib/format";

const POSITIVE_STATUSES = new Set([
  "active_client",
  "active",
  "onboarded",
  "paid",
  "brand_approved",
  "signed",
  "contract_signed",
  "live",
  "completed",
  "done",
  "replied",
]);

const DESTRUCTIVE_STATUSES = new Set([
  "overdue",
  "rejected",
  "declined",
  "failed",
  "blacklisted",
  "bounced",
  "urgent",
  "not_interested",
]);

const SUBTLE_STATUSES = new Set([
  "dormant",
  "not_contacted",
  "not_needed",
  "cancelled",
  "voided",
  "draft",
  "drafting",
  "on_hold",
  "collected",
  "low",
  "todo",
]);

export function StatusBadge({
  value,
  label,
}: {
  value: string;
  label?: string;
}) {
  const variant = DESTRUCTIVE_STATUSES.has(value)
    ? "destructive"
    : POSITIVE_STATUSES.has(value)
      ? "default"
      : SUBTLE_STATUSES.has(value)
        ? "secondary"
        : "outline";

  return (
    <Badge variant={variant} className="whitespace-nowrap font-normal">
      {label ?? formatEnumLabel(value)}
    </Badge>
  );
}
