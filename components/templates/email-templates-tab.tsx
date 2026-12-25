"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { Mail, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { CrmEmptyState } from "@/components/crm/empty-state";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type {
  EmailTemplateAudience,
  EmailTemplateStage,
} from "@/convex/lib/validators";
import {
  EMAIL_TEMPLATE_AUDIENCES,
  EMAIL_TEMPLATE_STAGES,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  isOneOf,
  optionalString,
} from "@/lib/format";

type EmailTemplateDoc = Doc<"emailTemplates">;

interface EmailTemplateFormBodyProps {
  workspaceId: Id<"workspaces">;
  template: EmailTemplateDoc | null;
  onClose: () => void;
}

function EmailTemplateFormBody({
  workspaceId,
  template,
  onClose,
}: EmailTemplateFormBodyProps) {
  const createTemplate = useMutation(api.emailTemplates.create);
  const updateTemplate = useMutation(api.emailTemplates.update);

  const [name, setName] = useState(template?.name ?? "");
  const [audience, setAudience] = useState<EmailTemplateAudience>(
    template?.audience ?? "both",
  );
  const [stage, setStage] = useState<EmailTemplateStage>(
    template?.stage ?? "outreach",
  );
  const [isActive, setIsActive] = useState<boolean>(template?.isActive ?? true);
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [notes, setNotes] = useState(template?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Template name is required");
      return;
    }

    const nextNotes = optionalString(notes);

    setSaving(true);
    try {
      if (template) {
        const clearFields: Array<"notes"> = [];
        if (template.notes !== undefined && nextNotes === undefined) {
          clearFields.push("notes");
        }
        await updateTemplate({
          workspaceId,
          templateId: template._id,
          name: trimmedName,
          audience,
          stage,
          isActive,
          subject: subject.trim(),
          body,
          notes: nextNotes,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Email template updated");
      } else {
        await createTemplate({
          workspaceId,
          name: trimmedName,
          audience,
          stage,
          isActive,
          subject: subject.trim(),
          body,
          notes: nextNotes,
        });
        toast.success("Email template created");
      }
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save email template"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <SheetHeader>
        <SheetTitle>
          {template ? "Edit email template" : "New email template"}
        </SheetTitle>
        <SheetDescription>
          Reusable outreach copy for brands and creators.
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <div className="space-y-2">
          <Label htmlFor="email-template-name">Name</Label>
          <Input
            id="email-template-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Creator outreach intro"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="email-template-audience">Audience</Label>
            <Select
              value={audience}
              onValueChange={(value) => {
                if (isOneOf(EMAIL_TEMPLATE_AUDIENCES, value)) {
                  setAudience(value);
                }
              }}
            >
              <SelectTrigger id="email-template-audience">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EMAIL_TEMPLATE_AUDIENCES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email-template-stage">Stage</Label>
            <Select
              value={stage}
              onValueChange={(value) => {
                if (isOneOf(EMAIL_TEMPLATE_STAGES, value)) {
                  setStage(value);
                }
              }}
            >
              <SelectTrigger id="email-template-stage">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EMAIL_TEMPLATE_STAGES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
          <div className="space-y-0.5">
            <Label htmlFor="email-template-active" className="text-sm font-medium">
              Active
            </Label>
            <p className="text-muted-foreground text-xs">
              Keep this template available for outreach selection.
            </p>
          </div>
          <Switch
            id="email-template-active"
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email-template-subject">Subject</Label>
          <Input
            id="email-template-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="Campaign partnership opportunity"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email-template-body">Body</Label>
          <Textarea
            id="email-template-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Write your outreach email body..."
            className="min-h-[200px]"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email-template-notes">Notes</Label>
          <Textarea
            id="email-template-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Internal guidance on when to use this template"
            className="min-h-[80px]"
          />
        </div>
      </div>

      <SheetFooter className="border-t sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : template ? "Save changes" : "Create template"}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function EmailTemplatesTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const [audienceFilter, setAudienceFilter] = useState<string>("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplateDoc | null>(
    null,
  );
  const [formKey, setFormKey] = useState(0);
  const [deletingTemplate, setDeletingTemplate] =
    useState<EmailTemplateDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  const removeTemplate = useMutation(api.emailTemplates.remove);

  const queryArgs = useMemo(
    () => ({
      workspaceId,
      audience:
        audienceFilter !== "all"
          ? (audienceFilter as EmailTemplateAudience)
          : undefined,
    }),
    [workspaceId, audienceFilter],
  );

  const {
    results: templates,
    status: paginationStatus,
    loadMore,
  } = usePaginatedQuery(api.emailTemplates.list, queryArgs, {
    initialNumItems: 25,
  });

  const openCreate = () => {
    setEditingTemplate(null);
    setFormKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const openEdit = (template: EmailTemplateDoc) => {
    setEditingTemplate(template);
    setFormKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTemplate) {
      return;
    }
    setDeleting(true);
    try {
      await removeTemplate({
        workspaceId,
        templateId: deletingTemplate._id,
      });
      toast.success("Email template deleted");
      setDeletingTemplate(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete email template"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Select value={audienceFilter} onValueChange={setAudienceFilter}>
            <SelectTrigger className="h-9 w-[160px]">
              <SelectValue placeholder="All audiences" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All audiences</SelectItem>
              {EMAIL_TEMPLATE_AUDIENCES.map((item) => (
                <SelectItem key={item} value={item}>
                  {formatEnumLabel(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button onClick={openCreate}>
          <Plus className="size-4" />
          New template
        </Button>
      </div>

      {paginationStatus === "LoadingFirstPage" ? (
        <Skeleton className="h-56 w-full rounded-lg" />
      ) : templates.length === 0 ? (
        <CrmEmptyState
          icon={Mail}
          title={
            audienceFilter !== "all"
              ? "No matching email templates"
              : "No email templates yet"
          }
          description={
            audienceFilter !== "all"
              ? "Switch the audience filter or create a new template for this segment."
              : "Create reusable outreach templates for brands and creators."
          }
          action={
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              New template
            </Button>
          }
        />
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="w-[110px]">Audience</TableHead>
                <TableHead className="w-[130px]">Stage</TableHead>
                <TableHead className="w-[100px]">Status</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead className="w-[120px]">Updated</TableHead>
                <TableHead className="w-[96px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((template) => (
                <TableRow key={template._id}>
                  <TableCell>
                    <div className="font-medium">{template.name}</div>
                    {template.notes ? (
                      <div className="text-muted-foreground max-w-[260px] truncate text-xs">
                        {template.notes}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {formatEnumLabel(template.audience)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                    {formatEnumLabel(template.stage ?? "outreach")}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        (template.isActive ?? true) ? "default" : "secondary"
                      }
                    >
                      {(template.isActive ?? true) ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-[280px] truncate">
                    {template.subject || "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDate(template.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Edit ${template.name}`}
                        onClick={() => openEdit(template)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive size-8"
                        aria-label={`Delete ${template.name}`}
                        onClick={() => setDeletingTemplate(template)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {paginationStatus === "CanLoadMore" || paginationStatus === "LoadingMore" ? (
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

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-lg">
          {sheetOpen ? (
            <EmailTemplateFormBody
              key={`${editingTemplate?._id ?? "new"}-${formKey}`}
              workspaceId={workspaceId}
              template={editingTemplate}
              onClose={() => setSheetOpen(false)}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={deletingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingTemplate(null);
          }
        }}
        title="Delete email template"
        description={`Are you sure you want to delete "${deletingTemplate?.name ?? ""}"? This action cannot be undone.`}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        loading={deleting}
      />
    </div>
  );
}
