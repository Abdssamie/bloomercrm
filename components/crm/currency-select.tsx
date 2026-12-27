"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const COMMON_CURRENCIES = [
  { code: "EUR", label: "EUR — Euro" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "CAD", label: "CAD — Canadian Dollar" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "CHF", label: "CHF — Swiss Franc" },
  { code: "SEK", label: "SEK — Swedish Krona" },
  { code: "NOK", label: "NOK — Norwegian Krone" },
  { code: "DKK", label: "DKK — Danish Krone" },
  { code: "JPY", label: "JPY — Japanese Yen" },
] as const;

export function CurrencySelect({
  id,
  value,
  onValueChange,
  disabled,
  className,
  ariaLabel = "Currency",
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const normalized = value.trim().toUpperCase() || "EUR";
  const hasCustom = !COMMON_CURRENCIES.some((entry) => entry.code === normalized);

  return (
    <Select
      value={normalized}
      onValueChange={onValueChange}
      disabled={disabled}
    >
      <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
        <SelectValue placeholder="Select currency" />
      </SelectTrigger>
      <SelectContent>
        {hasCustom ? (
          <SelectItem value={normalized}>{normalized} — Custom</SelectItem>
        ) : null}
        {COMMON_CURRENCIES.map((entry) => (
          <SelectItem key={entry.code} value={entry.code}>
            {entry.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
