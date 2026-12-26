"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import {
  AlertTriangle,
  Eye,
  FileCode2,
  Pencil,
  Plus,
  FilePlus2,
  Trash2,
} from "lucide-react";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { DocumentPreviewDialog } from "@/components/crm/document-preview-dialog";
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
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  ALLOWED_CONTRACT_VARIABLES,
  ALLOWED_INVOICE_VARIABLES,
  DEFAULT_CONTRACT_TEMPLATE,
  DEFAULT_INVOICE_TEMPLATE,
  SAMPLE_CONTRACT_CONTEXT,
  SAMPLE_INVOICE_CONTEXT,
  buildContractVariables,
  buildInvoiceVariables,
  findForbiddenTemplateContent,
  findUnknownTemplateVariables,
  renderContractHtml,
  renderInvoiceHtml,
} from "@/convex/lib/documentTemplates";
import type { PdfTemplateKind } from "@/convex/lib/validators";
import {
  PDF_TEMPLATE_KINDS,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  isOneOf,
  optionalString,
} from "@/lib/format";

type PdfTemplateDoc = Doc<"pdfTemplates">;

interface PreviewState {
  title: string;
  description: string;
  html: string;
  fileName: string;
}

interface PdfTemplateFormBodyProps {
  workspaceId: Id<"workspaces">;
  template: PdfTemplateDoc | null;
  onClose: () => void;
  onPreview: (preview: PreviewState) => void;
}

