"use client";

import {
  useAction,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import {
  Archive,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { CrmEmptyState } from "@/components/crm/empty-state";
import { StatusBadge } from "@/components/crm/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { AiDraftStatus } from "@/convex/lib/validators";
import {
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  optionalString,
  safeExternalUrl,
} from "@/lib/format";

type AiDraftDoc = Doc<"aiDrafts">;

const DRAFT_STATUSES: readonly AiDraftStatus[] = ["draft", "sent", "archived"];

function buildMailtoHref(draft: {
  recipientEmail?: string;
  subject: string;
  body: string;
}): string {
  const email = draft.recipientEmail?.trim() ?? "";
  const params = new URLSearchParams();
  if (draft.subject.trim()) {
    params.set("subject", draft.subject);
  }
  if (draft.body.trim()) {
    params.set("body", draft.body);
  }
  const query = params.toString();
  return `mailto:${encodeURIComponent(email)}${query ? `?${query}` : ""}`;
}

function DraftEditorSheetBody({
  workspaceId,
  draft,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  draft: AiDraftDoc;
  onClose: () => void;
}) {
  const updateDraft = useMutation(api.aiDrafts.update);
  const [recipientName, setRecipientName] = useState(draft.recipientName ?? "");
  const [recipientEmail, setRecipientEmail] = useState(
    draft.recipientEmail ?? "",
  );
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!subject.trim() || !body.trim()) {
      toast.error("Subject and body are required.");
      return;
    }

    const nextRecipientName = optionalString(recipientName);
    const nextRecipientEmail = optionalString(recipientEmail);
    const clearFields: Array<"recipientName" | "recipientEmail"> = [];
    if (draft.recipientName !== undefined && nextRecipientName === undefined) {
      clearFields.push("recipientName");
    }
    if (
      draft.recipientEmail !== undefined &&
      nextRecipientEmail === undefined
    ) {
      clearFields.push("recipientEmail");
    }

    setSaving(true);
    try {
      await updateDraft({
        workspaceId,
        draftId: draft._id,
        recipientName: nextRecipientName,
        recipientEmail: nextRecipientEmail,
        subject: subject.trim(),
        body: body.trim(),
        clearFields: clearFields.length > 0 ? clearFields : undefined,
      });
      toast.success("Email draft updated.");
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update email draft."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <SheetHeader className="border-b">
        <SheetTitle>Edit email draft</SheetTitle>
        <SheetDescription>
          Refine recipient details, subject, and message before copying or
          sending.
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="draft-recipient-name">Recipient name</Label>
            <Input
              id="draft-recipient-name"
              value={recipientName}
              onChange={(event) => setRecipientName(event.target.value)}
              placeholder="Claire Meyer"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="draft-recipient-email">Recipient email</Label>
            <Input
              id="draft-recipient-email"
              type="email"
              value={recipientEmail}
              onChange={(event) => setRecipientEmail(event.target.value)}
              placeholder="claire@brand.com"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="draft-subject">Subject *</Label>
          <Input
            id="draft-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="draft-body">Body *</Label>
          <Textarea
            id="draft-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className="min-h-[260px] text-sm leading-relaxed"
            required
          />
        </div>

        {draft.sources && draft.sources.length > 0 ? (
          <div className="bg-muted/40 space-y-1.5 rounded-lg border p-3">
            <div className="text-xs font-medium">Firecrawl research sources</div>
            <ul className="space-y-1 text-xs">
              {draft.sources.map((source) => {
                const url = safeExternalUrl(source.url);
                if (!url) return null;
                return (
                  <li key={source.url}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                    >
                      {source.title}
                      <ExternalLink className="size-3" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      <SheetFooter className="border-t px-4 py-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save draft"}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function AiDraftsTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const [statusFilter, setStatusFilter] = useState<"all" | AiDraftStatus>(
    "all",
  );
  const [editingDraft, setEditingDraft] = useState<AiDraftDoc | null>(null);
  const [deletingDraft, setDeletingDraft] = useState<AiDraftDoc | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sendingId, setSendingId] = useState<Id<"aiDrafts"> | null>(null);
  const [updatingId, setUpdatingId] = useState<Id<"aiDrafts"> | null>(null);

  const markSent = useMutation(api.aiDrafts.markSent);
  const archiveDraft = useMutation(api.aiDrafts.archive);
  const removeDraft = useMutation(api.aiDrafts.remove);
  const sendViaComposio = useAction(api.aiAgent.sendDraftViaComposio);

  const emailConnections = useQuery(api.composio.listEmailConnections, {});
  const options = useQuery(api.workspaceData.getOptions, { workspaceId });

  const activeConnection = useMemo(
    () =>
      (emailConnections ?? []).find(
        (connection) => connection.status === "ACTIVE",
      ),
    [emailConnections],
  );

  const brandMap = useMemo(
    () => new Map((options?.brands ?? []).map((b) => [b._id, b.name])),
    [options],
  );
  const creatorMap = useMemo(
    () =>
      new Map((options?.creators ?? []).map((c) => [c._id, c.displayName])),
    [options],
  );
  const campaignMap = useMemo(
    () => new Map((options?.campaigns ?? []).map((c) => [c._id, c.title])),
    [options],
  );

  const queryArgs = useMemo(
    () => ({
      workspaceId,
      status: statusFilter === "all" ? undefined : statusFilter,
    }),
    [workspaceId, statusFilter],
  );

  const {
    results: drafts,
    status: paginationStatus,
    loadMore,
  } = usePaginatedQuery(api.aiDrafts.list, queryArgs, {
    initialNumItems: 25,
  });

  const handleCopy = async (draft: AiDraftDoc) => {
    try {
      await navigator.clipboard.writeText(
        `Subject: ${draft.subject}\n\n${draft.body}`,
      );
      toast.success("Draft copied to clipboard.");
    } catch {
      toast.error("Could not copy draft.");
    }
  };

  const handleSendViaComposio = async (draft: AiDraftDoc) => {
    setSendingId(draft._id);
    try {
      const result = await sendViaComposio({
        workspaceId,
        draftId: draft._id,
      });
      toast.success(
        `Sent via ${formatEnumLabel(result.provider)} and marked as sent.`,
      );
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not send draft via connected inbox."),
      );
    } finally {
      setSendingId(null);
    }
  };

  const handleMarkSent = async (draft: AiDraftDoc) => {
    setUpdatingId(draft._id);
    try {
      await markSent({ workspaceId, draftId: draft._id });
      toast.success("Draft marked as sent.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not mark draft as sent."));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleArchive = async (draft: AiDraftDoc) => {
    setUpdatingId(draft._id);
    try {
      await archiveDraft({ workspaceId, draftId: draft._id });
      toast.success("Draft archived.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not archive draft."));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDraft) return;
    setDeleting(true);
    try {
      await removeDraft({ workspaceId, draftId: deletingDraft._id });
      toast.success("Draft deleted.");
      setDeletingDraft(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete draft."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <TooltipProvider>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as "all" | AiDraftStatus)
              }
            >
              <SelectTrigger className="h-9 w-[160px]" aria-label="Filter drafts by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {DRAFT_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {formatEnumLabel(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {activeConnection ? (
              <Badge variant="outline" className="gap-1.5 font-normal">
                <CheckCircle2 className="text-primary size-3.5" />
                Sending enabled via {formatEnumLabel(activeConnection.toolkitSlug)}
              </Badge>
            ) : (
              <span className="text-muted-foreground text-xs">
                Copy or open drafts in{" "}
                <span className="font-mono">mailto:</span>, or{" "}
                <Link
                  href="/templates?tab=inboxes"
                  className="text-foreground underline underline-offset-4"
                >
                  connect Gmail/Outlook
                </Link>{" "}
                to send directly.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/brands">Draft for brand</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/creators">Draft for creator</Link>
            </Button>
          </div>
        </div>

        {paginationStatus === "LoadingFirstPage" ? (
          <Skeleton className="h-56 w-full rounded-lg" />
        ) : drafts.length === 0 ? (
          <CrmEmptyState
            icon={Mail}
            title={
              statusFilter !== "all"
                ? "No matching email drafts"
                : "No AI email drafts yet"
            }
            description={
              statusFilter !== "all"
                ? "Switch the status filter to inspect other drafts."
                : "Generate tailored outreach drafts from any Brand or Creator row and review or send them here."
            }
            action={
              <div className="flex items-center gap-2">
                <Button asChild size="sm">
                  <Link href="/brands">Browse brands</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/creators">Browse creators</Link>
                </Button>
              </div>
            }
          />
        ) : (
          <div className="rounded-lg border bg-card">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Subject & Preview</TableHead>
                    <TableHead>Recipient / Context</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {drafts.map((draft) => {
                    const linkedBrand = draft.brandId
                      ? brandMap.get(draft.brandId)
                      : undefined;
                    const linkedCreator = draft.creatorId
                      ? creatorMap.get(draft.creatorId)
                      : undefined;
                    const linkedCampaign = draft.campaignId
                      ? campaignMap.get(draft.campaignId)
                      : undefined;
                    const canSendDirectly = Boolean(
                      activeConnection &&
                        draft.recipientEmail &&
                        draft.status === "draft",
                    );

                    return (
                      <TableRow key={draft._id}>
                        <TableCell className="min-w-[260px] align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium">{draft.subject}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {formatEnumLabel(draft.audience)}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground mt-0.5 line-clamp-2 max-w-[380px] text-xs">
                            {draft.body}
                          </p>
                          {draft.sources && draft.sources.length > 0 ? (
                            <div className="text-muted-foreground mt-1 text-[11px]">
                              {draft.sources.length} Firecrawl{" "}
                              {draft.sources.length === 1 ? "source" : "sources"}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="min-w-[180px] align-top text-xs">
                          <div className="font-medium">
                            {draft.recipientName ||
                              linkedBrand ||
                              linkedCreator ||
                              "—"}
                          </div>
                          {draft.recipientEmail ? (
                            <div className="text-muted-foreground font-mono text-[11px]">
                              {draft.recipientEmail}
                            </div>
                          ) : (
                            <div className="text-muted-foreground text-[11px]">
                              No email set
                            </div>
                          )}
                          {linkedCampaign ? (
                            <div className="text-muted-foreground mt-1 text-[11px]">
                              Campaign: {linkedCampaign}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="align-top">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge value={draft.status} />
                            {draft.sentAt ? (
                              <span className="text-muted-foreground text-[11px]">
                                Sent {formatDate(draft.sentAt)}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground align-top text-xs whitespace-nowrap">
                          {formatDate(draft.updatedAt)}
                        </TableCell>
                        <TableCell className="align-top text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  onClick={() => setEditingDraft(draft)}
                                  aria-label={`Edit draft ${draft.subject}`}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Edit draft</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  onClick={() => void handleCopy(draft)}
                                  aria-label={`Copy draft ${draft.subject}`}
                                >
                                  <Copy className="size-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Copy subject & body</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  asChild
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                >
                                  <a
                                    href={buildMailtoHref(draft)}
                                    aria-label={`Open ${draft.subject} in mail app`}
                                  >
                                    <Mail className="size-4" />
                                  </a>
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Open in mailto:</TooltipContent>
                            </Tooltip>

                            {canSendDirectly ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-8"
                                    disabled={sendingId === draft._id}
                                    onClick={() =>
                                      void handleSendViaComposio(draft)
                                    }
                                    aria-label={`Send ${draft.subject} via connected inbox`}
                                  >
                                    {sendingId === draft._id ? (
                                      <Loader2 className="size-4 animate-spin" />
                                    ) : (
                                      <Send className="size-4" />
                                    )}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Send via{" "}
                                  {formatEnumLabel(
                                    activeConnection?.toolkitSlug ?? "inbox",
                                  )}
                                </TooltipContent>
                              </Tooltip>
                            ) : null}

                            {draft.status === "draft" ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-8"
                                    disabled={updatingId === draft._id}
                                    onClick={() => void handleMarkSent(draft)}
                                    aria-label={`Mark ${draft.subject} as sent`}
                                  >
                                    <CheckCircle2 className="size-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Mark as sent</TooltipContent>
                              </Tooltip>
                            ) : null}

                            {draft.status !== "archived" ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-8"
                                    disabled={updatingId === draft._id}
                                    onClick={() => void handleArchive(draft)}
                                    aria-label={`Archive ${draft.subject}`}
                                  >
                                    <Archive className="size-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Archive</TooltipContent>
                              </Tooltip>
                            ) : null}

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="text-muted-foreground hover:text-destructive size-8"
                                  onClick={() => setDeletingDraft(draft)}
                                  aria-label={`Delete ${draft.subject}`}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Delete draft</TooltipContent>
                            </Tooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {paginationStatus === "CanLoadMore" ||
        paginationStatus === "LoadingMore" ? (
          <div className="flex justify-center pt-2">
            <Button
              variant="outline"
              onClick={() => loadMore(25)}
              disabled={paginationStatus === "LoadingMore"}
            >
              {paginationStatus === "LoadingMore" ? "Loading..." : "Load more"}
            </Button>
          </div>
        ) : null}

        <Sheet
          open={editingDraft !== null}
          onOpenChange={(open) => {
            if (!open) setEditingDraft(null);
          }}
        >
          <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
            {editingDraft ? (
              <DraftEditorSheetBody
                key={editingDraft._id}
                workspaceId={workspaceId}
                draft={editingDraft}
                onClose={() => setEditingDraft(null)}
              />
            ) : null}
          </SheetContent>
        </Sheet>

        <ConfirmDeleteDialog
          open={deletingDraft !== null}
          onOpenChange={(open) => {
            if (!open) setDeletingDraft(null);
          }}
          title="Delete email draft"
          description={`Delete "${deletingDraft?.subject ?? ""}"? This action cannot be undone.`}
          onConfirm={() => void handleConfirmDelete()}
          loading={deleting}
        />
      </div>
    </TooltipProvider>
  );
}
