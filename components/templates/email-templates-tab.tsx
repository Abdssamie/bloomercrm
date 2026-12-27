"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import {
  Check,
  ChevronDown,
  Mail,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { CrmEmptyState } from "@/components/crm/empty-state";
import { ComposeOutreachDialog } from "@/components/templates/compose-outreach-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  STARTER_EMAIL_PLAYBOOKS,
  type StarterEmailPlaybook,
} from "@/convex/lib/emailTemplates";
import type { EmailTemplateAudience } from "@/convex/lib/validators";
import {
  EMAIL_TEMPLATE_AUDIENCES,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
} from "@/lib/format";

type EmailTemplateDoc = Doc<"emailTemplates">;

export function EmailTemplatesTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const [audienceFilter, setAudienceFilter] = useState<string>("all");
  const [composeTemplate, setComposeTemplate] =
    useState<EmailTemplateDoc | null>(null);
  const [creatingPlaybookId, setCreatingPlaybookId] = useState<string | null>(
    null,
  );
  const [deletingTemplate, setDeletingTemplate] =
    useState<EmailTemplateDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  const createTemplate = useMutation(api.emailTemplates.create);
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

  const existingNames = useMemo(
    () => new Set(templates.map((item) => item.name.toLowerCase())),
    [templates],
  );

  const handleAddPlaybook = async (playbook: StarterEmailPlaybook) => {
    setCreatingPlaybookId(playbook.id);
    try {
      await createTemplate({
        workspaceId,
        name: playbook.name,
        subject: playbook.subject,
        body: playbook.body,
        audience: playbook.audience,
        stage: playbook.stage,
        isActive: true,
        notes: playbook.description,
      });
      toast.success(`Added "${playbook.name}" playbook.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add starter playbook."));
    } finally {
      setCreatingPlaybookId(null);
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
      toast.success("Email template deleted");
      setDeletingTemplate(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete email template"));
    } finally {
      setDeleting(false);
    }
  };

  const availablePlaybookCount = STARTER_EMAIL_PLAYBOOKS.filter(
    (playbook) => !existingNames.has(playbook.name.toLowerCase()),
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={audienceFilter} onValueChange={setAudienceFilter}>
            <SelectTrigger
              className="h-9 w-[160px]"
              aria-label="Filter email templates by audience"
            >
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

          <Link
            href="/settings?tab=workspace"
            className="text-muted-foreground hover:text-foreground text-xs transition-colors hover:underline underline-offset-4"
          >
            Signature &amp; variables
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                <span>Playbooks</span>
                {availablePlaybookCount > 0 ? (
                  <span className="text-muted-foreground text-xs tabular-nums">
                    ({availablePlaybookCount})
                  </span>
                ) : null}
                <ChevronDown className="size-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-xs font-medium">
                Starter playbooks
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {STARTER_EMAIL_PLAYBOOKS.map((playbook) => {
                const alreadyAdded = existingNames.has(
                  playbook.name.toLowerCase(),
                );
                const isAdding = creatingPlaybookId === playbook.id;
                return (
                  <DropdownMenuItem
                    key={playbook.id}
                    disabled={alreadyAdded || creatingPlaybookId !== null}
                    onSelect={() => {
                      void handleAddPlaybook(playbook);
                    }}
                    className="flex items-start justify-between gap-3 py-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-medium">
                          {playbook.name}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-[11px]">
                          {formatEnumLabel(playbook.audience)}
                        </span>
                      </div>
                      <p className="text-muted-foreground line-clamp-1 text-[11px]">
                        {playbook.description}
                      </p>
                    </div>
                    {alreadyAdded ? (
                      <Check className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                    ) : isAdding ? (
                      <span className="text-muted-foreground mt-0.5 shrink-0 text-[11px]">
                        Adding...
                      </span>
                    ) : (
                      <Plus className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button asChild className="h-9">
            <Link href="/templates/email/new">
              <Plus className="size-4" />
              New template
            </Link>
          </Button>
        </div>
      </div>

      {paginationStatus === "LoadingFirstPage" ? (
        <Skeleton className="h-56 w-full rounded-lg" />
      ) : templates.length === 0 ? (
        <div className="space-y-8">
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
                : "Create reusable outreach templates with live merge variables or start from a playbook below."
            }
            action={
              <Button asChild>
                <Link href="/templates/email/new">
                  <Plus className="size-4" />
                  New template
                </Link>
              </Button>
            }
          />

          {audienceFilter === "all" ? (
            <div className="space-y-2">
              <h3 className="text-muted-foreground px-1 text-xs font-medium uppercase tracking-wider">
                Starter playbooks
              </h3>
              <div className="divide-border border-border divide-y border-y">
                {STARTER_EMAIL_PLAYBOOKS.map((playbook) => (
                  <div
                    key={playbook.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-1 py-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">
                          {playbook.name}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {formatEnumLabel(playbook.audience)} ·{" "}
                          {formatEnumLabel(playbook.stage)}
                        </span>
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {playbook.description}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0"
                      disabled={creatingPlaybookId !== null}
                      onClick={() => void handleAddPlaybook(playbook)}
                    >
                      {creatingPlaybookId === playbook.id ? "Adding..." : "Add"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="border-border overflow-x-auto border-y">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[220px]">Template</TableHead>
                <TableHead className="w-[170px]">Segment</TableHead>
                <TableHead className="min-w-[260px]">Subject</TableHead>
                <TableHead className="w-[100px]">Status</TableHead>
                <TableHead className="w-[120px]">Updated</TableHead>
                <TableHead className="w-[120px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((template) => {
                const active = template.isActive ?? true;
                return (
                  <TableRow key={template._id}>
                    <TableCell>
                      <Link
                        href={`/templates/email/${template._id}`}
                        className="font-medium hover:underline underline-offset-4"
                      >
                        {template.name}
                      </Link>
                      {template.notes ? (
                        <div className="text-muted-foreground max-w-[300px] truncate text-xs">
                          {template.notes}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                      {formatEnumLabel(template.audience)} ·{" "}
                      {formatEnumLabel(template.stage ?? "outreach")}
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-[360px] truncate text-sm">
                      {template.subject || "—"}
                    </TableCell>
                    <TableCell>
                      <span
                        className={
                          active
                            ? "inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
                            : "text-muted-foreground inline-flex items-center gap-1.5 text-xs"
                        }
                      >
                        <span
                          className={
                            active
                              ? "size-1.5 rounded-full bg-emerald-500"
                              : "bg-muted-foreground/50 size-1.5 rounded-full"
                          }
                          aria-hidden="true"
                        />
                        {active ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                      {formatDate(template.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <TooltipProvider>
                        <div className="inline-flex items-center gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label={`Use template ${template.name}`}
                                onClick={() => setComposeTemplate(template)}
                              >
                                <Send className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Use template</TooltipContent>
                          </Tooltip>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Edit ${template.name}`}
                            asChild
                          >
                            <Link href={`/templates/email/${template._id}`}>
                              <Pencil className="size-4" />
                            </Link>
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
                      </TooltipProvider>
                    </TableCell>
                  </TableRow>
                );
              })}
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

      <ComposeOutreachDialog
        open={composeTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setComposeTemplate(null);
        }}
        workspaceId={workspaceId}
        template={composeTemplate}
      />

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
