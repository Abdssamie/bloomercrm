"use client";

import { useAction, useQuery } from "convex/react";
import { Copy, ExternalLink, Loader2, Mail, PenLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { getErrorMessage, safeExternalUrl } from "@/lib/format";

export type DraftEmailTarget =
  | { type: "brand"; brand: Doc<"brands"> }
  | { type: "creator"; creator: Doc<"creators"> };

interface GeneratedDraftPreview {
  draftId: Id<"aiDrafts">;
  subject: string;
  body: string;
  recipientEmail?: string;
  recipientName?: string;
  sources: Array<{ title: string; url: string }>;
}

function DraftEmailDialogBody({
  workspaceId,
  target,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  target: DraftEmailTarget;
  onClose: () => void;
}) {
  const generateEmailDraft = useAction(api.aiAgent.generateEmailDraft);
  const options = useQuery(api.workspaceData.getOptions, { workspaceId });

  const defaultTemplateId =
    target.type === "brand"
      ? target.brand.emailTemplateId ?? "none"
      : target.creator.emailTemplateId ?? "none";

  const [campaignId, setCampaignId] = useState<string>("none");
  const [emailTemplateId, setEmailTemplateId] =
    useState<string>(defaultTemplateId);
  const [goal, setGoal] = useState("");
  const [includeResearch, setIncludeResearch] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<GeneratedDraftPreview | null>(
    null,
  );

  const entityName =
    target.type === "brand" ? target.brand.name : target.creator.displayName;
  const audienceTemplates = (options?.emailTemplates ?? []).filter(
    (template) =>
      template.audience === target.type || template.audience === "both",
  );
  const relevantCampaigns =
    target.type === "brand"
      ? (options?.campaigns ?? []).filter(
          (campaign) => campaign.brandId === target.brand._id,
        )
      : (options?.campaigns ?? []);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const response = await generateEmailDraft({
        workspaceId,
        audience: target.type,
        brandId: target.type === "brand" ? target.brand._id : undefined,
        creatorId: target.type === "creator" ? target.creator._id : undefined,
        campaignId:
          campaignId !== "none" ? (campaignId as Id<"campaigns">) : undefined,
        emailTemplateId:
          emailTemplateId !== "none"
            ? (emailTemplateId as Id<"emailTemplates">)
            : undefined,
        goal: goal.trim() || undefined,
        includeResearch,
      });
      setGenerated(response);
      toast.success("Email draft saved to Drafts.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not generate email draft."));
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(
        `Subject: ${generated.subject}\n\n${generated.body}`,
      );
      toast.success("Draft copied to clipboard.");
    } catch {
      toast.error("Could not copy draft.");
    }
  };

  const mailtoHref = generated
    ? `mailto:${encodeURIComponent(generated.recipientEmail ?? "")}?${new URLSearchParams(
        {
          subject: generated.subject,
          body: generated.body,
        },
      ).toString()}`
    : "#";

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Mail className="text-primary size-4" />
          Draft email for {entityName}
        </DialogTitle>
        <DialogDescription>
          Generate and save a personalized outreach draft using CRM context,
          email templates, and optional live web research.
        </DialogDescription>
      </DialogHeader>

      {!generated ? (
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="draft-campaign-select">Campaign (optional)</Label>
              <Select value={campaignId} onValueChange={setCampaignId}>
                <SelectTrigger id="draft-campaign-select">
                  <SelectValue placeholder="No specific campaign" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific campaign</SelectItem>
                  {relevantCampaigns.map((campaign) => (
                    <SelectItem key={campaign._id} value={campaign._id}>
                      {campaign.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="draft-template-select">
                Email template (optional)
              </Label>
              <Select value={emailTemplateId} onValueChange={setEmailTemplateId}>
                <SelectTrigger id="draft-template-select">
                  <SelectValue placeholder="Built-in default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Built-in default</SelectItem>
                  {audienceTemplates.map((template) => (
                    <SelectItem key={template._id} value={template._id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="draft-goal">Goal or outreach angle (optional)</Label>
            <Textarea
              id="draft-goal"
              rows={3}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="e.g. Follow up on Q3 skincare launch shortlist and ask for a 15-minute call."
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
            <div className="space-y-0.5 pr-4">
              <Label
                htmlFor="draft-include-research"
                className="text-xs font-medium"
              >
                Include live web research
              </Label>
              <p className="text-muted-foreground text-[11px]">
                Gather recent public context to personalize the message.
              </p>
            </div>
            <Switch
              id="draft-include-research"
              checked={includeResearch}
              onCheckedChange={setIncludeResearch}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3 py-2">
          <div className="text-muted-foreground text-xs">
            Saved to Templates → Drafts
          </div>

          <div className="bg-muted/30 space-y-2 rounded-lg border p-3.5 text-sm">
            {generated.recipientEmail ? (
              <div className="text-muted-foreground text-xs">
                To:{" "}
                <span className="text-foreground font-mono">
                  {generated.recipientEmail}
                </span>
              </div>
            ) : null}
            <div className="border-b pb-2 text-xs">
              <span className="text-muted-foreground">Subject: </span>
              <span className="font-medium">{generated.subject}</span>
            </div>
            <div className="max-h-60 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed">
              {generated.body}
            </div>
          </div>

          {generated.sources.length > 0 ? (
            <div className="space-y-1 text-xs">
              <div className="text-muted-foreground font-medium">
                Research sources
              </div>
              <ul className="space-y-1">
                {generated.sources.map((source) => {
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
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {!generated ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={generating}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate()}
            >
              {generating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <PenLine className="size-4" />
                  Generate &amp; save draft
                </>
              )}
            </Button>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleCopy()}
              >
                <Copy className="size-3.5" />
                Copy
              </Button>
              <Button asChild size="sm" variant="outline">
                <a href={mailtoHref}>
                  <Mail className="size-3.5" />
                  Open mail app
                </a>
              </Button>
              <Button asChild size="sm" variant="outline" onClick={onClose}>
                <Link href="/templates?tab=drafts">Open Drafts</Link>
              </Button>
            </div>
            <Button type="button" size="sm" onClick={onClose}>
              Done
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  );
}

export function DraftEmailDialog({
  open,
  onOpenChange,
  workspaceId,
  target,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  target: DraftEmailTarget | null;
}) {
  const targetKey = target
    ? `${target.type}-${target.type === "brand" ? target.brand._id : target.creator._id}`
    : "empty";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && target ? (
          <DraftEmailDialogBody
            key={targetKey}
            workspaceId={workspaceId}
            target={target}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
