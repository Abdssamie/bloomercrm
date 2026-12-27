"use client";

import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  Search,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  type EmailRenderContext,
  renderEmailTemplate,
} from "@/convex/lib/emailTemplates";
import type { AiDraftAudience } from "@/convex/lib/validators";
import { formatEnumLabel, getErrorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_RECIPIENTS = 25;

interface ComposeOutreachDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  template: Doc<"emailTemplates"> | null;
}

interface RecipientPreview {
  key: string;
  id: Id<"brands"> | Id<"creators">;
  audience: AiDraftAudience;
  displayName: string;
  recipientName: string;
  recipientEmail?: string;
  hasValidEmail: boolean;
  rendered: ReturnType<typeof renderEmailTemplate>;
  issues: string[];
  ready: boolean;
}

function isPlausibleEmail(email: string | undefined): boolean {
  if (!email) return false;
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function ComposeOutreachBody({
  workspaceId,
  template,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  template: Doc<"emailTemplates">;
  onClose: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const { user } = useAuth();
  const syncedUser = useQuery(api.auth.getCurrentUser, {});
  const options = useQuery(api.workspaceData.getOptions, { workspaceId });
  const connections = useQuery(api.composio.listEmailConnections, {});
  const createBatch = useMutation(api.aiDrafts.createBatch);
  const sendDraft = useAction(api.aiAgent.sendDraftViaComposio);

  const defaultAudience: AiDraftAudience =
    template.audience === "creator" ? "creator" : "brand";
  const [audience, setAudience] = useState<AiDraftAudience>(defaultAudience);
  const [search, setSearch] = useState("");
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("none");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [savingDrafts, setSavingDrafts] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  const activeConnection = useMemo(
    () => (connections ?? []).find((conn) => conn.status === "ACTIVE"),
    [connections],
  );

  const senderName =
    syncedUser?.name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    user?.email ||
    "";

  const selectedCampaign = useMemo(
    () =>
      selectedCampaignId === "none"
        ? undefined
        : options?.campaigns.find((item) => item._id === selectedCampaignId),
    [options, selectedCampaignId],
  );

  const portalUrl = useMemo(() => {
    if (
      !selectedCampaign?.portalEnabled ||
      !selectedCampaign.portalSlug ||
      !selectedCampaign.portalToken
    ) {
      return "";
    }
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/portal/${encodeURIComponent(selectedCampaign.portalSlug)}?token=${encodeURIComponent(selectedCampaign.portalToken)}`;
  }, [selectedCampaign]);

  const brands = useMemo(() => options?.brands ?? [], [options]);
  const creators = useMemo(() => options?.creators ?? [], [options]);
  const deals = useMemo(() => options?.deals ?? [], [options]);

  const filteredCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (audience === "brand") {
      return brands.filter((brand) => {
        if (!query) return true;
        return (
          brand.name.toLowerCase().includes(query) ||
          (brand.contactName ?? "").toLowerCase().includes(query) ||
          (brand.contactEmail ?? "").toLowerCase().includes(query)
        );
      });
    }
    return creators.filter((creator) => {
      if (!query) return true;
      return (
        creator.displayName.toLowerCase().includes(query) ||
        (creator.contactEmail ?? "").toLowerCase().includes(query)
      );
    });
  }, [audience, brands, creators, search]);

  const previews: RecipientPreview[] = useMemo(() => {
    const results: RecipientPreview[] = [];

    for (const id of selectedIds) {
      if (audience === "brand") {
        const brand = brands.find((item) => item._id === id);
        if (!brand) continue;
        const linkedCampaign =
          selectedCampaign ??
          options?.campaigns.find((item) => item.brandId === brand._id);
        const linkedDeal = deals.find(
          (item) => linkedCampaign && item.campaignId === linkedCampaign._id,
        );
        const campaignPortalUrl =
          selectedCampaign && selectedCampaign._id === linkedCampaign?._id
            ? portalUrl
            : linkedCampaign?.portalEnabled &&
                linkedCampaign.portalSlug &&
                linkedCampaign.portalToken
              ? `${typeof window !== "undefined" ? window.location.origin : ""}/portal/${encodeURIComponent(linkedCampaign.portalSlug)}?token=${encodeURIComponent(linkedCampaign.portalToken)}`
              : "";

        const context: EmailRenderContext = {
          workspace: activeWorkspace
            ? {
                name: activeWorkspace.name,
                emailSignature: activeWorkspace.emailSignature,
                customVariables: activeWorkspace.customVariables,
              }
            : null,
          sender: {
            name: senderName,
            signature: activeWorkspace?.emailSignature,
          },
          brand: {
            name: brand.name,
            contactName: brand.contactName ?? "",
            industry: brand.industry ?? "",
            website: brand.website ?? "",
          },
          campaign: linkedCampaign
            ? {
                title: linkedCampaign.title,
                objective: linkedCampaign.objective ?? "",
                currencyCode: linkedCampaign.currencyCode,
                portalUrl: campaignPortalUrl,
              }
            : null,
          deal: linkedDeal
            ? {
                name: linkedDeal.name,
                deliverablesSummary: linkedDeal.deliverablesSummary ?? "",
                timelines: linkedDeal.timelines ?? "",
                paymentTerms: linkedDeal.paymentTerms ?? "",
                brandPrice: linkedDeal.brandPrice,
              }
            : null,
          fallbackCurrency:
            linkedCampaign?.currencyCode ??
            activeWorkspace?.currencyCode ??
            "EUR",
        };
        const rendered = renderEmailTemplate(template, context);
        const hasValidEmail = isPlausibleEmail(brand.contactEmail);
        const issues: string[] = [];
        if (!hasValidEmail) {
          issues.push("Missing valid contact email");
        }
        if (rendered.unknownPlaceholders.length > 0) {
          issues.push(
            `Unknown: ${rendered.unknownPlaceholders.map((k) => `{{${k}}}`).join(", ")}`,
          );
        }
        if (rendered.emptyVariables.length > 0) {
          issues.push(
            `Empty: ${rendered.emptyVariables.map((k) => `{{${k}}}`).join(", ")}`,
          );
        }
        results.push({
          key: brand._id,
          id: brand._id,
          audience: "brand",
          displayName: brand.name,
          recipientName: brand.contactName ?? brand.name,
          recipientEmail: brand.contactEmail,
          hasValidEmail,
          rendered,
          issues,
          ready: hasValidEmail && rendered.ready,
        });
      } else {
        const creator = creators.find((item) => item._id === id);
        if (!creator) continue;
        const linkedDeal = deals.find(
          (item) =>
            item.creatorId === creator._id &&
            (!selectedCampaign || item.campaignId === selectedCampaign._id),
        );
        const linkedCampaign =
          selectedCampaign ??
          (linkedDeal
            ? options?.campaigns.find(
                (item) => item._id === linkedDeal.campaignId,
              )
            : undefined);
        const linkedBrand = linkedCampaign
          ? brands.find((item) => item._id === linkedCampaign.brandId)
          : undefined;
        const campaignPortalUrl =
          selectedCampaign && selectedCampaign._id === linkedCampaign?._id
            ? portalUrl
            : linkedCampaign?.portalEnabled &&
                linkedCampaign.portalSlug &&
                linkedCampaign.portalToken
              ? `${typeof window !== "undefined" ? window.location.origin : ""}/portal/${encodeURIComponent(linkedCampaign.portalSlug)}?token=${encodeURIComponent(linkedCampaign.portalToken)}`
              : "";

        const context: EmailRenderContext = {
          workspace: activeWorkspace
            ? {
                name: activeWorkspace.name,
                emailSignature: activeWorkspace.emailSignature,
                customVariables: activeWorkspace.customVariables,
              }
            : null,
          sender: {
            name: senderName,
            signature: activeWorkspace?.emailSignature,
          },
          brand: linkedBrand
            ? {
                name: linkedBrand.name,
                contactName: linkedBrand.contactName ?? "",
                industry: linkedBrand.industry ?? "",
                website: linkedBrand.website ?? "",
              }
            : null,
          creator: {
            displayName: creator.displayName,
            platform: formatEnumLabel(creator.platform),
            followers: creator.followers,
            engagementRate: creator.engagementRate,
            mediaKitUrl: creator.mediaKitUrl ?? "",
          },
          campaign: linkedCampaign
            ? {
                title: linkedCampaign.title,
                objective: linkedCampaign.objective ?? "",
                currencyCode: linkedCampaign.currencyCode,
                portalUrl: campaignPortalUrl,
              }
            : null,
          deal: linkedDeal
            ? {
                name: linkedDeal.name,
                deliverablesSummary: linkedDeal.deliverablesSummary ?? "",
                timelines: linkedDeal.timelines ?? "",
                paymentTerms: linkedDeal.paymentTerms ?? "",
                brandPrice: linkedDeal.brandPrice,
              }
            : null,
          fallbackCurrency:
            linkedCampaign?.currencyCode ??
            activeWorkspace?.currencyCode ??
            "EUR",
        };
        const rendered = renderEmailTemplate(template, context);
        const hasValidEmail = isPlausibleEmail(creator.contactEmail);
        const issues: string[] = [];
        if (!hasValidEmail) {
          issues.push("Missing valid contact email");
        }
        if (rendered.unknownPlaceholders.length > 0) {
          issues.push(
            `Unknown: ${rendered.unknownPlaceholders.map((k) => `{{${k}}}`).join(", ")}`,
          );
        }
        if (rendered.emptyVariables.length > 0) {
          issues.push(
            `Empty: ${rendered.emptyVariables.map((k) => `{{${k}}}`).join(", ")}`,
          );
        }
        results.push({
          key: creator._id,
          id: creator._id,
          audience: "creator",
          displayName: creator.displayName,
          recipientName: creator.displayName,
          recipientEmail: creator.contactEmail,
          hasValidEmail,
          rendered,
          issues,
          ready: hasValidEmail && rendered.ready,
        });
      }
    }

    return results;
  }, [
    selectedIds,
    audience,
    brands,
    creators,
    deals,
    options,
    selectedCampaign,
    portalUrl,
    activeWorkspace,
    senderName,
    template,
  ]);

  const activePreview =
    previews.find((item) => item.key === previewId) ?? previews[0] ?? null;

  const readyCount = previews.filter((item) => item.ready).length;
  const blockedCount = previews.length - readyCount;
  const canSendAllNow =
    Boolean(activeConnection) && previews.length > 0 && blockedCount === 0;

  const handleAudienceChange = (nextAudience: string) => {
    const resolved: AiDraftAudience =
      nextAudience === "creator" ? "creator" : "brand";
    setAudience(resolved);
    setSelectedIds([]);
    setPreviewId(null);
    setSearch("");
  };

  const toggleRecipient = (id: string, checked: boolean) => {
    setSelectedIds((current) => {
      if (checked) {
        if (current.includes(id)) return current;
        if (current.length >= MAX_RECIPIENTS) {
          toast.error(`You can select up to ${MAX_RECIPIENTS} recipients at once.`);
          return current;
        }
        return [...current, id];
      }
      return current.filter((item) => item !== id);
    });
  };

  const buildBatchPayload = () =>
    previews.map((item) => ({
      audience: item.audience,
      brandId: item.audience === "brand" ? (item.id as Id<"brands">) : undefined,
      creatorId:
        item.audience === "creator" ? (item.id as Id<"creators">) : undefined,
      campaignId: selectedCampaign?._id,
      emailTemplateId: template._id,
      recipientName: item.recipientName,
      recipientEmail: item.recipientEmail,
      subject: item.rendered.subject.trim() || template.subject || template.name,
      body: item.rendered.body.trim() || template.body,
    }));

  const handleSaveDrafts = async () => {
    if (previews.length === 0) {
      toast.error("Select at least one recipient.");
      return;
    }
    setSavingDrafts(true);
    try {
      const result = await createBatch({
        workspaceId,
        items: buildBatchPayload(),
      });
      toast.success(
        `Saved ${result.count} outreach ${result.count === 1 ? "draft" : "drafts"}.`,
      );
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save outreach drafts."));
    } finally {
      setSavingDrafts(false);
    }
  };

  const handleConfirmedSend = async () => {
    if (!canSendAllNow) return;
    setConfirmSendOpen(false);
    setSendingNow(true);
    try {
      const { draftIds } = await createBatch({
        workspaceId,
        items: buildBatchPayload(),
      });
      let sentCount = 0;
      let failedCount = 0;
      for (const draftId of draftIds) {
        try {
          await sendDraft({
            workspaceId,
            draftId,
          });
          sentCount += 1;
        } catch {
          failedCount += 1;
        }
      }
      if (failedCount === 0) {
        toast.success(
          `Sent ${sentCount} ${sentCount === 1 ? "email" : "emails"} via ${formatEnumLabel(activeConnection?.toolkitSlug ?? "inbox")}.`,
        );
      } else {
        toast.warning(
          `Sent ${sentCount} of ${draftIds.length}. ${failedCount} saved in Drafts for retry.`,
        );
      }
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not send outreach emails."));
    } finally {
      setSendingNow(false);
    }
  };

  return (
    <>
      <DialogHeader className="border-b px-6 py-4">
        <DialogTitle className="flex items-center gap-2">
          <Send className="text-primary size-4" />
          Use template: {template.name}
        </DialogTitle>
        <DialogDescription>
          Pick up to {MAX_RECIPIENTS} recipients, check readiness warnings, then
          save drafts for review or send directly via your connected inbox.
        </DialogDescription>
      </DialogHeader>

      <div className="grid min-h-0 flex-1 overflow-hidden md:grid-cols-[310px_1fr]">
        {/* Left: Recipient selection */}
        <div className="flex min-h-0 flex-col gap-3 border-b p-4 md:border-r md:border-b-0">
          <Tabs value={audience} onValueChange={handleAudienceChange}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="brand">Brands</TabsTrigger>
              <TabsTrigger value="creator">Creators</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="space-y-1.5">
            <Label htmlFor="outreach-campaign" className="text-xs">
              Campaign context (optional)
            </Label>
            <Select
              value={selectedCampaignId}
              onValueChange={setSelectedCampaignId}
            >
              <SelectTrigger id="outreach-campaign" className="h-8 text-xs">
                <SelectValue placeholder="Auto-match per recipient" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Auto-match per recipient</SelectItem>
                {(options?.campaigns ?? []).map((campaign) => (
                  <SelectItem key={campaign._id} value={campaign._id}>
                    {campaign.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${audience === "brand" ? "brands" : "creators"}...`}
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="text-muted-foreground flex items-center justify-between text-[11px]">
            <span>
              Selected: {selectedIds.length} / {MAX_RECIPIENTS}
            </span>
            {selectedIds.length > 0 ? (
              <button
                type="button"
                className="text-foreground underline underline-offset-2"
                onClick={() => {
                  setSelectedIds([]);
                  setPreviewId(null);
                }}
              >
                Clear
              </button>
            ) : null}
          </div>

          <div className="max-h-56 flex-1 space-y-1 overflow-y-auto rounded-md border p-2 md:max-h-none">
            {options === undefined ? (
              <div className="text-muted-foreground flex items-center justify-center py-8 text-xs">
                <Loader2 className="mr-2 size-3.5 animate-spin" />
                Loading...
              </div>
            ) : filteredCandidates.length === 0 ? (
              <div className="text-muted-foreground py-8 text-center text-xs">
                No matching {audience === "brand" ? "brands" : "creators"}.
              </div>
            ) : (
              filteredCandidates.map((candidate) => {
                const isBrand = audience === "brand";
                const id = candidate._id;
                const label = isBrand
                  ? (candidate as { name: string }).name
                  : (candidate as { displayName: string }).displayName;
                const email = candidate.contactEmail;
                const checked = selectedIds.includes(id);

                return (
                  <label
                    key={id}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-xs transition-colors",
                      checked ? "bg-accent" : "hover:bg-muted/60",
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(state) =>
                        toggleRecipient(id, state === true)
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{label}</div>
                      <div className="text-muted-foreground truncate text-[11px]">
                        {email || "No email address"}
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Per-recipient preview & pre-flight checks */}
        <div className="flex min-h-0 flex-col gap-3 overflow-hidden p-4">
          {previews.length === 0 ? (
            <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center text-xs">
              <Mail className="size-5 opacity-60" />
              <p>
                Select one or more {audience === "brand" ? "brands" : "creators"}{" "}
                on the left to inspect live previews and pre-flight readiness.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  >
                    <CheckCircle2 className="size-3" />
                    {readyCount} ready
                  </Badge>
                  {blockedCount > 0 ? (
                    <Badge
                      variant="outline"
                      className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                    >
                      <AlertTriangle className="size-3" />
                      {blockedCount} need attention
                    </Badge>
                  ) : null}
                </div>

                {!activeConnection ? (
                  <Link
                    href="/settings?tab=inboxes"
                    className="text-muted-foreground hover:text-foreground text-[11px] underline underline-offset-4"
                    onClick={onClose}
                  >
                    Connect inbox to send directly
                  </Link>
                ) : (
                  <span className="text-muted-foreground text-[11px]">
                    Sending via {formatEnumLabel(activeConnection.toolkitSlug)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {previews.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPreviewId(item.key)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors",
                      activePreview?.key === item.key
                        ? "border-primary bg-accent font-medium"
                        : "hover:bg-muted/60",
                    )}
                  >
                    {item.ready ? (
                      <CheckCircle2 className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertTriangle className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <span className="max-w-36 truncate">{item.displayName}</span>
                  </button>
                ))}
              </div>

              {activePreview ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-lg border bg-card p-4">
                  {activePreview.issues.length > 0 ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
                    >
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      <div className="space-y-0.5">
                        <p className="font-medium">
                          Resolve before sending directly
                        </p>
                        <ul className="list-inside list-disc text-[11px]">
                          {activePreview.issues.map((issue) => (
                            <li key={issue}>{issue}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-1 border-b pb-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground">To: </span>
                      <span className="font-mono">
                        {activePreview.recipientEmail || "Missing email"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Subject: </span>
                      <span className="font-medium">
                        {activePreview.rendered.subject || "(No subject)"}
                      </span>
                    </div>
                  </div>

                  <div className="text-sm leading-relaxed whitespace-pre-wrap">
                    {activePreview.rendered.body || "(Empty body)"}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      <DialogFooter className="flex-wrap items-center justify-between gap-2 border-t px-6 py-3 sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={savingDrafts || sendingNow}
        >
          Cancel
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={canSendAllNow ? "outline" : "default"}
            disabled={previews.length === 0 || savingDrafts || sendingNow}
            onClick={() => void handleSaveDrafts()}
          >
            {savingDrafts ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </>
            ) : (
              `Save ${previews.length > 0 ? `${previews.length} ` : ""}${previews.length === 1 ? "draft" : "drafts"}`
            )}
          </Button>

          <Button
            type="button"
            disabled={!canSendAllNow || savingDrafts || sendingNow}
            onClick={() => setConfirmSendOpen(true)}
            title={
              !activeConnection
                ? "Connect Gmail or Outlook to send directly"
                : blockedCount > 0
                  ? "Resolve all pre-flight warnings before sending directly"
                  : undefined
            }
          >
            {sendingNow ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="size-4" />
                Send now
              </>
            )}
          </Button>
        </div>
      </DialogFooter>

      <AlertDialog open={confirmSendOpen} onOpenChange={setConfirmSendOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Send {previews.length}{" "}
              {previews.length === 1 ? "email" : "emails"} now?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This sends immediately via your connected{" "}
              {formatEnumLabel(activeConnection?.toolkitSlug ?? "inbox")}{" "}
              account and saves a sent copy under Email Drafts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmedSend()}>
              Confirm &amp; send
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ComposeOutreachDialog({
  open,
  onOpenChange,
  workspaceId,
  template,
}: ComposeOutreachDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {open && template ? (
          <ComposeOutreachBody
            key={template._id}
            workspaceId={workspaceId}
            template={template}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
