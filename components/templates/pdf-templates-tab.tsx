"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import {
  Eye,
  FileCode2,
  FilePlus2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { DocumentPreviewDialog } from "@/components/crm/document-preview-dialog";
import { CrmEmptyState } from "@/components/crm/empty-state";
import { StatusBadge } from "@/components/crm/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  SAMPLE_CONTRACT_CONTEXT,
  SAMPLE_INVOICE_CONTEXT,
  renderContractHtml,
  renderInvoiceHtml,
} from "@/convex/lib/documentTemplates";
import type { PdfTemplateKind } from "@/convex/lib/validators";
import {
  PDF_TEMPLATE_KINDS,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
} from "@/lib/format";

type PdfTemplateDoc = Doc<"pdfTemplates">;

interface PreviewState {
  title: string;
  description: string;
  html: string;
  fileName: string;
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
          {canManageTemplates ? (
            <Button asChild>
              <Link href="/templates/documents/new">
                <Plus className="size-4" />
                New template
              </Link>
            </Button>
          ) : (
            <Button disabled>
              <Plus className="size-4" />
              New template
            </Button>
          )}
        </div>
      </div>

      {!canManageTemplates ? (
        <div className="text-muted-foreground rounded-lg border border-dashed px-3 py-2 text-xs">
          Only workspace owners and admins can create, edit, activate, or delete
          document templates. You can still preview them.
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
                disabled={seeding || !canManageTemplates}
              >
                <FilePlus2 className="size-4" />
                Seed defaults
              </Button>
              {canManageTemplates ? (
                <Button asChild>
                  <Link href="/templates/documents/new">
                    <Plus className="size-4" />
                    New template
                  </Link>
                </Button>
              ) : null}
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
                    <Link
                      href={`/templates/documents/${template._id}`}
                      className="font-medium hover:underline underline-offset-4"
                    >
                      {template.name}
                    </Link>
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
                      <Badge
                        variant={template.isActive ? "default" : "secondary"}
                      >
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
                        asChild
                      >
                        <Link href={`/templates/documents/${template._id}`}>
                          <Pencil className="size-4" />
                        </Link>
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
