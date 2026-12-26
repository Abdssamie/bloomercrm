"use client";

import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import {
  AlertTriangle,
  Copy,
  Eye,
  Mail,
  Pencil,
  Plus,
  Braces,
  Trash2,
} from "lucide-react";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { CrmEmptyState } from "@/components/crm/empty-state";
import { Frame, FramePanel } from "@/components/reui/frame";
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
import {
  EMAIL_VARIABLE_CHIPS,
  type EmailRenderContext,
  renderEmailTemplate,
  SAMPLE_EMAIL_CONTEXT,
} from "@/convex/lib/emailTemplates";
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

const CHIP_GROUPS = ["Brand", "Creator", "Campaign & Deal", "General"] as const;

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
  const options = useQuery(api.workspaceData.getOptions, { workspaceId });

  const [name, setName] = useState(template?.name ?? "");
  const [audience, setAudience] = useState<EmailTemplateAudience>(
    template?.audience ?? "both",
  );
  const [stage, setStage] = useState<EmailTemplateStage>(
    template?.stage ?? "outreach",
  );
  const [isActive, setIsActive] = useState<boolean>(template?.isActive ?? true);
  const [subject, setSubject] = useState(
    template?.subject ??
      "Partnership opportunity for {{brand.name}} — {{campaign.title}}",
  );
  const [body, setBody] = useState(
    template?.body ??
      `Hi {{brand.contactName}},

We would love to collaborate with {{brand.name}} on {{campaign.title}}.

Creator spotlight: {{creator.displayName}} ({{creator.platform}} · {{creator.followers}} followers · {{creator.engagementRate}} engagement)
Proposed deliverables: {{deal.deliverablesSummary}}
Estimated investment: {{totals.brandPrice}}

Best regards,
Partnerships Team`,
  );
  const [notes, setNotes] = useState(template?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const [previewMode, setPreviewMode] = useState<"sample" | "live">("sample");
  const [selectedBrandId, setSelectedBrandId] = useState<string>("none");
  const [selectedCreatorId, setSelectedCreatorId] = useState<string>("none");
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("none");

  const activeFieldRef = useRef<"subject" | "body">("body");
  const subjectInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const insertVariableToken = (variableKey: string) => {
    const token = `{{${variableKey}}}`;
    const targetField = activeFieldRef.current;

    if (targetField === "subject") {
      const input = subjectInputRef.current;
      const start = input?.selectionStart ?? subject.length;
      const end = input?.selectionEnd ?? subject.length;
      const nextValue = `${subject.slice(0, start)}${token}${subject.slice(end)}`;
      setSubject(nextValue);
      requestAnimationFrame(() => {
        input?.focus();
        const cursor = start + token.length;
        input?.setSelectionRange(cursor, cursor);
      });
      return;
    }

    const textarea = bodyTextareaRef.current;
    const start = textarea?.selectionStart ?? body.length;
    const end = textarea?.selectionEnd ?? body.length;
    const nextValue = `${body.slice(0, start)}${token}${body.slice(end)}`;
    setBody(nextValue);
    requestAnimationFrame(() => {
      textarea?.focus();
      const cursor = start + token.length;
      textarea?.setSelectionRange(cursor, cursor);
    });
  };

  const previewContext: EmailRenderContext = useMemo(() => {
    if (previewMode === "sample") {
      return SAMPLE_EMAIL_CONTEXT;
    }
    const brand = options?.brands.find((item) => item._id === selectedBrandId);
    const creator = options?.creators.find(
      (item) => item._id === selectedCreatorId,
    );
    const campaign = options?.campaigns.find(
      (item) => item._id === selectedCampaignId,
    );
    const matchingDeal = options?.deals.find(
      (deal) =>
        (!campaign || deal.campaignId === campaign._id) &&
        (!creator || deal.creatorId === creator._id),
    );

    return {
      brand: brand
        ? {
            name: brand.name,
            contactName: brand.contactName ?? "",
            industry: brand.industry ?? "",
            website: brand.website ?? "",
          }
        : SAMPLE_EMAIL_CONTEXT.brand,
      creator: creator
        ? {
            displayName: creator.displayName,
            platform: formatEnumLabel(creator.platform),
            followers: creator.followers,
            engagementRate: creator.engagementRate,
          }
        : SAMPLE_EMAIL_CONTEXT.creator,
      campaign: campaign
        ? {
            title: campaign.title,
            objective: campaign.objective ?? "",
            currencyCode: campaign.currencyCode,
          }
        : SAMPLE_EMAIL_CONTEXT.campaign,
      deal: matchingDeal
        ? {
            name: matchingDeal.name,
            deliverablesSummary: matchingDeal.deliverablesSummary ?? "",
            brandPrice: matchingDeal.brandPrice,
          }
        : SAMPLE_EMAIL_CONTEXT.deal,
      fallbackCurrency: campaign?.currencyCode ?? "EUR",
    };
  }, [
    previewMode,
    options,
    selectedBrandId,
    selectedCreatorId,
    selectedCampaignId,
  ]);

  const renderedPreview = useMemo(
    () => renderEmailTemplate({ subject, body }, previewContext),
    [subject, body, previewContext],
  );

  const selectedBrandEmail = useMemo(() => {
    if (previewMode === "sample") {
      return "partnerships@solsticebotanicals.example";
    }
    const brand = options?.brands.find((item) => item._id === selectedBrandId);
    const creator = options?.creators.find(
      (item) => item._id === selectedCreatorId,
    );
    return (
      (audience === "creator" ? creator?.contactEmail : brand?.contactEmail) ??
      brand?.contactEmail ??
      creator?.contactEmail ??
      "recipient@example.com"
    );
  }, [previewMode, options, selectedBrandId, selectedCreatorId, audience]);

  const handleCopyPreview = async () => {
    const content = `Subject: ${renderedPreview.subject}\n\n${renderedPreview.body}`;
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Rendered email preview copied.");
    } catch {
      toast.error("Could not copy preview.");
    }
  };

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
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <SheetHeader className="border-b">
        <SheetTitle>
          {template ? "Edit email template" : "Email template studio"}
        </SheetTitle>
        <SheetDescription>
          Click merge-variable chips to insert placeholders and preview rendered
          copy against sample or workspace records.
        </SheetDescription>
      </SheetHeader>

      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1.15fr_0.85fr] lg:overflow-hidden">
        {/* Left pane: Editor + Merge-variable chips */}
        <div className="space-y-4 p-4 lg:overflow-y-auto lg:border-r">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="email-template-name">Template name *</Label>
              <Input
                id="email-template-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Creator outreach intro"
                required
              />
            </div>

            <div className="space-y-1.5">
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

            <div className="space-y-1.5">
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

          <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <div>
              <Label
                htmlFor="email-template-active"
                className="text-xs font-medium"
              >
                Active template
              </Label>
              <p className="text-muted-foreground text-[11px]">
                Available in brand, creator, and AI draft selectors.
              </p>
            </div>
            <Switch
              id="email-template-active"
              checked={isActive}
              onCheckedChange={setIsActive}
            />
          </div>

          <div className="bg-muted/40 space-y-2.5 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                <Braces className="text-primary size-3.5" />
                Insert merge variables
              </span>
              <span className="text-muted-foreground text-[11px]">
                Inserts into focused Subject or Body
              </span>
            </div>
            <div className="space-y-2">
              {CHIP_GROUPS.map((group) => {
                const groupChips = EMAIL_VARIABLE_CHIPS.filter(
                  (chip) => chip.group === group,
                );
                return (
                  <div key={group} className="space-y-1">
                    <div className="text-muted-foreground text-[10px] font-medium uppercase tracking-wider">
                      {group}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {groupChips.map((chip) => (
                        <button
                          key={chip.key}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => insertVariableToken(chip.key)}
                          className="bg-background hover:bg-accent hover:text-accent-foreground border-border inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors"
                          title={`Insert {{${chip.key}}}`}
                        >
                          {`{{${chip.key}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {renderedPreview.unknownPlaceholders.length > 0 ? (
            <div
              role="alert"
              className="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">Unknown placeholders detected</p>
                <p className="mt-0.5 font-mono text-[11px]">
                  {renderedPreview.unknownPlaceholders
                    .map((key) => `{{${key}}}`)
                    .join(", ")}
                </p>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="email-template-subject">Subject</Label>
            <Input
              ref={subjectInputRef}
              id="email-template-subject"
              value={subject}
              onFocus={() => {
                activeFieldRef.current = "subject";
              }}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="Campaign partnership opportunity"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-template-body">Body</Label>
            <Textarea
              ref={bodyTextareaRef}
              id="email-template-body"
              value={body}
              onFocus={() => {
                activeFieldRef.current = "body";
              }}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Write your outreach email body..."
              className="min-h-[210px] font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email-template-notes">Internal notes</Label>
            <Textarea
              id="email-template-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Guidance on when to use this template"
              className="min-h-[68px]"
            />
          </div>
        </div>

        {/* Right pane: Live Preview */}
        <div className="bg-muted/20 flex flex-col gap-3 p-4 lg:overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Eye className="text-muted-foreground size-4" />
              Live preview
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={previewMode === "sample" ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setPreviewMode("sample")}
              >
                Sample data
              </Button>
              <Button
                type="button"
                size="sm"
                variant={previewMode === "live" ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setPreviewMode("live")}
              >
                Workspace records
              </Button>
            </div>
          </div>

          {previewMode === "live" ? (
            <div className="grid gap-2 rounded-lg border bg-card p-3">
              <div className="space-y-1">
                <Label className="text-[11px]" htmlFor="preview-brand-select">
                  Brand context
                </Label>
                <Select
                  value={selectedBrandId}
                  onValueChange={setSelectedBrandId}
                >
                  <SelectTrigger
                    id="preview-brand-select"
                    className="h-8 text-xs"
                  >
                    <SelectValue placeholder="Use sample brand" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sample brand fallback</SelectItem>
                    {(options?.brands ?? []).map((brand) => (
                      <SelectItem key={brand._id} value={brand._id}>
                        {brand.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]" htmlFor="preview-creator-select">
                  Creator context
                </Label>
                <Select
                  value={selectedCreatorId}
                  onValueChange={setSelectedCreatorId}
                >
                  <SelectTrigger
                    id="preview-creator-select"
                    className="h-8 text-xs"
                  >
                    <SelectValue placeholder="Use sample creator" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      Sample creator fallback
                    </SelectItem>
                    {(options?.creators ?? []).map((creator) => (
                      <SelectItem key={creator._id} value={creator._id}>
                        {creator.displayName} ({formatEnumLabel(creator.platform)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label
                  className="text-[11px]"
                  htmlFor="preview-campaign-select"
                >
                  Campaign context
                </Label>
                <Select
                  value={selectedCampaignId}
                  onValueChange={setSelectedCampaignId}
                >
                  <SelectTrigger
                    id="preview-campaign-select"
                    className="h-8 text-xs"
                  >
                    <SelectValue placeholder="Use sample campaign" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      Sample campaign fallback
                    </SelectItem>
                    {(options?.campaigns ?? []).map((campaign) => (
                      <SelectItem key={campaign._id} value={campaign._id}>
                        {campaign.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : null}

          <Frame spacing="sm" className="flex-1">
            <FramePanel className="flex h-full flex-col gap-3">
              <div className="space-y-1.5 border-b pb-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    To:{" "}
                    <span className="text-foreground font-mono">
                      {selectedBrandEmail}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => void handleCopyPreview()}
                  >
                    <Copy className="size-3" />
                    Copy
                  </Button>
                </div>
                <div>
                  <span className="text-muted-foreground">Subject: </span>
                  <span className="font-medium">
                    {renderedPreview.subject || "(No subject)"}
                  </span>
                </div>
              </div>

              <div className="flex-1 whitespace-pre-wrap text-sm leading-relaxed">
                {renderedPreview.body || (
                  <span className="text-muted-foreground">
                    Start writing on the left to see your live preview.
                  </span>
                )}
              </div>
            </FramePanel>
          </Frame>
        </div>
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
          {saving
            ? "Saving..."
            : template
              ? "Save changes"
              : "Create template"}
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
  const [editingTemplate, setEditingTemplate] =
    useState<EmailTemplateDoc | null>(null);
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
              : "Create reusable outreach templates with live merge variables for brands and creators."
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

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-5xl">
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
