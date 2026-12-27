"use client";

import {
  useConvexAuth,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import {
  Building2,
  Copy,
  ExternalLink,
  Globe,
  MailPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { AddressFields } from "@/components/crm/address-fields";
import { AiEnrichSheet } from "@/components/crm/ai-enrich-sheet";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { DraftEmailDialog } from "@/components/crm/draft-email-dialog";
import {
  CrmEmptyState,
  WorkspaceAuthGate,
} from "@/components/crm/empty-state";
import { StatusBadge } from "@/components/crm/status-badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type {
  Address,
  BrandStatus,
  ReplyStatus,
} from "@/convex/lib/validators";
import {
  BRAND_STATUSES,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  normalizeAddress,
  optionalString,
  REPLY_STATUSES,
  safeExternalUrl,
} from "@/lib/format";

interface BrandTemplateOption {
  _id: Id<"emailTemplates">;
  name: string;
  audience: "brand" | "creator" | "both";
}

interface BrandFormValues {
  name: string;
  website: string;
  industry: string;
  subNiche: string;
  region: string;
  instagramUrl: string;
  linkedInUrl: string;
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  status: BrandStatus;
  replyStatus: ReplyStatus;
  emailTemplateId: string;
  billingAddress: Address;
  notes: string;
}

function initialBrandValues(brand: Doc<"brands"> | null): BrandFormValues {
  return {
    name: brand?.name ?? "",
    website: brand?.website ?? "",
    industry: brand?.industry ?? "",
    subNiche: brand?.subNiche ?? "",
    region: brand?.region ?? "",
    instagramUrl: brand?.instagramUrl ?? "",
    linkedInUrl: brand?.linkedInUrl ?? "",
    contactName: brand?.contactName ?? "",
    contactTitle: brand?.contactTitle ?? "",
    contactEmail: brand?.contactEmail ?? "",
    status: brand?.status ?? "prospect",
    replyStatus: brand?.replyStatus ?? "not_contacted",
    emailTemplateId: brand?.emailTemplateId ?? "none",
    billingAddress: brand?.billingAddress ? { ...brand.billingAddress } : {},
    notes: brand?.notes ?? "",
  };
}

function BrandFormSheetContent({
  workspaceId,
  brand,
  templates,
  onSaved,
  onCancel,
}: {
  workspaceId: Id<"workspaces">;
  brand: Doc<"brands"> | null;
  templates: BrandTemplateOption[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const createBrand = useMutation(api.brands.create);
  const updateBrand = useMutation(api.brands.update);
  const [form, setForm] = useState<BrandFormValues>(() =>
    initialBrandValues(brand),
  );
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<"basics" | "profile">("basics");

  const updateField = <K extends keyof BrandFormValues>(
    field: K,
    value: BrandFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setActiveTab("basics");
      toast.error("Brand name is required.");
      return;
    }

    const matchedTemplateId =
      form.emailTemplateId === "none"
        ? undefined
        : templates.find((template) => template._id === form.emailTemplateId)
            ?._id;

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        website: optionalString(form.website),
        industry: optionalString(form.industry),
        subNiche: optionalString(form.subNiche),
        region: optionalString(form.region),
        instagramUrl: optionalString(form.instagramUrl),
        linkedInUrl: optionalString(form.linkedInUrl),
        contactName: optionalString(form.contactName),
        contactTitle: optionalString(form.contactTitle),
        contactEmail: optionalString(form.contactEmail),
        status: form.status,
        replyStatus: form.replyStatus,
        emailTemplateId: matchedTemplateId,
        billingAddress: normalizeAddress(form.billingAddress),
        notes: optionalString(form.notes),
      };

      if (brand) {
        type BrandClearable =
          | "website"
          | "industry"
          | "subNiche"
          | "region"
          | "instagramUrl"
          | "linkedInUrl"
          | "billingAddress"
          | "contactName"
          | "contactTitle"
          | "contactEmail"
          | "emailTemplateId"
          | "notes";
        const clearFields: BrandClearable[] = [];
        const checks: Array<[BrandClearable, unknown, unknown]> = [
          ["website", brand.website, payload.website],
          ["industry", brand.industry, payload.industry],
          ["subNiche", brand.subNiche, payload.subNiche],
          ["region", brand.region, payload.region],
          ["instagramUrl", brand.instagramUrl, payload.instagramUrl],
          ["linkedInUrl", brand.linkedInUrl, payload.linkedInUrl],
          ["billingAddress", brand.billingAddress, payload.billingAddress],
          ["contactName", brand.contactName, payload.contactName],
          ["contactTitle", brand.contactTitle, payload.contactTitle],
          ["contactEmail", brand.contactEmail, payload.contactEmail],
          ["emailTemplateId", brand.emailTemplateId, payload.emailTemplateId],
          ["notes", brand.notes, payload.notes],
        ];
        for (const [key, prevValue, nextValue] of checks) {
          if (prevValue !== undefined && nextValue === undefined) {
            clearFields.push(key);
          }
        }
        await updateBrand({
          workspaceId,
          brandId: brand._id,
          ...payload,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Brand updated.");
      } else {
        await createBrand({
          workspaceId,
          ...payload,
        });
        toast.success("Brand created.");
      }
      onSaved();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save brand."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <SheetHeader className="border-b px-4 py-4">
        <SheetTitle>{brand ? "Edit brand" : "New brand"}</SheetTitle>
        <SheetDescription>
          {brand
            ? "Update account details, outreach status, and billing information."
            : "Add a brand account or prospect to your agency workspace."}
        </SheetDescription>
      </SheetHeader>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as "basics" | "profile")}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="border-b px-4 py-2.5">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="basics">Basics</TabsTrigger>
            <TabsTrigger value="profile">Profile &amp; Billing</TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <TabsContent value="basics" className="mt-0 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="brand-name">Name *</Label>
              <Input
                id="brand-name"
                required
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="Acme Cosmetics"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="brand-status">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) =>
                    updateField("status", value as BrandStatus)
                  }
                >
                  <SelectTrigger id="brand-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BRAND_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {formatEnumLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="brand-reply-status">Reply status</Label>
                <Select
                  value={form.replyStatus}
                  onValueChange={(value) =>
                    updateField("replyStatus", value as ReplyStatus)
                  }
                >
                  <SelectTrigger id="brand-reply-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REPLY_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {formatEnumLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-website">Website</Label>
              <Input
                id="brand-website"
                value={form.website}
                onChange={(event) => updateField("website", event.target.value)}
                placeholder="https://example.com"
              />
            </div>

            <div className="space-y-3 rounded-md border p-3">
              <p className="text-sm font-medium">Primary contact</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="brand-contact-name">Contact name</Label>
                  <Input
                    id="brand-contact-name"
                    value={form.contactName}
                    onChange={(event) =>
                      updateField("contactName", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="brand-contact-title">Contact title</Label>
                  <Input
                    id="brand-contact-title"
                    value={form.contactTitle}
                    onChange={(event) =>
                      updateField("contactTitle", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="brand-contact-email">Contact email</Label>
                  <Input
                    id="brand-contact-email"
                    type="email"
                    value={form.contactEmail}
                    onChange={(event) =>
                      updateField("contactEmail", event.target.value)
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-notes">Notes</Label>
              <Textarea
                id="brand-notes"
                rows={4}
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                placeholder="Account context, budgets, or outreach notes"
              />
            </div>
          </TabsContent>

          <TabsContent value="profile" className="mt-0 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="brand-industry">Industry</Label>
                <Input
                  id="brand-industry"
                  value={form.industry}
                  onChange={(event) =>
                    updateField("industry", event.target.value)
                  }
                  placeholder="Beauty"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="brand-subniche">Sub-niche</Label>
                <Input
                  id="brand-subniche"
                  value={form.subNiche}
                  onChange={(event) =>
                    updateField("subNiche", event.target.value)
                  }
                  placeholder="Skincare"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-region">Region</Label>
              <Input
                id="brand-region"
                value={form.region}
                onChange={(event) => updateField("region", event.target.value)}
                placeholder="Europe / North America"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="brand-instagram">Instagram URL</Label>
                <Input
                  id="brand-instagram"
                  value={form.instagramUrl}
                  onChange={(event) =>
                    updateField("instagramUrl", event.target.value)
                  }
                  placeholder="https://instagram.com/brand"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="brand-linkedin">LinkedIn URL</Label>
                <Input
                  id="brand-linkedin"
                  value={form.linkedInUrl}
                  onChange={(event) =>
                    updateField("linkedInUrl", event.target.value)
                  }
                  placeholder="https://linkedin.com/company/brand"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-template">Email template</Label>
              <Select
                value={form.emailTemplateId}
                onValueChange={(value) => updateField("emailTemplateId", value)}
              >
                <SelectTrigger id="brand-template">
                  <SelectValue placeholder="Select template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {templates.map((template) => (
                    <SelectItem key={template._id} value={template._id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <AddressFields
              idPrefix="brand-billing"
              label="Billing address"
              value={form.billingAddress}
              onChange={(next) => updateField("billingAddress", next)}
            />
          </TabsContent>
        </div>
      </Tabs>

      <SheetFooter className="flex-row justify-end gap-2 border-t px-4 py-3">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : brand ? "Save changes" : "Create brand"}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function BrandsView() {
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspaceId, isLoading } = useWorkspace();
  const removeBrand = useMutation(api.brands.remove);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BrandStatus>("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Doc<"brands"> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Doc<"brands"> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [enrichTarget, setEnrichTarget] = useState<Doc<"brands"> | null>(null);
  const [draftTarget, setDraftTarget] = useState<Doc<"brands"> | null>(null);

  const trimmedSearch = searchTerm.trim();
  const isSearching = trimmedSearch.length > 0;
  const activeStatus = statusFilter === "all" ? undefined : statusFilter;

  const options = useQuery(
    api.workspaceData.getOptions,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );

  const listResult = usePaginatedQuery(
    api.brands.list,
    activeWorkspaceId && !isSearching
      ? { workspaceId: activeWorkspaceId, status: activeStatus }
      : "skip",
    { initialNumItems: 25 },
  );

  const searchResults = useQuery(
    api.brands.search,
    activeWorkspaceId && isSearching
      ? {
          workspaceId: activeWorkspaceId,
          term: trimmedSearch,
          status: activeStatus,
          limit: 50,
        }
      : "skip",
  );

  if (!isLoading && !isAuthenticated) {
    return <WorkspaceAuthGate returnTo="/brands" />;
  }

  const brandTemplates: BrandTemplateOption[] = (
    options?.emailTemplates ?? []
  ).filter(
    (template) =>
      template.audience === "brand" || template.audience === "both",
  );

  const templateNameMap = new Map(
    brandTemplates.map((template) => [template._id, template.name]),
  );

  const rows: Doc<"brands">[] = isSearching
    ? (searchResults ?? [])
    : listResult.results;

  const isLoadingRows =
    isLoading ||
    !activeWorkspaceId ||
    (isSearching
      ? searchResults === undefined
      : listResult.status === "LoadingFirstPage");

  const openCreateSheet = () => {
    setEditingBrand(null);
    setSheetOpen(true);
  };

  const openEditSheet = (brand: Doc<"brands">) => {
    setEditingBrand(brand);
    setSheetOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!activeWorkspaceId || !deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      await removeBrand({
        workspaceId: activeWorkspaceId,
        brandId: deleteTarget._id,
      });
      toast.success("Brand deleted.");
      setDeleteTarget(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete brand."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 px-4 pb-8 lg:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search brands..."
              className="pl-8"
              aria-label="Search brands"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) =>
              setStatusFilter(value as "all" | BrandStatus)
            }
          >
            <SelectTrigger className="w-full sm:w-[180px]" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {BRAND_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {formatEnumLabel(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button onClick={openCreateSheet} disabled={!activeWorkspaceId}>
          <Plus className="mr-1.5 size-4" />
          New brand
        </Button>
      </div>

      {isLoadingRows ? (
        <div className="space-y-2 rounded-lg border p-4">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <CrmEmptyState
          icon={Building2}
          title={isSearching || statusFilter !== "all" ? "No matching brands" : "No brands yet"}
          description={
            isSearching || statusFilter !== "all"
              ? "Try adjusting your search query or status filter."
              : "Create your first brand account to start tracking campaigns and deals."
          }
          action={
            isSearching || statusFilter !== "all" ? undefined : (
              <Button onClick={openCreateSheet}>
                <Plus className="mr-1.5 size-4" />
                New brand
              </Button>
            )
          }
        />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reply status</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Industry / Region</TableHead>
                <TableHead>Last interaction</TableHead>
                <TableHead>Email template</TableHead>
                <TableHead className="w-[184px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((brand) => {
                const websiteUrl = safeExternalUrl(brand.website);
                const templateName = brand.emailTemplateId
                  ? templateNameMap.get(brand.emailTemplateId)
                  : undefined;
                const metaParts = [brand.industry, brand.region].filter(
                  (part): part is string => Boolean(part),
                );

                return (
                  <TableRow key={brand._id}>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium">{brand.name}</span>
                        {websiteUrl ? (
                          <a
                            href={websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted-foreground hover:text-foreground"
                            aria-label={`Open ${brand.name} website`}
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={brand.status} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={brand.replyStatus} />
                    </TableCell>
                    <TableCell>
                      {brand.contactName || brand.contactEmail ? (
                        <div className="flex flex-col">
                          <span className="text-sm">
                            {brand.contactName ?? "—"}
                          </span>
                          {brand.contactEmail ? (
                            <span className="text-muted-foreground text-xs">
                              {brand.contactEmail}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {metaParts.length > 0 ? (
                        metaParts.join(" / ")
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(brand.lastInteractionAt)}
                    </TableCell>
                    <TableCell>
                      {templateName ?? (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <TooltipProvider>
                        <div className="flex items-center justify-end gap-1">
                          {brand.contactEmail ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  onClick={() => {
                                    void navigator.clipboard
                                      .writeText(brand.contactEmail ?? "")
                                      .then(
                                        () => toast.success("Email copied."),
                                        () => toast.error("Could not copy email."),
                                      );
                                  }}
                                  aria-label={`Copy email for ${brand.name}`}
                                >
                                  <Copy className="size-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Copy email</TooltipContent>
                            </Tooltip>
                          ) : null}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                onClick={() => setEnrichTarget(brand)}
                                aria-label={`Research & enrich ${brand.name}`}
                              >
                                <Globe className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Research &amp; enrich</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                onClick={() => setDraftTarget(brand)}
                                aria-label={`Draft email for ${brand.name}`}
                              >
                                <MailPlus className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Draft email</TooltipContent>
                          </Tooltip>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => openEditSheet(brand)}
                            aria-label={`Edit ${brand.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive size-8"
                            onClick={() => setDeleteTarget(brand)}
                            aria-label={`Delete ${brand.name}`}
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

          {!isSearching &&
          (listResult.status === "CanLoadMore" ||
            listResult.status === "LoadingMore") ? (
            <div className="flex justify-center border-t p-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => listResult.loadMore(25)}
                disabled={listResult.status === "LoadingMore"}
              >
                {listResult.status === "LoadingMore"
                  ? "Loading..."
                  : "Load more"}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col overflow-hidden p-0 sm:max-w-xl"
        >
          {sheetOpen && activeWorkspaceId ? (
            <BrandFormSheetContent
              key={editingBrand ? editingBrand._id : "new"}
              workspaceId={activeWorkspaceId}
              brand={editingBrand}
              templates={brandTemplates}
              onSaved={() => setSheetOpen(false)}
              onCancel={() => setSheetOpen(false)}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Delete brand"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? Brands linked to campaigns cannot be deleted.`
            : "Are you sure you want to delete this brand?"
        }
        onConfirm={() => {
          void handleDeleteConfirm();
        }}
        loading={deleting}
      />

      {activeWorkspaceId ? (
        <>
          <AiEnrichSheet
            open={enrichTarget !== null}
            onOpenChange={(open) => {
              if (!open) setEnrichTarget(null);
            }}
            workspaceId={activeWorkspaceId}
            target={
              enrichTarget ? { type: "brand", brand: enrichTarget } : null
            }
          />
          <DraftEmailDialog
            open={draftTarget !== null}
            onOpenChange={(open) => {
              if (!open) setDraftTarget(null);
            }}
            workspaceId={activeWorkspaceId}
            target={draftTarget ? { type: "brand", brand: draftTarget } : null}
          />
        </>
      ) : null}
    </div>
  );
}
