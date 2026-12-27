"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  Eye,
  FileCode2,
  Maximize2,
  Printer,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DocumentPreviewDialog } from "@/components/crm/document-preview-dialog";
import { CrmEmptyState, WorkspaceAuthGate } from "@/components/crm/empty-state";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  formatEnumLabel,
  getErrorMessage,
  isOneOf,
  optionalString,
} from "@/lib/format";

type PdfTemplateDoc = Doc<"pdfTemplates">;
type EditorTab = "html" | "css" | "notes";

function downloadHtmlFile(fileName: string, html: string) {
  const safeName = fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safeName.endsWith(".html")
    ? safeName
    : `${safeName || "document"}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

interface PdfTemplateEditorFormProps {
  workspaceId: Id<"workspaces">;
  template: PdfTemplateDoc | null;
  canManageTemplates: boolean;
}

function PdfTemplateEditorForm({
  workspaceId,
  template,
  canManageTemplates,
}: PdfTemplateEditorFormProps) {
  const router = useRouter();
  const createTemplate = useMutation(api.pdfTemplates.create);
  const updateTemplate = useMutation(api.pdfTemplates.update);
  const htmlTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);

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
  const [activeEditorTab, setActiveEditorTab] = useState<EditorTab>("html");
  const [saving, setSaving] = useState(false);
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);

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

  const previewResult = useMemo(() => {
    if (hasTemplateErrors) {
      return { html: "", error: null as string | null };
    }
    try {
      const source = { htmlSource, cssSource };
      const html =
        kind === "invoice"
          ? renderInvoiceHtml(SAMPLE_INVOICE_CONTEXT, source)
          : renderContractHtml(SAMPLE_CONTRACT_CONTEXT, source);
      return { html, error: null as string | null };
    } catch (error) {
      return {
        html: "",
        error: getErrorMessage(error, "Could not render preview"),
      };
    }
  }, [hasTemplateErrors, htmlSource, cssSource, kind]);

  const previewFileName = `${name.trim() || kind}-sample.html`;

  const handleInsertVariable = (variable: string) => {
    if (!canManageTemplates) {
      return;
    }
    const token = `{{${variable}}}`;
    const textarea = htmlTextareaRef.current;
    if (!textarea) {
      setHtmlSource(
        (prev) =>
          `${prev}${prev.endsWith(" ") || prev === "" ? "" : " "}${token}`,
      );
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

  const handlePrintPreview = () => {
    const frameWindow = previewIframeRef.current?.contentWindow;
    if (!frameWindow || !previewResult.html) {
      toast.error("Preview is not ready yet. Try again or use Download HTML.");
      return;
    }
    frameWindow.focus();
    frameWindow.print();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManageTemplates) {
      return;
    }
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
      router.push("/templates?tab=documents");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save document template"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-4 px-4 pb-8 lg:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" asChild>
            <Link href="/templates?tab=documents">
              <ArrowLeft className="size-4" />
              Back to templates
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Badge variant={isActive ? "default" : "secondary"}>
              {isActive ? "Active" : "Inactive"}
            </Badge>
            <Badge variant="outline">{formatEnumLabel(kind)}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={hasTemplateErrors || !previewResult.html}
            onClick={() => setPreviewDialogOpen(true)}
          >
            <Eye className="size-4" />
            Expand preview
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/templates?tab=documents">Cancel</Link>
          </Button>
          {canManageTemplates ? (
            <Button
              type="submit"
              size="sm"
              disabled={saving || hasTemplateErrors}
            >
              {saving
                ? "Saving..."
                : template
                  ? "Save changes"
                  : "Create template"}
            </Button>
          ) : null}
        </div>
      </div>

      {!canManageTemplates ? (
        <div className="text-muted-foreground rounded-lg border border-dashed px-3 py-2 text-xs">
          Only workspace owners and admins can edit document templates. You are
          viewing this template in read-only mode.
        </div>
      ) : null}

      <div className="grid gap-4 rounded-lg border p-4 md:grid-cols-[minmax(0,1fr)_180px_auto] md:items-end">
        <div className="space-y-2">
          <Label htmlFor="pdf-template-name">Name</Label>
          <Input
            id="pdf-template-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Standard Invoice"
            disabled={!canManageTemplates}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="pdf-template-kind">Document kind</Label>
          <Select
            value={kind}
            disabled={!canManageTemplates}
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

        <div className="flex h-9 items-center justify-between gap-3 rounded-md border px-3 md:justify-start">
          <div className="space-y-0.5 leading-none">
            <Label
              htmlFor="pdf-template-active"
              className="text-sm font-medium"
            >
              Active default
            </Label>
          </div>
          <Switch
            id="pdf-template-active"
            checked={isActive}
            disabled={!canManageTemplates}
            onCheckedChange={setIsActive}
          />
        </div>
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
            <p className="font-mono">
              {unknownVariables.map((v) => `{{${v}}}`).join(", ")}
            </p>
            <p className="text-muted-foreground">
              Replace them with allowed {kind} variables below before saving.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col rounded-lg border">
          <Tabs
            value={activeEditorTab}
            onValueChange={(value) => {
              if (value === "html" || value === "css" || value === "notes") {
                setActiveEditorTab(value);
              }
            }}
            className="flex flex-1 flex-col"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
              <TabsList variant="pill" className="h-8">
                <TabsTrigger value="html" className="text-xs">
                  HTML
                </TabsTrigger>
                <TabsTrigger value="css" className="text-xs">
                  CSS
                </TabsTrigger>
                <TabsTrigger value="notes" className="text-xs">
                  Notes
                </TabsTrigger>
              </TabsList>

              {canManageTemplates ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleLoadDefaults}
                >
                  Load default {kind}
                </Button>
              ) : null}
            </div>

            <TabsContent value="html" className="mt-0 flex flex-1 flex-col p-3">
              <div className="mb-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-xs font-medium">
                    Allowed placeholders
                  </span>
                  <span className="text-muted-foreground text-[11px]">
                    Click to insert at cursor
                  </span>
                </div>
                <div className="bg-muted/30 flex flex-wrap gap-1.5 rounded-md border p-2">
                  {allowedVariables.map((variable) => (
                    <Button
                      key={variable}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canManageTemplates}
                      className="h-6 px-2 font-mono text-[11px]"
                      onClick={() => handleInsertVariable(variable)}
                    >
                      {`{{${variable}}}`}
                    </Button>
                  ))}
                </div>
              </div>

              <Label htmlFor="pdf-template-html" className="sr-only">
                HTML source
              </Label>
              <Textarea
                ref={htmlTextareaRef}
                id="pdf-template-html"
                value={htmlSource}
                onChange={(event) => setHtmlSource(event.target.value)}
                disabled={!canManageTemplates}
                className="min-h-[520px] flex-1 resize-y font-mono text-xs leading-relaxed"
                spellCheck={false}
              />
            </TabsContent>

            <TabsContent value="css" className="mt-0 flex flex-1 flex-col p-3">
              <Label htmlFor="pdf-template-css" className="sr-only">
                CSS source
              </Label>
              <Textarea
                id="pdf-template-css"
                value={cssSource}
                onChange={(event) => setCssSource(event.target.value)}
                disabled={!canManageTemplates}
                className="min-h-[600px] flex-1 resize-y font-mono text-xs leading-relaxed"
                spellCheck={false}
              />
            </TabsContent>

            <TabsContent value="notes" className="mt-0 space-y-2 p-3">
              <Label htmlFor="pdf-template-notes">Internal notes</Label>
              <Textarea
                id="pdf-template-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={!canManageTemplates}
                placeholder="Internal notes about when to use this template..."
                className="min-h-[220px]"
              />
              <p className="text-muted-foreground text-xs">
                Notes are visible to your team in the document templates list
                and are never rendered in exported documents.
              </p>
            </TabsContent>
          </Tabs>
        </div>

        <div className="flex min-w-0 flex-col rounded-lg border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
            <div>
              <p className="text-sm font-medium leading-tight">Live preview</p>
              <p className="text-muted-foreground text-[11px]">
                Sample {kind} data
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Download sample HTML"
                disabled={!previewResult.html}
                onClick={() =>
                  downloadHtmlFile(previewFileName, previewResult.html)
                }
              >
                <Download className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Print sample preview"
                disabled={!previewResult.html}
                onClick={handlePrintPreview}
              >
                <Printer className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Expand sample preview"
                disabled={!previewResult.html}
                onClick={() => setPreviewDialogOpen(true)}
              >
                <Maximize2 className="size-4" />
              </Button>
            </div>
          </div>

          <div className="bg-muted/40 min-h-[600px] flex-1 p-3">
            {hasTemplateErrors || previewResult.error ? (
              <div className="bg-background text-muted-foreground flex h-full min-h-[560px] flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center text-sm">
                <AlertTriangle className="text-destructive size-6" />
                <p className="text-foreground font-medium">
                  Preview paused until template issues are fixed
                </p>
                <p className="max-w-sm text-xs">
                  {previewResult.error ??
                    forbiddenIssues[0] ??
                    `Unknown placeholders: ${unknownVariables.map((v) => `{{${v}}}`).join(", ")}`}
                </p>
              </div>
            ) : (
              <iframe
                ref={previewIframeRef}
                title={`${name.trim() || "Untitled template"} live preview`}
                srcDoc={previewResult.html}
                sandbox="allow-same-origin allow-modals"
                className="h-full min-h-[580px] w-full rounded-md border bg-white"
              />
            )}
          </div>
        </div>
      </div>

      <DocumentPreviewDialog
        open={previewDialogOpen}
        onOpenChange={setPreviewDialogOpen}
        title={`${name.trim() || "Untitled template"} (Sample preview)`}
        description={`Rendered with sample ${kind} data.`}
        html={previewResult.html}
        fileName={previewFileName}
      />
    </form>
  );
}

interface PdfTemplateEditorProps {
  templateId?: string;
}

export function PdfTemplateEditor({ templateId }: PdfTemplateEditorProps) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { activeWorkspaceId, role, isLoading: isWorkspaceLoading } =
    useWorkspace();
  const canManageTemplates = role === "owner" || role === "admin";

  const existing = useQuery(
    api.pdfTemplates.get,
    isAuthenticated && activeWorkspaceId && templateId
      ? {
          workspaceId: activeWorkspaceId,
          templateId: templateId as Id<"pdfTemplates">,
        }
      : "skip",
  );

  if (isAuthLoading || isWorkspaceLoading) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-[600px] w-full" />
          <Skeleton className="h-[600px] w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <WorkspaceAuthGate
        returnTo={
          templateId
            ? `/templates/documents/${templateId}`
            : "/templates/documents/new"
        }
        description="Sign in to create or edit document templates."
      />
    );
  }

  if (!activeWorkspaceId) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[600px] w-full" />
      </div>
    );
  }

  if (templateId && existing === undefined) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-[600px] w-full" />
          <Skeleton className="h-[600px] w-full" />
        </div>
      </div>
    );
  }

  if (templateId && !existing) {
    return (
      <div className="px-4 lg:px-6">
        <CrmEmptyState
          icon={FileCode2}
          title="Document template not found"
          description="This template may have been deleted or belongs to a different workspace."
          action={
            <Button asChild variant="outline">
              <Link href="/templates?tab=documents">
                <ArrowLeft className="size-4" />
                Back to document templates
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <PdfTemplateEditorForm
      key={existing?.template._id ?? "new"}
      workspaceId={activeWorkspaceId}
      template={existing?.template ?? null}
      canManageTemplates={canManageTemplates}
    />
  );
}
