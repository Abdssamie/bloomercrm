"use client";

import {
  useConvexAuth,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import {
  ExternalLink,
  Globe,
  Link2,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { CurrencySelect } from "@/components/crm/currency-select";
import {
  CrmEmptyState,
  WorkspaceAuthGate,
} from "@/components/crm/empty-state";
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
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { CampaignStatus } from "@/convex/lib/validators";
import {
  CAMPAIGN_STATUSES,
  formatDate,
  formatEnumLabel,
  formatMoney,
  getErrorMessage,
  optionalString,
  parseOptionalNumber,
  safeExternalUrl,
} from "@/lib/format";

interface BrandOption {
  _id: Id<"brands">;
  name: string;
}

interface CampaignFormValues {
  brandId: string;
  title: string;
  status: CampaignStatus;
  totalBudget: string;
  currencyCode: string;
  startDate: string;
  endDate: string;
  objective: string;
  briefUrl: string;
  portalSlug: string;
}

function initialCampaignValues(
  campaign: Doc<"campaigns"> | null,
  brands: BrandOption[],
  defaultCurrency: string,
): CampaignFormValues {
  return {
    brandId: campaign?.brandId ?? brands[0]?._id ?? "",
    title: campaign?.title ?? "",
    status: campaign?.status ?? "drafting",
    totalBudget:
      campaign?.totalBudget !== undefined ? String(campaign.totalBudget) : "",
    currencyCode: campaign?.currencyCode ?? defaultCurrency,
    startDate: campaign?.startDate ?? "",
    endDate: campaign?.endDate ?? "",
    objective: campaign?.objective ?? "",
    briefUrl: campaign?.briefUrl ?? "",
    portalSlug: campaign?.portalSlug ?? "",
  };
}

function CampaignFormSheetContent({
  workspaceId,
  campaign,
  brands,
  defaultCurrency,
  onSaved,
  onCancel,
}: {
  workspaceId: Id<"workspaces">;
  campaign: Doc<"campaigns"> | null;
  brands: BrandOption[];
  defaultCurrency: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const createCampaign = useMutation(api.campaigns.create);
  const updateCampaign = useMutation(api.campaigns.update);
  const [form, setForm] = useState<CampaignFormValues>(() =>
    initialCampaignValues(campaign, brands, defaultCurrency),
  );
  const [submitting, setSubmitting] = useState(false);

  const updateField = <K extends keyof CampaignFormValues>(
    field: K,
    value: CampaignFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      toast.error("Campaign title is required.");
      return;
    }

    const matchedBrand = brands.find((brand) => brand._id === form.brandId);
    if (!matchedBrand) {
      toast.error("Please select a brand.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        brandId: matchedBrand._id,
        title: trimmedTitle,
        status: form.status,
        totalBudget: parseOptionalNumber(form.totalBudget),
        currencyCode:
          optionalString(form.currencyCode)?.toUpperCase() ?? defaultCurrency,
        startDate: optionalString(form.startDate),
        endDate: optionalString(form.endDate),
        objective: optionalString(form.objective),
        briefUrl: optionalString(form.briefUrl),
        portalSlug: optionalString(form.portalSlug),
      };

      if (campaign) {
        type CampaignClearable =
          | "objective"
          | "briefUrl"
          | "portalSlug"
          | "totalBudget"
          | "startDate"
          | "endDate";
        const clearFields: CampaignClearable[] = [];
        const checks: Array<[CampaignClearable, unknown, unknown]> = [
          ["objective", campaign.objective, payload.objective],
          ["briefUrl", campaign.briefUrl, payload.briefUrl],
          ["portalSlug", campaign.portalSlug, payload.portalSlug],
          ["totalBudget", campaign.totalBudget, payload.totalBudget],
          ["startDate", campaign.startDate, payload.startDate],
          ["endDate", campaign.endDate, payload.endDate],
        ];
        for (const [key, prevValue, nextValue] of checks) {
          if (prevValue !== undefined && nextValue === undefined) {
            clearFields.push(key);
          }
        }
        await updateCampaign({
          workspaceId,
          campaignId: campaign._id,
          ...payload,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Campaign updated.");
      } else {
        await createCampaign({
          workspaceId,
          ...payload,
        });
        toast.success("Campaign created.");
      }
      onSaved();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save campaign."));
    } finally {
      setSubmitting(false);
    }
  };

  const hasBrands = brands.length > 0;

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden"
    >
      <SheetHeader>
        <SheetTitle>{campaign ? "Edit campaign" : "New campaign"}</SheetTitle>
        <SheetDescription>
          {campaign
            ? "Update campaign schedule, budget, and brief links."
            : "Create a campaign linked to a brand account."}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto px-4">
        <div className="space-y-1.5">
          <Label htmlFor="campaign-brand">Brand *</Label>
          {!hasBrands ? (
            <div className="text-muted-foreground rounded-md border border-dashed p-3 text-xs">
              No brands exist in this workspace yet.{" "}
              <Link
                href="/brands"
                className="text-foreground underline underline-offset-4"
              >
                Create a brand
              </Link>{" "}
              before adding a campaign.
            </div>
          ) : (
            <Select
              value={form.brandId}
              onValueChange={(value) => updateField("brandId", value)}
            >
              <SelectTrigger id="campaign-brand">
                <SelectValue placeholder="Select brand" />
              </SelectTrigger>
              <SelectContent>
                {brands.map((brand) => (
                  <SelectItem key={brand._id} value={brand._id}>
                    {brand.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="campaign-title">Title *</Label>
          <Input
            id="campaign-title"
            required
            value={form.title}
            onChange={(event) => updateField("title", event.target.value)}
            placeholder="Q2 Product Launch"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="campaign-status">Status</Label>
            <Select
              value={form.status}
              onValueChange={(value) =>
                updateField("status", value as CampaignStatus)
              }
            >
              <SelectTrigger id="campaign-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CAMPAIGN_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {formatEnumLabel(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="campaign-budget">Total budget</Label>
            <Input
              id="campaign-budget"
              type="number"
              step="any"
              value={form.totalBudget}
              onChange={(event) =>
                updateField("totalBudget", event.target.value)
              }
              placeholder="25000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="campaign-currency">Currency code</Label>
            <CurrencySelect
              id="campaign-currency"
              value={form.currencyCode}
              onValueChange={(value) => updateField("currencyCode", value)}
              className="w-full"
              ariaLabel="Currency code"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="campaign-start">Start date</Label>
            <Input
              id="campaign-start"
              type="date"
              value={form.startDate}
              onChange={(event) => updateField("startDate", event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="campaign-end">End date</Label>
            <Input
              id="campaign-end"
              type="date"
              value={form.endDate}
              onChange={(event) => updateField("endDate", event.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="campaign-objective">Objective</Label>
          <Textarea
            id="campaign-objective"
            rows={4}
            value={form.objective}
            onChange={(event) => updateField("objective", event.target.value)}
            placeholder="Campaign goals, deliverables, and KPI targets"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="campaign-brief-url">Brief URL</Label>
            <Input
              id="campaign-brief-url"
              value={form.briefUrl}
              onChange={(event) => updateField("briefUrl", event.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="campaign-portal-slug">Portal slug</Label>
            <Input
              id="campaign-portal-slug"
              value={form.portalSlug}
              onChange={(event) =>
                updateField("portalSlug", event.target.value)
              }
              placeholder="acme-q2-launch"
            />
          </div>
        </div>
      </div>

      <SheetFooter className="flex-row justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || !hasBrands}>
          {submitting
            ? "Saving..."
            : campaign
              ? "Save changes"
              : "Create campaign"}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function CampaignsView() {
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspace, activeWorkspaceId, isLoading } = useWorkspace();
  const removeCampaign = useMutation(api.campaigns.remove);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CampaignStatus>(
    "all",
  );
  const [brandFilter, setBrandFilter] = useState<string>("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] =
    useState<Doc<"campaigns"> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Doc<"campaigns"> | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const trimmedSearch = searchTerm.trim();
  const isSearching = trimmedSearch.length > 0;
  const activeStatus = statusFilter === "all" ? undefined : statusFilter;
  const defaultCurrency = activeWorkspace?.currencyCode ?? "EUR";

  const options = useQuery(
    api.workspaceData.getOptions,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );

  const brands: BrandOption[] = options?.brands ?? [];
  const brandNameMap = new Map(brands.map((brand) => [brand._id, brand.name]));
  const matchedFilterBrandId =
    brandFilter === "all"
      ? undefined
      : brands.find((brand) => brand._id === brandFilter)?._id;

  const listResult = usePaginatedQuery(
    api.campaigns.list,
    activeWorkspaceId && !isSearching
      ? {
          workspaceId: activeWorkspaceId,
          brandId: matchedFilterBrandId,
          status: activeStatus,
        }
      : "skip",
    { initialNumItems: 25 },
  );

  const searchResults = useQuery(
    api.campaigns.search,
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
    return <WorkspaceAuthGate returnTo="/campaigns" />;
  }

  const rawRows: Doc<"campaigns">[] = isSearching
    ? (searchResults ?? [])
    : listResult.results;

  // Backend list prioritizes brandId over status; search does not take brandId.
  const rows = matchedFilterBrandId
    ? isSearching
      ? rawRows.filter((row) => row.brandId === matchedFilterBrandId)
      : activeStatus
        ? rawRows.filter((row) => row.status === activeStatus)
        : rawRows
    : rawRows;

  const isLoadingRows =
    isLoading ||
    !activeWorkspaceId ||
    (isSearching
      ? searchResults === undefined
      : listResult.status === "LoadingFirstPage");

  const hasFilters =
    isSearching || statusFilter !== "all" || brandFilter !== "all";

  const openCreateSheet = () => {
    setEditingCampaign(null);
    setSheetOpen(true);
  };

  const openEditSheet = (campaign: Doc<"campaigns">) => {
    setEditingCampaign(campaign);
    setSheetOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!activeWorkspaceId || !deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      await removeCampaign({
        workspaceId: activeWorkspaceId,
        campaignId: deleteTarget._id,
      });
      toast.success("Campaign deleted.");
      setDeleteTarget(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete campaign."));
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
              placeholder="Search campaigns..."
              className="pl-8"
              aria-label="Search campaigns"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) =>
              setStatusFilter(value as "all" | CampaignStatus)
            }
          >
            <SelectTrigger
              className="w-full sm:w-[160px]"
              aria-label="Filter by status"
            >
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {CAMPAIGN_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {formatEnumLabel(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={brandFilter} onValueChange={setBrandFilter}>
            <SelectTrigger
              className="w-full sm:w-[200px]"
              aria-label="Filter by brand"
            >
              <SelectValue placeholder="All brands" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All brands</SelectItem>
              {brands.map((brand) => (
                <SelectItem key={brand._id} value={brand._id}>
                  {brand.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button onClick={openCreateSheet} disabled={!activeWorkspaceId}>
          <Plus className="mr-1.5 size-4" />
          New campaign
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
          icon={Megaphone}
          title={hasFilters ? "No matching campaigns" : "No campaigns yet"}
          description={
            hasFilters
              ? "Try adjusting your search query or filters."
              : "Create a campaign to coordinate briefs, budgets, and creator deals."
          }
          action={
            hasFilters ? undefined : (
              <Button onClick={openCreateSheet}>
                <Plus className="mr-1.5 size-4" />
                New campaign
              </Button>
            )
          }
        />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Brand</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Budget</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Brief</TableHead>
                <TableHead className="w-[120px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((campaign) => {
                const briefUrl = safeExternalUrl(campaign.briefUrl);
                const brandName = brandNameMap.get(campaign.brandId);
                const hasDates = Boolean(campaign.startDate || campaign.endDate);

                return (
                  <TableRow key={campaign._id}>
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/campaigns/${campaign._id}`}
                          className="text-foreground underline-offset-4 hover:underline"
                        >
                          {campaign.title}
                        </Link>
                        {campaign.portalEnabled ? (
                          <Badge
                            variant="outline"
                            className="gap-1 text-[11px] font-normal"
                          >
                            <Globe className="text-primary size-3" />
                            Portal live
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {brandName ?? (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={campaign.status} />
                    </TableCell>
                    <TableCell className="font-mono text-sm tabular-nums">
                      {formatMoney(campaign.totalBudget, campaign.currencyCode)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {hasDates
                        ? `${formatDate(campaign.startDate)} – ${formatDate(
                            campaign.endDate,
                          )}`
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {briefUrl ? (
                        <a
                          href={briefUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground inline-flex items-center gap-1 text-xs underline underline-offset-4"
                        >
                          Open brief
                          <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <TooltipProvider>
                        <div className="flex items-center justify-end gap-1">
                          {campaign.portalEnabled &&
                          campaign.portalSlug &&
                          campaign.portalToken ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  onClick={() => {
                                    const url = `${window.location.origin}/portal/${encodeURIComponent(campaign.portalSlug ?? "")}?token=${encodeURIComponent(campaign.portalToken ?? "")}`;
                                    void navigator.clipboard
                                      .writeText(url)
                                      .then(
                                        () =>
                                          toast.success(
                                            "Portal link copied.",
                                          ),
                                        () =>
                                          toast.error(
                                            "Could not copy portal link.",
                                          ),
                                      );
                                  }}
                                  aria-label={`Copy portal link for ${campaign.title}`}
                                >
                                  <Link2 className="size-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Copy portal link</TooltipContent>
                            </Tooltip>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => openEditSheet(campaign)}
                            aria-label={`Edit ${campaign.title}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive size-8"
                            onClick={() => setDeleteTarget(campaign)}
                            aria-label={`Delete ${campaign.title}`}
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
            <CampaignFormSheetContent
              key={editingCampaign ? editingCampaign._id : "new"}
              workspaceId={activeWorkspaceId}
              campaign={editingCampaign}
              brands={brands}
              defaultCurrency={defaultCurrency}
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
        title="Delete campaign"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}"? Campaigns linked to deals cannot be deleted.`
            : "Are you sure you want to delete this campaign?"
        }
        onConfirm={() => {
          void handleDeleteConfirm();
        }}
        loading={deleting}
      />
    </div>
  );
}
