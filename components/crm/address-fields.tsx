"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Address } from "@/convex/lib/validators";

interface AddressFieldsProps {
  idPrefix: string;
  label: string;
  value: Address;
  onChange: (next: Address) => void;
}

export function AddressFields({
  idPrefix,
  label,
  value,
  onChange,
}: AddressFieldsProps) {
  const updateField = (field: keyof Address, nextValue: string) => {
    onChange({
      ...value,
      [field]: nextValue,
    });
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-sm font-medium">{label}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${idPrefix}-line1`}>Address line 1</Label>
          <Input
            id={`${idPrefix}-line1`}
            value={value.line1 ?? ""}
            onChange={(event) => updateField("line1", event.target.value)}
            placeholder="Street address"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${idPrefix}-line2`}>Address line 2</Label>
          <Input
            id={`${idPrefix}-line2`}
            value={value.line2 ?? ""}
            onChange={(event) => updateField("line2", event.target.value)}
            placeholder="Suite, floor, unit"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-city`}>City</Label>
          <Input
            id={`${idPrefix}-city`}
            value={value.city ?? ""}
            onChange={(event) => updateField("city", event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-state`}>State / Region</Label>
          <Input
            id={`${idPrefix}-state`}
            value={value.state ?? ""}
            onChange={(event) => updateField("state", event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-postal`}>Postal code</Label>
          <Input
            id={`${idPrefix}-postal`}
            value={value.postalCode ?? ""}
            onChange={(event) => updateField("postalCode", event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-country`}>Country</Label>
          <Input
            id={`${idPrefix}-country`}
            value={value.country ?? ""}
            onChange={(event) => updateField("country", event.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