function PdfTemplateFormBody({
  workspaceId,
  template,
  onClose,
  onPreview,
}: PdfTemplateFormBodyProps) {
  const createTemplate = useMutation(api.pdfTemplates.create);
  const updateTemplate = useMutation(api.pdfTemplates.update);
  const htmlTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const initialKind: PdfTemplateKind = template?.kind ?? "invoice";
  const initialDefaults =
    initialKind === "invoice"
      ? DEFAULT_INVOICE_TEMPLATE
      : DEFAULT_CONTRACT_TEMPLATE;

  const [name, setName] = useState(template?.name ?? "");
  const [kind, setKind] = useState<PdfTemplateKind>(initialKind);
  const [isActive, setIsActive] = useState(template?.isActive ?? false);
  const [htmlSource, setHtmlSource] = useState(
    template?.htmlSource ?? initialDefaults.htmlSource,
  );
  const [cssSource, setCssSource] = useState(
    template?.cssSource ?? initialDefaults.cssSource,
  );
  const [notes, setNotes] = useState(template?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const allowedVariables =
    kind === "invoice" ? ALLOWED_INVOICE_VARIABLES : ALLOWED_CONTRACT_VARIABLES;

  const unknownVariables = useMemo(() => {
    const sampleVariables =
      kind === "invoice"
        ? buildInvoiceVariables(SAMPLE_INVOICE_CONTEXT)
        : buildContractVariables(SAMPLE_CONTRACT_CONTEXT);
    return findUnknownTemplateVariables(htmlSource, sampleVariables);
  }, [kind, htmlSource]);

  const forbiddenIssues = useMemo(
    () => findForbiddenTemplateContent(htmlSource, cssSource),
    [htmlSource, cssSource],
  );

  const hasTemplateErrors =
    unknownVariables.length > 0 || forbiddenIssues.length > 0;

  const handleInsertVariable = (variable: string) => {
    const token = `{{${variable}}}`;
    const textarea = htmlTextareaRef.current;
    if (!textarea) {
      setHtmlSource((prev) => `${prev}${prev.endsWith(" ") || prev === "" ? "" : " "}${token}`);
      return;
    }
    const start = textarea.selectionStart ?? htmlSource.length;
    const end = textarea.selectionEnd ?? htmlSource.length;
    const next = `${htmlSource.slice(0, start)}${token}${htmlSource.slice(end)}`;
    setHtmlSource(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + token.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleLoadDefaults = () => {
    const defaults =
      kind === "invoice" ? DEFAULT_INVOICE_TEMPLATE : DEFAULT_CONTRACT_TEMPLATE;
    setHtmlSource(defaults.htmlSource);
    setCssSource(defaults.cssSource);
    toast.success(`Loaded default ${kind} markup`);
  };

  const handlePreviewSample = () => {
    if (hasTemplateErrors) {
      toast.error(
        forbiddenIssues[0] ??
          `Fix unknown placeholders before previewing: ${unknownVariables.join(", ")}`,
      );
      return;
    }
    try {
      const source = { htmlSource, cssSource };
      const html =
        kind === "invoice"
          ? renderInvoiceHtml(SAMPLE_INVOICE_CONTEXT, source)
          : renderContractHtml(SAMPLE_CONTRACT_CONTEXT, source);
      onPreview({
        title: `${name.trim() || "Untitled template"} (Sample preview)`,
        description: `Rendered with sample ${kind} data.`,
        html,
        fileName: `${name.trim() || kind}-sample.html`,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not render preview"));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Template name is required");
      return;
    }
    if (hasTemplateErrors) {
      toast.error(
        forbiddenIssues[0] ??
          `Unknown template placeholders: ${unknownVariables.join(", ")}`,
      );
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
          kind,
          isActive,
          htmlSource,
          cssSource,
          notes: nextNotes,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Document template updated");
      } else {
        await createTemplate({
          workspaceId,
          name: trimmedName,
          kind,
          isActive,
          htmlSource,
          cssSource,
          notes: nextNotes,
        });
        toast.success("Document template created");
      }
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save document template"));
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
          {template ? "Edit document template" : "New document template"}
        </SheetTitle>
        <SheetDescription>
          HTML and CSS template used to render printable invoices and contracts.
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pdf-template-name">Name</Label>
            <Input
              id="pdf-template-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Standard Invoice"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pdf-template-kind">Document kind</Label>
            <Select
              value={kind}
              onValueChange={(value) => {
                if (isOneOf(PDF_TEMPLATE_KINDS, value)) {
                  setKind(value);
                }
              }}
            >
              <SelectTrigger id="pdf-template-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PDF_TEMPLATE_KINDS.map((item) => (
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
            <Label htmlFor="pdf-template-active" className="text-sm font-medium">
              Active for this document kind
            </Label>
            <p className="text-muted-foreground text-xs">
              Used by default when previewing or exporting {kind}s.
            </p>
          </div>
          <Switch
            id="pdf-template-active"
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </div>

        {forbiddenIssues.length > 0 ? (
          <div
            role="alert"
            className="border-destructive/40 bg-destructive/5 text-destructive flex items-start gap-2.5 rounded-lg border p-3 text-xs"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-medium">Disallowed template content</p>
              <ul className="list-disc space-y-0.5 pl-4">
                {forbiddenIssues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {unknownVariables.length > 0 ? (
          <div
            role="alert"
            className="border-destructive/40 bg-destructive/5 text-destructive flex items-start gap-2.5 rounded-lg border p-3 text-xs"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-medium">Unknown placeholders detected</p>
              <p className="font-mono">{unknownVariables.map((v) => `{{${v}}}`).join(", ")}</p>
              <p className="text-muted-foreground">
                Replace them with allowed {kind} variables below before saving.
              </p>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label>Allowed placeholders</Label>
            <span className="text-muted-foreground text-xs">
              Click to insert into HTML
            </span>
          </div>
          <div className="bg-muted/30 flex flex-wrap gap-1.5 rounded-lg border p-2.5">
            {allowedVariables.map((variable) => (
              <Button
                key={variable}
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 font-mono text-[11px]"
                onClick={() => handleInsertVariable(variable)}
              >
                {`{{${variable}}}`}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="pdf-template-html">HTML source</Label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={handleLoadDefaults}
            >
              Load default {kind}
            </Button>
          </div>
          <Textarea
            ref={htmlTextareaRef}
            id="pdf-template-html"
            value={htmlSource}
            onChange={(event) => setHtmlSource(event.target.value)}
            className="min-h-[240px] font-mono text-xs leading-relaxed"
            spellCheck={false}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="pdf-template-css">CSS source</Label>
          <Textarea
            id="pdf-template-css"
            value={cssSource}
            onChange={(event) => setCssSource(event.target.value)}
            className="min-h-[160px] font-mono text-xs leading-relaxed"
            spellCheck={false}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="pdf-template-notes">Notes</Label>
          <Textarea
            id="pdf-template-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Internal notes about when to use this template..."
            className="min-h-[80px]"
          />
        </div>
      </div>

      <SheetFooter className="border-t sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={handlePreviewSample}
          disabled={hasTemplateErrors}
        >
          <Eye className="size-4" />
          Preview sample
        </Button>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saving || hasTemplateErrors}
          >
            {saving
              ? "Saving..."
              : template
                ? "Save changes"
                : "Create template"}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}

export function PdfTemplatesTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const { role } = useWorkspace();
  const canManageTemplates = role === "owner" || role === "admin";
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [seeding, setSeeding] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<PdfTemplateDoc | null>(
    null,
  );
  const [formKey, setFormKey] = useState(0);

  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [deletingTemplate, setDeletingTemplate] =
    useState<PdfTemplateDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  const setActive = useMutation(api.pdfTemplates.setActive);
  const seedDefaults = useMutation(api.pdfTemplates.seedDefaults);
  const markPreviewed = useMutation(api.pdfTemplates.markPreviewed);
  const removeTemplate = useMutation(api.pdfTemplates.remove);

  const queryArgs = useMemo(
    () => ({
      workspaceId,
      kind:
        kindFilter !== "all" ? (kindFilter as PdfTemplateKind) : undefined,
    }),
    [workspaceId, kindFilter],
  );

  const {
    results: templates,
    status: paginationStatus,
    loadMore,
  } = usePaginatedQuery(api.pdfTemplates.list, queryArgs, {
    initialNumItems: 25,
  });

  const openCreate = () => {
    setEditingTemplate(null);
    setFormKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const openEdit = (template: PdfTemplateDoc) => {
    setEditingTemplate(template);
    setFormKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const result = await seedDefaults({ workspaceId });
      if (result.createdCount > 0) {
        toast.success(
          `Seeded ${result.createdCount} default template${result.createdCount === 1 ? "" : "s"}`,
        );
      } else {
        toast.info("Default templates already exist");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not seed default templates"));
    } finally {
      setSeeding(false);
    }
  };

  const handleSetActive = async (template: PdfTemplateDoc) => {
    setActivatingId(template._id);
    try {
      await setActive({
        workspaceId,
        templateId: template._id,
      });
      toast.success(`"${template.name}" is now active for ${template.kind}s`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not activate template"));
    } finally {
      setActivatingId(null);
    }
  };

  const handlePreviewTemplate = (template: PdfTemplateDoc) => {
    try {
      const html =
        template.kind === "invoice"
          ? renderInvoiceHtml(SAMPLE_INVOICE_CONTEXT, template)
          : renderContractHtml(SAMPLE_CONTRACT_CONTEXT, template);
      setPreview({
        title: template.name,
        description: `Sample ${template.kind} preview`,
        html,
        fileName: `${template.name}.html`,
      });
      void markPreviewed({
        workspaceId,
        templateId: template._id,
      }).catch(() => {
        // Members can preview templates without admin write access to update timestamps.
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not render template preview"));
    }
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
      toast.success("Document template deleted");
      setDeletingTemplate(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete document template"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Select value={kindFilter} onValueChange={setKindFilter}>
            <SelectTrigger className="h-9 w-[160px]">
              <SelectValue placeholder="All kinds" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All kinds</SelectItem>
              {PDF_TEMPLATE_KINDS.map((item) => (
                <SelectItem key={item} value={item}>
                  {formatEnumLabel(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void handleSeedDefaults()}
            disabled={seeding || !canManageTemplates}
          >
            <FilePlus2 className="size-4" />
            {seeding ? "Seeding..." : "Seed defaults"}
          </Button>
          <Button onClick={openCreate} disabled={!canManageTemplates}>
            <Plus className="size-4" />
            New template
          </Button>
        </div>
      </div>

      {!canManageTemplates ? (
        <div className="text-muted-foreground rounded-lg border border-dashed px-3 py-2 text-xs">
          Only workspace owners and admins can create, edit, activate, or delete document templates. You can still preview them.
        </div>
      ) : null}

      {paginationStatus === "LoadingFirstPage" ? (
        <Skeleton className="h-56 w-full rounded-lg" />
      ) : templates.length === 0 ? (
        <CrmEmptyState
          icon={FileCode2}
          title={
            kindFilter !== "all"
              ? `No ${kindFilter} templates yet`
              : "No document templates yet"
          }
          description="Seed the built-in invoice and contract templates or create a custom HTML/CSS template."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                onClick={() => void handleSeedDefaults()}
                disabled={seeding}
              >
                <FilePlus2 className="size-4" />
                Seed defaults
              </Button>
              <Button onClick={openCreate}>
                <Plus className="size-4" />
                New template
              </Button>
            </div>
          }
        />
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="w-[120px]">Kind</TableHead>
                <TableHead className="w-[210px]">Status</TableHead>
                <TableHead className="w-[150px]">Last previewed</TableHead>
                <TableHead className="w-[128px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((template) => (
                <TableRow key={template._id}>
                  <TableCell>
                    <div className="font-medium">{template.name}</div>
                    {template.notes ? (
                      <div className="text-muted-foreground max-w-[340px] truncate text-xs">
                        {template.notes}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <StatusBadge value={template.kind} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant={template.isActive ? "default" : "secondary"}>
                        {template.isActive ? "Active" : "Inactive"}
                      </Badge>
                      {!template.isActive && canManageTemplates ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={activatingId === template._id}
                          onClick={() => void handleSetActive(template)}
                        >
                          {activatingId === template._id
                            ? "Setting..."
                            : "Set active"}
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDate(template.lastPreviewedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Preview ${template.name}`}
                        onClick={() => handlePreviewTemplate(template)}
                      >
                        <Eye className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Edit ${template.name}`}
                        disabled={!canManageTemplates}
                        onClick={() => openEdit(template)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive size-8"
                        aria-label={`Delete ${template.name}`}
                        disabled={!canManageTemplates}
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
        <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-2xl">
          {sheetOpen ? (
            <PdfTemplateFormBody
              key={`${editingTemplate?._id ?? "new"}-${formKey}`}
              workspaceId={workspaceId}
              template={editingTemplate}
              onClose={() => setSheetOpen(false)}
              onPreview={setPreview}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <DocumentPreviewDialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPreview(null);
          }
        }}
        title={preview?.title ?? "Document preview"}
        description={preview?.description}
        html={preview?.html ?? ""}
        fileName={preview?.fileName ?? "document.html"}
      />

      <ConfirmDeleteDialog
        open={deletingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingTemplate(null);
          }
        }}
        title="Delete document template"
        description={`Are you sure you want to delete "${deletingTemplate?.name ?? ""}"? This action cannot be undone.`}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        loading={deleting}
      />
    </div>
  );
}
