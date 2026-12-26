"use client";

import { useAction, useMutation } from "convex/react";
import {
  Check,
  ExternalLink,
  Globe,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { getErrorMessage, safeExternalUrl } from "@/lib/format";

export type AiEnrichTarget =
  | { type: "brand"; brand: Doc<"brands"> }
  | { type: "creator"; creator: Doc<"creators"> };

interface SuggestionItem {
  field: string;
  label: string;
  currentValue?: string;
  suggestedValue: string;
  sourceUrl?: string;
}

interface SourceItem {
  title: string;
  url: string;
}

interface EnrichmentResultState {
  message: string;
  suggestions: SuggestionItem[];
  sources: SourceItem[];
}

function AiEnrichSheetBody({
  workspaceId,
  target,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  target: AiEnrichTarget;
  onClose: () => void;
}) {
  const enrichBrand = useAction(api.aiAgent.enrichBrand);
  const enrichCreator = useAction(api.aiAgent.enrichCreator);
  const updateBrand = useMutation(api.brands.update);
  const updateCreator = useMutation(api.creators.update);

  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<EnrichmentResultState | null>(null);
  const [selectedFields, setSelectedFields] = useState<Record<string, boolean>>(
    {},
  );

  const entityName =
    target.type === "brand" ? target.brand.name : target.creator.displayName;

  const handleRunResearch = async () => {
    setRunning(true);
    try {
      const response =
        target.type === "brand"
          ? await enrichBrand({
              workspaceId,
              brandId: target.brand._id,
            })
          : await enrichCreator({
              workspaceId,
              creatorId: target.creator._id,
            });
      setResult(response);
      const nextSelected: Record<string, boolean> = {};
      for (const suggestion of response.suggestions) {
        nextSelected[suggestion.field] = true;
      }
      setSelectedFields(nextSelected);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not complete web research."));
    } finally {
      setRunning(false);
    }
  };

  const toggleField = (field: string, checked: boolean) => {
    setSelectedFields((prev) => ({ ...prev, [field]: checked }));
  };

  const chosenSuggestions = (result?.suggestions ?? []).filter(
    (suggestion) => selectedFields[suggestion.field],
  );

  const handleApplySelected = async () => {
    if (chosenSuggestions.length === 0) {
      toast.error("Select at least one suggested field to apply.");
      return;
    }

    setApplying(true);
    try {
      if (target.type === "brand") {
        const patch: {
          website?: string;
          industry?: string;
          subNiche?: string;
          region?: string;
          instagramUrl?: string;
          linkedInUrl?: string;
          contactEmail?: string;
          notes?: string;
        } = {};
        for (const item of chosenSuggestions) {
          switch (item.field) {
            case "website":
              patch.website = item.suggestedValue;
              break;
            case "industry":
              patch.industry = item.suggestedValue;
              break;
            case "subNiche":
              patch.subNiche = item.suggestedValue;
              break;
            case "region":
              patch.region = item.suggestedValue;
              break;
            case "instagramUrl":
              patch.instagramUrl = item.suggestedValue;
              break;
            case "linkedInUrl":
              patch.linkedInUrl = item.suggestedValue;
              break;
            case "contactEmail":
              patch.contactEmail = item.suggestedValue;
              break;
            case "notes":
              patch.notes = item.suggestedValue;
              break;
            default:
              break;
          }
        }
        await updateBrand({
          workspaceId,
          brandId: target.brand._id,
          ...patch,
        });
      } else {
        const patch: {
          profileUrl?: string;
          country?: string;
          followers?: number;
          averageViews?: number;
          engagementRate?: number;
          mediaKitUrl?: string;
          notes?: string;
        } = {};
        for (const item of chosenSuggestions) {
          switch (item.field) {
            case "profileUrl":
              patch.profileUrl = item.suggestedValue;
              break;
            case "country":
              patch.country = item.suggestedValue;
              break;
            case "followers": {
              const num = Number(item.suggestedValue);
              if (Number.isFinite(num)) patch.followers = num;
              break;
            }
            case "averageViews": {
              const num = Number(item.suggestedValue);
              if (Number.isFinite(num)) patch.averageViews = num;
              break;
            }
            case "engagementRate": {
              const num = Number(item.suggestedValue);
              if (Number.isFinite(num)) patch.engagementRate = num;
              break;
            }
            case "mediaKitUrl":
              patch.mediaKitUrl = item.suggestedValue;
              break;
            case "notes":
              patch.notes = item.suggestedValue;
              break;
            default:
              break;
          }
        }
        await updateCreator({
          workspaceId,
          creatorId: target.creator._id,
          ...patch,
        });
      }

      toast.success(
        `Applied ${chosenSuggestions.length} enriched ${chosenSuggestions.length === 1 ? "field" : "fields"} to ${entityName}.`,
      );
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not apply enriched fields."));
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <SheetHeader className="border-b">
        <SheetTitle className="flex items-center gap-2">
          <Globe className="text-primary size-4" />
          Enrich {entityName}
        </SheetTitle>
        <SheetDescription>
          Research public web profiles and choose which suggested updates to
          apply. Existing CRM records are never overwritten automatically.
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
          <div className="space-y-0.5 text-xs">
            <div className="font-medium">Live Web Research</div>
            <div className="text-muted-foreground">
              Search public websites and social profiles for verified details.
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={running}
            onClick={() => void handleRunResearch()}
          >
            {running ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Researching...
              </>
            ) : result ? (
              "Re-run research"
            ) : (
              <>
                <Globe className="size-4" />
                Run research
              </>
            )}
          </Button>
        </div>

        {result ? (
          <div className="space-y-4">
            <p className="text-muted-foreground text-xs">{result.message}</p>

            {result.suggestions.length > 0 ? (
              <div className="space-y-2.5">
                {result.suggestions.map((suggestion) => {
                  const checked = Boolean(selectedFields[suggestion.field]);
                  const sourceHref = safeExternalUrl(suggestion.sourceUrl);
                  return (
                    <label
                      key={suggestion.field}
                      className="hover:bg-muted/30 flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(value) =>
                          toggleField(suggestion.field, value === true)
                        }
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">
                            {suggestion.label}
                          </span>
                          {sourceHref ? (
                            <a
                              href={sourceHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                            >
                              Source
                              <ExternalLink className="size-3" />
                            </a>
                          ) : null}
                        </div>
                        <div className="text-muted-foreground">
                          Current:{" "}
                          <span className="text-foreground/70">
                            {suggestion.currentValue || "(empty)"}
                          </span>
                        </div>
                        <div className="bg-muted/50 rounded px-2 py-1.5 font-medium whitespace-pre-wrap break-words">
                          {suggestion.suggestedValue}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : null}

            {result.sources.length > 0 ? (
              <div className="space-y-1.5 border-t pt-3">
                <div className="text-muted-foreground text-xs font-medium">
                  Sources inspected ({result.sources.length})
                </div>
                <ul className="space-y-1 text-xs">
                  {result.sources.map((source) => {
                    const href = safeExternalUrl(source.url);
                    if (!href) return null;
                    return (
                      <li key={source.url} className="truncate">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                        >
                          <span className="truncate">{source.title}</span>
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <SheetFooter className="border-t px-4 py-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={applying}
        >
          Close
        </Button>
        {result && result.suggestions.length > 0 ? (
          <Button
            type="button"
            disabled={applying || chosenSuggestions.length === 0}
            onClick={() => void handleApplySelected()}
          >
            {applying ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Applying...
              </>
            ) : (
              <>
                <Check className="size-4" />
                Apply selected ({chosenSuggestions.length})
              </>
            )}
          </Button>
        ) : null}
      </SheetFooter>
    </div>
  );
}

export function AiEnrichSheet({
  open,
  onOpenChange,
  workspaceId,
  target,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  target: AiEnrichTarget | null;
}) {
  const targetKey = target
    ? `${target.type}-${target.type === "brand" ? target.brand._id : target.creator._id}`
    : "empty";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        {open && target ? (
          <AiEnrichSheetBody
            key={targetKey}
            workspaceId={workspaceId}
            target={target}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
