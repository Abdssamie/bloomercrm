"use client";

import {
  useConvexAuth,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import {
  Copy,
  ExternalLink,
  Globe,
  MailPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  CreatorCategory,
  CreatorPlatform,
  CreatorStatus,
} from "@/convex/lib/validators";
import {
  CREATOR_CATEGORIES,
  CREATOR_PLATFORMS,
  CREATOR_STATUSES,
  formatEnumLabel,
  formatMoney,
  formatNumber,
  formatPercent,
  getErrorMessage,
  normalizeAddress,
  optionalString,
  parseOptionalNumber,
  safeExternalUrl,
} from "@/lib/format";

interface CreatorTemplateOption {
  _id: Id<"emailTemplates">;
  name: string;
  audience: "brand" | "creator" | "both";
}

interface CreatorFormValues {
  displayName: string;
  legalName: string;
  contactEmail: string;
  profileUrl: string;
  platform: CreatorPlatform;
  status: CreatorStatus;
  categories: CreatorCategory[];
  country: string;
  followers: string;
  averageViews: string;
  engagementRate: string;
  cpm: string;
  estimatedCost: string;
  typicalPayout: string;
  typicalProfitMargin: string;
  mediaKitUrl: string;
  emailTemplateId: string;
  shippingAddress: Address;
  notes: string;
}

function initialCreatorValues(
  creator: Doc<"creators"> | null,
): CreatorFormValues {
  return {
    displayName: creator?.displayName ?? "",
    legalName: creator?.legalName ?? "",
    contactEmail: creator?.contactEmail ?? "",
    profileUrl: creator?.profileUrl ?? "",
    platform: creator?.platform ?? "instagram",
    status: creator?.status ?? "collected",
    categories: creator?.categories ? [...creator.categories] : [],
    country: creator?.country ?? "",
    followers: creator?.followers !== undefined ? String(creator.followers) : "",
    averageViews:
      creator?.averageViews !== undefined ? String(creator.averageViews) : "",
    engagementRate:
      creator?.engagementRate !== undefined
        ? String(creator.engagementRate)
        : "",
    cpm: creator?.cpm !== undefined ? String(creator.cpm) : "",
    estimatedCost:
      creator?.estimatedCost !== undefined ? String(creator.estimatedCost) : "",
    typicalPayout:
      creator?.typicalPayout !== undefined ? String(creator.typicalPayout) : "",
    typicalProfitMargin:
      creator?.typicalProfitMargin !== undefined
        ? String(creator.typicalProfitMargin)
        : "",
    mediaKitUrl: creator?.mediaKitUrl ?? "",
    emailTemplateId: creator?.emailTemplateId ?? "none",
    shippingAddress: creator?.shippingAddress
      ? { ...creator.shippingAddress }
      : {},
    notes: creator?.notes ?? "",
  };
}

function CreatorFormSheetContent({
  workspaceId,
  creator,
  templates,
  currencyCode,
  onSaved,
  onCancel,
}: {
  workspaceId: Id<"workspaces">;
  creator: Doc<"creators"> | null;
  templates: CreatorTemplateOption[];
  currencyCode: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const createCreator = useMutation(api.creators.create);
  const updateCreator = useMutation(api.creators.update);
  const [form, setForm] = useState<CreatorFormValues>(() =>
    initialCreatorValues(creator),
  );
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<"basics" | "metrics" | "legal">(
    "basics",
  );

  const updateField = <K extends keyof CreatorFormValues>(
    field: K,
    value: CreatorFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const toggleCategory = (category: CreatorCategory, checked: boolean) => {
    setForm((prev) => {
      const next = checked
        ? Array.from(new Set([...prev.categories, category]))
        : prev.categories.filter((item) => item !== category);
      return { ...prev, categories: next };
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = form.displayName.trim();
    if (!trimmedName) {
      setActiveTab("basics");
      toast.error("Creator display name is required.");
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
        displayName: trimmedName,
        legalName: optionalString(form.legalName),
        contactEmail: optionalString(form.contactEmail),
        profileUrl: optionalString(form.profileUrl),
        platform: form.platform,
        status: form.status,
        categories: form.categories,
        country: optionalString(form.country),
        followers: parseOptionalNumber(form.followers),
        averageViews: parseOptionalNumber(form.averageViews),
        engagementRate: parseOptionalNumber(form.engagementRate),
        cpm: parseOptionalNumber(form.cpm),
        estimatedCost: parseOptionalNumber(form.estimatedCost),
        typicalPayout: parseOptionalNumber(form.typicalPayout),
        typicalProfitMargin: parseOptionalNumber(form.typicalProfitMargin),
        mediaKitUrl: optionalString(form.mediaKitUrl),
        emailTemplateId: matchedTemplateId,
        shippingAddress: normalizeAddress(form.shippingAddress),
        notes: optionalString(form.notes),
      };

      if (creator) {
        type CreatorClearable =
          | "legalName"
          | "contactEmail"
          | "profileUrl"
          | "country"
          | "shippingAddress"
          | "followers"
          | "averageViews"
          | "engagementRate"
          | "cpm"
          | "estimatedCost"
          | "typicalPayout"
          | "typicalProfitMargin"
          | "mediaKitUrl"
          | "emailTemplateId"
          | "notes";
        const clearFields: CreatorClearable[] = [];
        const checks: Array<[CreatorClearable, unknown, unknown]> = [
          ["legalName", creator.legalName, payload.legalName],
          ["contactEmail", creator.contactEmail, payload.contactEmail],
          ["profileUrl", creator.profileUrl, payload.profileUrl],
          ["country", creator.country, payload.country],
          ["shippingAddress", creator.shippingAddress, payload.shippingAddress],
          ["followers", creator.followers, payload.followers],
          ["averageViews", creator.averageViews, payload.averageViews],
          ["engagementRate", creator.engagementRate, payload.engagementRate],
          ["cpm", creator.cpm, payload.cpm],
          ["estimatedCost", creator.estimatedCost, payload.estimatedCost],
          ["typicalPayout", creator.typicalPayout, payload.typicalPayout],
          [
            "typicalProfitMargin",
            creator.typicalProfitMargin,
            payload.typicalProfitMargin,
          ],
          ["mediaKitUrl", creator.mediaKitUrl, payload.mediaKitUrl],
          ["emailTemplateId", creator.emailTemplateId, payload.emailTemplateId],
          ["notes", creator.notes, payload.notes],
        ];
        for (const [key, prevValue, nextValue] of checks) {
          if (prevValue !== undefined && nextValue === undefined) {
            clearFields.push(key);
          }
        }
        await updateCreator({
          workspaceId,
          creatorId: creator._id,
          ...payload,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Creator updated.");
      } else {
        await createCreator({
          workspaceId,
          ...payload,
        });
        toast.success("Creator created.");
      }
      onSaved();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save creator."));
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
        <SheetTitle>{creator ? "Edit creator" : "New creator"}</SheetTitle>
        <SheetDescription>
          {creator
            ? "Update creator profile, audience metrics, and rate assumptions."
            : "Add a creator to your agency roster."}
        </SheetDescription>
      </SheetHeader>

      <Tabs
        value={activeTab}
        onValueChange={(value) =>
          setActiveTab(value as "basics" | "metrics" | "legal")
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="border-b px-4 py-2.5">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="basics">Basics</TabsTrigger>
            <TabsTrigger value="metrics">Metrics &amp; Media</TabsTrigger>
            <TabsTrigger value="legal">Legal &amp; Shipping</TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <TabsContent value="basics" className="mt-0 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="creator-display-name">Display name *</Label>
              <Input
                id="creator-display-name"
                required
                value={form.displayName}
                onChange={(event) =>
                  updateField("displayName", event.target.value)
                }
                placeholder="@creator"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="creator-platform">Platform</Label>
                <Select
                  value={form.platform}
                  onValueChange={(value) =>
                    updateField("platform", value as CreatorPlatform)
                  }
                >
                  <SelectTrigger id="creator-platform">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CREATOR_PLATFORMS.map((platform) => (
                      <SelectItem key={platform} value={platform}>
                        {formatEnumLabel(platform)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="creator-status">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) =>
                    updateField("status", value as CreatorStatus)
                  }
                >
                  <SelectTrigger id="creator-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CREATOR_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {formatEnumLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="creator-email">Contact email</Label>
                <Input
                  id="creator-email"
                  type="email"
                  value={form.contactEmail}
                  onChange={(event) =>
                    updateField("contactEmail", event.target.value)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="creator-profile-url">Profile URL</Label>
                <Input
                  id="creator-profile-url"
                  value={form.profileUrl}
                  onChange={(event) =>
                    updateField("profileUrl", event.target.value)
                  }
                  placeholder="https://instagram.com/handle"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="creator-followers">Followers</Label>
                <Input
                  id="creator-followers"
                  type="number"
                  step="any"
                  value={form.followers}
                  onChange={(event) =>
                    updateField("followers", event.target.value)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="creator-payout">
                  Typical payout ({currencyCode})
                </Label>
                <Input
                  id="creator-payout"
                  type="number"
                  step="any"
                  value={form.typicalPayout}
                  onChange={(event) =>
                    updateField("typicalPayout", event.target.value)
                  }
                />
              </div>
            </div>

            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-medium">Categories</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CREATOR_CATEGORIES.map((category) => {
                  const checked = form.categories.includes(category);
                  const id = `creator-cat-${category}`;
                  return (
                    <label
                      key={category}
                      htmlFor={id}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id={id}
                        checked={checked}
                        onCheckedChange={(state) =>
                          toggleCategory(category, state === true)
                        }
                      />
                      <span>{formatEnumLabel(category)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="metrics" className="mt-0 space-y-4">
            <div className="space-y-3 rounded-md border p-3">
              <p className="text-sm font-medium">Performance metrics</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="creator-avg-views">Average views</Label>
                  <Input
                    id="creator-avg-views"
                    type="number"
                    step="any"
                    value={form.averageViews}
                    onChange={(event) =>
                      updateField("averageViews", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="creator-engagement">
                    Engagement rate (%)
                  </Label>
                  <Input
                    id="creator-engagement"
                    type="number"
                    step="any"
                    value={form.engagementRate}
                    onChange={(event) =>
                      updateField("engagementRate", event.target.value)
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-md border p-3">
              <p className="text-sm font-medium">Rates ({currencyCode})</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="creator-cpm">CPM</Label>
                  <Input
                    id="creator-cpm"
                    type="number"
                    step="any"
                    value={form.cpm}
                    onChange={(event) =>
                      updateField("cpm", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="creator-est-cost">Estimated cost</Label>
                  <Input
                    id="creator-est-cost"
                    type="number"
                    step="any"
                    value={form.estimatedCost}
                    onChange={(event) =>
                      updateField("estimatedCost", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="creator-margin">Typical profit margin</Label>
                  <Input
                    id="creator-margin"
                    type="number"
                    step="any"
                    value={form.typicalProfitMargin}
                    onChange={(event) =>
                      updateField("typicalProfitMargin", event.target.value)
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="creator-media-kit">Media kit URL</Label>
              <Input
                id="creator-media-kit"
                value={form.mediaKitUrl}
                onChange={(event) =>
                  updateField("mediaKitUrl", event.target.value)
                }
                placeholder="https://..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="creator-template">Email template</Label>
              <Select
                value={form.emailTemplateId}
                onValueChange={(value) => updateField("emailTemplateId", value)}
              >
                <SelectTrigger id="creator-template">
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

            <div className="space-y-1.5">
              <Label htmlFor="creator-notes">Notes</Label>
              <Textarea
                id="creator-notes"
                rows={4}
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                placeholder="Content style, past performance, or exclusivity notes"
              />
            </div>
          </TabsContent>

          <TabsContent value="legal" className="mt-0 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="creator-legal-name">Legal name</Label>
                <Input
                  id="creator-legal-name"
                  value={form.legalName}
                  onChange={(event) =>
                    updateField("legalName", event.target.value)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="creator-country">Country of residence</Label>
                <Input
                  id="creator-country"
                  value={form.country}
                  onChange={(event) =>
                    updateField("country", event.target.value)
                  }
                />
              </div>
            </div>

            <AddressFields
              idPrefix="creator-shipping"
              label="Shipping address"
              value={form.shippingAddress}
              onChange={(next) => updateField("shippingAddress", next)}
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
          {submitting
            ? "Saving..."
            : creator
              ? "Save changes"
              : "Create creator"}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function CreatorsView() {
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspace, activeWorkspaceId, isLoading } = useWorkspace();
  const removeCreator = useMutation(api.creators.remove);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CreatorStatus>("all");
  const [platformFilter, setPlatformFilter] = useState<"all" | CreatorPlatform>(
    "all",
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCreator, setEditingCreator] = useState<Doc<"creators"> | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<Doc<"creators"> | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [enrichTarget, setEnrichTarget] = useState<Doc<"creators"> | null>(
    null,
  );
  const [draftTarget, setDraftTarget] = useState<Doc<"creators"> | null>(null);

  const trimmedSearch = searchTerm.trim();
  const isSearching = trimmedSearch.length > 0;
  const activeStatus = statusFilter === "all" ? undefined : statusFilter;
  const activePlatform = platformFilter === "all" ? undefined : platformFilter;
  const currencyCode = activeWorkspace?.currencyCode ?? "EUR";

  const options = useQuery(
    api.workspaceData.getOptions,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );

  const listResult = usePaginatedQuery(
    api.creators.list,
    activeWorkspaceId && !isSearching
      ? {
          workspaceId: activeWorkspaceId,
          status: activeStatus,
          platform: activePlatform,
        }
      : "skip",
    { initialNumItems: 25 },
  );

  const searchResults = useQuery(
    api.creators.search,
    activeWorkspaceId && isSearching
      ? {
          workspaceId: activeWorkspaceId,
          term: trimmedSearch,
          status: activeStatus,
          platform: activePlatform,
          limit: 50,
        }
      : "skip",
  );

  if (!isLoading && !isAuthenticated) {
    return <WorkspaceAuthGate returnTo="/creators" />;
  }

  const creatorTemplates: CreatorTemplateOption[] = (
    options?.emailTemplates ?? []
  ).filter(
    (template) =>
      template.audience === "creator" || template.audience === "both",
  );

  const rawRows: Doc<"creators">[] = isSearching
    ? (searchResults ?? [])
    : listResult.results;

  // Backend list query indexes on status before platform when both are provided.
  const rows =
    !isSearching && activeStatus && activePlatform
      ? rawRows.filter((row) => row.platform === activePlatform)
      : rawRows;

  const isLoadingRows =
    isLoading ||
    !activeWorkspaceId ||
    (isSearching
      ? searchResults === undefined
      : listResult.status === "LoadingFirstPage");

  const hasFilters =
    isSearching || statusFilter !== "all" || platformFilter !== "all";

  const openCreateSheet = () => {
    setEditingCreator(null);
    setSheetOpen(true);
  };

  const openEditSheet = (creator: Doc<"creators">) => {
    setEditingCreator(creator);
    setSheetOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!activeWorkspaceId || !deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      await removeCreator({
        workspaceId: activeWorkspaceId,
        creatorId: deleteTarget._id,
      });
      toast.success("Creator deleted.");
      setDeleteTarget(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete creator."));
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
              placeholder="Search creators..."
              className="pl-8"
              aria-label="Search creators"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) =>
              setStatusFilter(value as "all" | CreatorStatus)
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
              {CREATOR_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {formatEnumLabel(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={platformFilter}
            onValueChange={(value) =>
              setPlatformFilter(value as "all" | CreatorPlatform)
            }
          >
            <SelectTrigger
              className="w-full sm:w-[160px]"
              aria-label="Filter by platform"
            >
              <SelectValue placeholder="All platforms" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All platforms</SelectItem>
              {CREATOR_PLATFORMS.map((platform) => (
                <SelectItem key={platform} value={platform}>
                  {formatEnumLabel(platform)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button onClick={openCreateSheet} disabled={!activeWorkspaceId}>
          <Plus className="mr-1.5 size-4" />
          New creator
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
          icon={Users}
          title={hasFilters ? "No matching creators" : "No creators yet"}
          description={
            hasFilters
              ? "Try adjusting your search query or filters."
              : "Add creators to build your agency roster and track performance metrics."
          }
          action={
            hasFilters ? undefined : (
              <Button onClick={openCreateSheet}>
                <Plus className="mr-1.5 size-4" />
                New creator
              </Button>
            )
          }
        />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Display name</TableHead>
                <TableHead>Platform</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Categories</TableHead>
                <TableHead>Followers / Engagement</TableHead>
                <TableHead>Typical payout / Margin</TableHead>
                <TableHead>Contact email</TableHead>
                <TableHead className="w-[184px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((creator) => {
                const profileUrl = safeExternalUrl(creator.profileUrl);
                const visibleCategories = creator.categories.slice(0, 2);
                const extraCategoryCount =
                  creator.categories.length - visibleCategories.length;

                return (
                  <TableRow key={creator._id}>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium">
                          {creator.displayName}
                        </span>
                        {profileUrl ? (
                          <a
                            href={profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted-foreground hover:text-foreground"
                            aria-label={`Open ${creator.displayName} profile`}
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>{formatEnumLabel(creator.platform)}</TableCell>
                    <TableCell>
                      <StatusBadge value={creator.status} />
                    </TableCell>
                    <TableCell>
                      {creator.categories.length === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1">
                          {visibleCategories.map((category) => (
                            <Badge
                              key={category}
                              variant="secondary"
                              className="font-normal"
                            >
                              {formatEnumLabel(category)}
                            </Badge>
                          ))}
                          {extraCategoryCount > 0 ? (
                            <Badge variant="outline" className="font-normal">
                              +{extraCategoryCount}
                            </Badge>
                          ) : null}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      <span>{formatNumber(creator.followers)}</span>
                      <span className="text-muted-foreground mx-1.5">/</span>
                      <span>{formatPercent(creator.engagementRate)}</span>
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      <span>
                        {formatMoney(creator.typicalPayout, currencyCode)}
                      </span>
                      <span className="text-muted-foreground mx-1.5">/</span>
                      <span>
                        {formatMoney(creator.typicalProfitMargin, currencyCode)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {creator.contactEmail ?? (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <TooltipProvider>
                        <div className="flex items-center justify-end gap-1">
                          {creator.contactEmail ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  onClick={() => {
                                    void navigator.clipboard
                                      .writeText(creator.contactEmail ?? "")
                                      .then(
                                        () => toast.success("Email copied."),
                                        () => toast.error("Could not copy email."),
                                      );
                                  }}
                                  aria-label={`Copy email for ${creator.displayName}`}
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
                                onClick={() => setEnrichTarget(creator)}
                                aria-label={`Research & enrich ${creator.displayName}`}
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
                                onClick={() => setDraftTarget(creator)}
                                aria-label={`Draft email for ${creator.displayName}`}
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
                            onClick={() => openEditSheet(creator)}
                            aria-label={`Edit ${creator.displayName}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive size-8"
                            onClick={() => setDeleteTarget(creator)}
                            aria-label={`Delete ${creator.displayName}`}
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
            <CreatorFormSheetContent
              key={editingCreator ? editingCreator._id : "new"}
              workspaceId={activeWorkspaceId}
              creator={editingCreator}
              templates={creatorTemplates}
              currencyCode={currencyCode}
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
        title="Delete creator"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.displayName}"? Creators linked to deals cannot be deleted.`
            : "Are you sure you want to delete this creator?"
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
              enrichTarget
                ? { type: "creator", creator: enrichTarget }
                : null
            }
          />
          <DraftEmailDialog
            open={draftTarget !== null}
            onOpenChange={(open) => {
              if (!open) setDraftTarget(null);
            }}
            workspaceId={activeWorkspaceId}
            target={
              draftTarget ? { type: "creator", creator: draftTarget } : null
            }
          />
        </>
      ) : null}
    </div>
  );
}
