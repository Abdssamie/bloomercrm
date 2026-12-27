"use client";

import {
  useConvex,
  useConvexAuth,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import {
  CheckCircle2,
  Columns3,
  ExternalLink,
  FileText,
  GripVertical,
  Handshake,
  LayoutList,
  Loader2,
  Megaphone,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { type ChangeEvent, type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { DocumentPreviewDialog } from "@/components/crm/document-preview-dialog";
import {
  CrmEmptyState,
  WorkspaceAuthGate,
} from "@/components/crm/empty-state";
import { StatusBadge } from "@/components/crm/status-badge";
import { Frame, FramePanel } from "@/components/reui/frame";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  type KanbanMoveEvent,
  KanbanOverlay,
} from "@/components/reui/kanban";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  DEFAULT_INVOICE_TEMPLATE,
  type InvoiceRenderContext,
  renderInvoiceHtml,
} from "@/convex/lib/documentTemplates";
import type {
  DealWorkflowStatus,
  InvoiceStatus,
  ShortlistStatus,
} from "@/convex/lib/validators";
import {
  DEAL_WORKFLOW_STATUSES,
  formatDate,
  formatEnumLabel,
  formatMoney,
  getErrorMessage,
  INVOICE_STATUSES,
  optionalString,
  parseOptionalNumber,
  safeExternalUrl,
  SHORTLIST_STATUSES,
} from "@/lib/format";

const ALL_VALUE = "__all__";
const PAGE_SIZE = 25;

interface PreviewState {
  title: string;
  description: string;
  html: string;
  fileName: string;
}

interface CampaignOption {
  _id: Id<"campaigns">;
  brandId: Id<"brands">;
  title: string;
  currencyCode: string;
  status: string;
}

interface BrandOption {
  _id: Id<"brands">;
  name: string;
}

interface CreatorOption {
  _id: Id<"creators">;
  displayName: string;
  legalName?: string;
  typicalPayout?: number;
}

async function uploadToConvexStorage(
  uploadUrl: string,
  file: File,
): Promise<Id<"_storage">> {
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
    },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Upload failed (${response.status})`);
  }
  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("storageId" in payload) ||
    typeof (payload as { storageId: unknown }).storageId !== "string"
  ) {
    throw new Error("Upload response did not include a storageId");
  }
  return (payload as { storageId: Id<"_storage"> }).storageId;
}

function DealsLoadingSkeleton() {
  return (
    <div className="space-y-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="ml-auto h-9 w-28" />
      </div>
      <Card>
        <CardContent className="space-y-3 p-6">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

interface DealFormSheetContentProps {
  workspaceId: Id<"workspaces">;
  deal: Doc<"deals"> | null;
  campaigns: CampaignOption[];
  brandsById: Map<Id<"brands">, BrandOption>;
  creators: CreatorOption[];
  fallbackCurrency: string;
  onClose: () => void;
}

function DealFormSheetContent({
  workspaceId,
  deal,
  campaigns,
  brandsById,
  creators,
  fallbackCurrency,
  onClose,
}: DealFormSheetContentProps) {
  const isEditing = deal !== null;
  const createDeal = useMutation(api.deals.create);
  const updateDeal = useMutation(api.deals.update);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const attachInvoiceFile = useMutation(api.files.attachInvoiceFile);

  const dealDetail = useQuery(
    api.deals.get,
    deal ? { workspaceId, dealId: deal._id } : "skip",
  );

  const [campaignId, setCampaignId] = useState<string>(
    deal?.campaignId ?? campaigns[0]?._id ?? "",
  );
  const [creatorId, setCreatorId] = useState<string>(
    deal?.creatorId ?? creators[0]?._id ?? "",
  );
  const [name, setName] = useState<string>(deal?.name ?? "");
  const [hasCustomName, setHasCustomName] = useState<boolean>(isEditing);
  const [brandPrice, setBrandPrice] = useState<string>(
    deal?.brandPrice !== undefined ? String(deal.brandPrice) : "",
  );
  const [creatorPayout, setCreatorPayout] = useState<string>(() => {
    if (deal?.creatorPayout !== undefined) {
      return String(deal.creatorPayout);
    }
    const defaultCreator = creators[0];
    return defaultCreator?.typicalPayout !== undefined
      ? String(defaultCreator.typicalPayout)
      : "";
  });
  const [hasCustomPayout, setHasCustomPayout] = useState<boolean>(isEditing);
  const [activeTab, setActiveTab] = useState<
    "essentials" | "terms" | "invoicing"
  >("essentials");
  const [workflowStatus, setWorkflowStatus] = useState<DealWorkflowStatus>(
    deal?.workflowStatus ?? "drafting",
  );
  const [shortlistStatus, setShortlistStatus] = useState<ShortlistStatus>(
    deal?.shortlistStatus ?? "proposed",
  );
  const [invoiceNumber, setInvoiceNumber] = useState<string>(
    deal?.invoiceNumber ?? "",
  );
  const [invoiceStatus, setInvoiceStatus] = useState<InvoiceStatus>(
    deal?.invoiceStatus ?? "not_needed",
  );
  const [invoiceDueDate, setInvoiceDueDate] = useState<string>(
    deal?.invoiceDueDate ?? "",
  );
  const [invoicePaidAt, setInvoicePaidAt] = useState<string>(
    deal?.invoicePaidAt ?? "",
  );
  const [deliverablesSummary, setDeliverablesSummary] = useState<string>(
    deal?.deliverablesSummary ?? "",
  );
  const [timelines, setTimelines] = useState<string>(deal?.timelines ?? "");
  const [paymentTerms, setPaymentTerms] = useState<string>(
    deal?.paymentTerms ?? "",
  );
  const [usageRights, setUsageRights] = useState<string>(
    deal?.usageRights ?? "",
  );
  const [exclusivity, setExclusivity] = useState<string>(
    deal?.exclusivity ?? "",
  );
  const [revisionPolicy, setRevisionPolicy] = useState<string>(
    deal?.revisionPolicy ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [uploadingInvoice, setUploadingInvoice] = useState(false);

  const selectedCampaign = campaigns.find((item) => item._id === campaignId);
  const selectedCreator = creators.find((item) => item._id === creatorId);
  const currencyCode = selectedCampaign?.currencyCode ?? fallbackCurrency;
  const suggestedName =
    selectedCampaign && selectedCreator
      ? `${selectedCampaign.title} × ${selectedCreator.displayName}`
      : "";
  const effectiveName = isEditing || hasCustomName ? name : suggestedName;

  const parsedBrandPrice = parseOptionalNumber(brandPrice);
  const parsedCreatorPayout = parseOptionalNumber(creatorPayout);
  const estimatedMargin =
    parsedBrandPrice !== undefined || parsedCreatorPayout !== undefined
      ? (parsedBrandPrice ?? 0) - (parsedCreatorPayout ?? 0)
      : undefined;
  const estimatedMarginPercent =
    parsedBrandPrice !== undefined &&
    parsedBrandPrice > 0 &&
    estimatedMargin !== undefined
      ? (estimatedMargin / parsedBrandPrice) * 100
      : undefined;

  const canCreate = isEditing || (Boolean(campaignId) && Boolean(creatorId));
  const safeInvoiceUrl = safeExternalUrl(dealDetail?.invoiceUrl ?? undefined);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = effectiveName.trim();
    if (!trimmedName) {
      setActiveTab("essentials");
      toast.error("Deal name is required.");
      return;
    }
    if (!isEditing && !campaignId) {
      setActiveTab("essentials");
      toast.error("Select a campaign before creating a deal.");
      return;
    }
    if (!isEditing && !creatorId) {
      setActiveTab("essentials");
      toast.error("Select a creator before creating a deal.");
      return;
    }

    setSaving(true);
    try {
      if (deal) {
        const nextInvoiceNumber = optionalString(invoiceNumber);
        const nextInvoiceDueDate = optionalString(invoiceDueDate);
        const nextInvoicePaidAt = optionalString(invoicePaidAt);
        const nextDeliverables = optionalString(deliverablesSummary);
        const nextTimelines = optionalString(timelines);
        const nextPaymentTerms = optionalString(paymentTerms);
        const nextUsageRights = optionalString(usageRights);
        const nextExclusivity = optionalString(exclusivity);
        const nextRevisionPolicy = optionalString(revisionPolicy);

        type DealClearable =
          | "brandPrice"
          | "creatorPayout"
          | "invoiceNumber"
          | "invoiceDueDate"
          | "invoicePaidAt"
          | "deliverablesSummary"
          | "timelines"
          | "paymentTerms"
          | "usageRights"
          | "exclusivity"
          | "revisionPolicy";
        const clearFields: DealClearable[] = [];
        const checks: Array<[DealClearable, unknown, unknown]> = [
          ["brandPrice", deal.brandPrice, parsedBrandPrice],
          ["creatorPayout", deal.creatorPayout, parsedCreatorPayout],
          ["invoiceNumber", deal.invoiceNumber, nextInvoiceNumber],
          ["invoiceDueDate", deal.invoiceDueDate, nextInvoiceDueDate],
          ["invoicePaidAt", deal.invoicePaidAt, nextInvoicePaidAt],
          ["deliverablesSummary", deal.deliverablesSummary, nextDeliverables],
          ["timelines", deal.timelines, nextTimelines],
          ["paymentTerms", deal.paymentTerms, nextPaymentTerms],
          ["usageRights", deal.usageRights, nextUsageRights],
          ["exclusivity", deal.exclusivity, nextExclusivity],
          ["revisionPolicy", deal.revisionPolicy, nextRevisionPolicy],
        ];
        for (const [key, prevValue, nextValue] of checks) {
          if (prevValue !== undefined && nextValue === undefined) {
            clearFields.push(key);
          }
        }

        await updateDeal({
          workspaceId,
          dealId: deal._id,
          name: trimmedName,
          brandPrice: parsedBrandPrice,
          creatorPayout: parsedCreatorPayout,
          workflowStatus,
          shortlistStatus,
          invoiceNumber: nextInvoiceNumber,
          invoiceStatus,
          invoiceDueDate: nextInvoiceDueDate,
          invoicePaidAt: nextInvoicePaidAt,
          deliverablesSummary: nextDeliverables,
          timelines: nextTimelines,
          paymentTerms: nextPaymentTerms,
          usageRights: nextUsageRights,
          exclusivity: nextExclusivity,
          revisionPolicy: nextRevisionPolicy,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Deal updated.");
      } else {
        await createDeal({
          workspaceId,
          campaignId: campaignId as Id<"campaigns">,
          creatorId: creatorId as Id<"creators">,
          name: trimmedName,
          brandPrice: parsedBrandPrice,
          creatorPayout: parsedCreatorPayout,
          workflowStatus,
          shortlistStatus,
          invoiceNumber: optionalString(invoiceNumber),
          invoiceStatus,
          invoiceDueDate: optionalString(invoiceDueDate),
          deliverablesSummary: optionalString(deliverablesSummary),
          timelines: optionalString(timelines),
          paymentTerms: optionalString(paymentTerms),
          usageRights: optionalString(usageRights),
          exclusivity: optionalString(exclusivity),
          revisionPolicy: optionalString(revisionPolicy),
        });
        toast.success("Deal created.");
      }
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save deal."));
    } finally {
      setSaving(false);
    }
  };

  const handleInvoiceUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !deal) {
      return;
    }
    setUploadingInvoice(true);
    try {
      const uploadUrl = await generateUploadUrl({ workspaceId });
      const storageId = await uploadToConvexStorage(uploadUrl, file);
      await attachInvoiceFile({ workspaceId, dealId: deal._id, storageId });
      toast.success("Invoice file uploaded.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to upload invoice file."));
    } finally {
      setUploadingInvoice(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <SheetHeader className="border-b px-4 py-4">
        <SheetTitle>{isEditing ? "Edit deal" : "New deal"}</SheetTitle>
        <SheetDescription>
          {isEditing
            ? "Update pricing, workflow, terms, or invoice attachments."
            : "Link a campaign and creator, review live margin, and add terms or invoicing."}
        </SheetDescription>
      </SheetHeader>

      <Tabs
        value={activeTab}
        onValueChange={(value) =>
          setActiveTab(value as "essentials" | "terms" | "invoicing")
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="border-b px-4 py-2.5">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="essentials">Essentials</TabsTrigger>
            <TabsTrigger value="terms">Terms</TabsTrigger>
            <TabsTrigger value="invoicing">Invoicing</TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <TabsContent value="essentials" className="mt-0 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="deal-campaign">Campaign *</Label>
                {campaigns.length === 0 && !isEditing ? (
                  <p className="text-muted-foreground rounded-md border border-dashed p-2.5 text-xs">
                    No campaigns yet.{" "}
                    <Link
                      href="/campaigns"
                      className="text-foreground underline underline-offset-4"
                    >
                      Create a campaign
                    </Link>{" "}
                    first.
                  </p>
                ) : (
                  <Select
                    value={campaignId}
                    onValueChange={setCampaignId}
                    disabled={isEditing}
                  >
                    <SelectTrigger
                      id="deal-campaign"
                      className="w-full overflow-hidden [&>span]:truncate"
                    >
                      <SelectValue placeholder="Select campaign" />
                    </SelectTrigger>
                    <SelectContent>
                      {campaigns.map((campaign) => {
                        const brand = brandsById.get(campaign.brandId);
                        return (
                          <SelectItem key={campaign._id} value={campaign._id}>
                            {brand
                              ? `${campaign.title} (${brand.name})`
                              : campaign.title}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="deal-creator">Creator *</Label>
                {creators.length === 0 && !isEditing ? (
                  <p className="text-muted-foreground rounded-md border border-dashed p-2.5 text-xs">
                    No creators yet.{" "}
                    <Link
                      href="/creators"
                      className="text-foreground underline underline-offset-4"
                    >
                      Add a creator
                    </Link>{" "}
                    first.
                  </p>
                ) : (
                  <Select
                    value={creatorId}
                    onValueChange={(nextId) => {
                      setCreatorId(nextId);
                      if (!isEditing && (!hasCustomPayout || !creatorPayout.trim())) {
                        const chosen = creators.find(
                          (item) => item._id === nextId,
                        );
                        setCreatorPayout(
                          chosen?.typicalPayout !== undefined
                            ? String(chosen.typicalPayout)
                            : "",
                        );
                      }
                    }}
                    disabled={isEditing}
                  >
                    <SelectTrigger id="deal-creator" className="w-full">
                      <SelectValue placeholder="Select creator" />
                    </SelectTrigger>
                    <SelectContent>
                      {creators.map((creator) => (
                        <SelectItem key={creator._id} value={creator._id}>
                          {creator.displayName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="deal-name">Deal name *</Label>
                {!isEditing && hasCustomName && suggestedName ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      setHasCustomName(false);
                      setName("");
                    }}
                  >
                    Use suggested
                  </Button>
                ) : null}
              </div>
              <Input
                id="deal-name"
                value={effectiveName}
                onChange={(event) => {
                  setHasCustomName(true);
                  setName(event.target.value);
                }}
                placeholder={
                  suggestedName || "e.g. Autumn Launch Reel Package"
                }
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="deal-brand-price">
                  Brand price ({currencyCode})
                </Label>
                <Input
                  id="deal-brand-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={brandPrice}
                  onChange={(event) => setBrandPrice(event.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="deal-creator-payout">
                  Creator payout ({currencyCode})
                </Label>
                <Input
                  id="deal-creator-payout"
                  type="number"
                  step="0.01"
                  min="0"
                  value={creatorPayout}
                  onChange={(event) => {
                    setHasCustomPayout(true);
                    setCreatorPayout(event.target.value);
                  }}
                  placeholder="0.00"
                />
              </div>
            </div>

            <div className="bg-muted/50 flex items-center justify-between rounded-md border px-3 py-2.5 text-sm">
              <div>
                <p className="font-medium">Estimated agency margin</p>
                <p className="text-muted-foreground text-xs">
                  Calculated automatically from brand price and creator payout.
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="font-semibold">
                  {formatMoney(estimatedMargin, currencyCode)}
                </span>
                {estimatedMarginPercent !== undefined ? (
                  <span
                    className={
                      estimatedMarginPercent < 0
                        ? "text-destructive ml-1.5 text-xs font-medium"
                        : "text-muted-foreground ml-1.5 text-xs"
                    }
                  >
                    ({estimatedMarginPercent.toFixed(1)}%)
                  </span>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="deal-workflow-status">Workflow status</Label>
                <Select
                  value={workflowStatus}
                  onValueChange={(value) =>
                    setWorkflowStatus(value as DealWorkflowStatus)
                  }
                >
                  <SelectTrigger id="deal-workflow-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEAL_WORKFLOW_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {formatEnumLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="deal-shortlist-status">Shortlist status</Label>
                <Select
                  value={shortlistStatus}
                  onValueChange={(value) =>
                    setShortlistStatus(value as ShortlistStatus)
                  }
                >
                  <SelectTrigger id="deal-shortlist-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHORTLIST_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {formatEnumLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="terms" className="mt-0 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="deal-deliverables">Deliverables summary</Label>
              <Textarea
                id="deal-deliverables"
                rows={2}
                value={deliverablesSummary}
                onChange={(event) => setDeliverablesSummary(event.target.value)}
                placeholder="e.g. 1x Reel (60s), 3x Stories with link sticker"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deal-timelines">Timelines</Label>
              <Textarea
                id="deal-timelines"
                rows={2}
                value={timelines}
                onChange={(event) => setTimelines(event.target.value)}
                placeholder="Draft due, approval window, live date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deal-payment-terms">Payment terms</Label>
              <Input
                id="deal-payment-terms"
                value={paymentTerms}
                onChange={(event) => setPaymentTerms(event.target.value)}
                placeholder="e.g. Net 30 after live post"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deal-usage-rights">Usage rights</Label>
              <Textarea
                id="deal-usage-rights"
                rows={2}
                value={usageRights}
                onChange={(event) => setUsageRights(event.target.value)}
                placeholder="Whitelisting duration, paid social channels, regions"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="deal-exclusivity">Exclusivity</Label>
                <Textarea
                  id="deal-exclusivity"
                  rows={2}
                  value={exclusivity}
                  onChange={(event) => setExclusivity(event.target.value)}
                  placeholder="Category exclusivity window"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="deal-revision-policy">Revision policy</Label>
                <Textarea
                  id="deal-revision-policy"
                  rows={2}
                  value={revisionPolicy}
                  onChange={(event) => setRevisionPolicy(event.target.value)}
                  placeholder="Included rounds of revisions"
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="invoicing" className="mt-0 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="deal-invoice-number">Invoice number</Label>
                <Input
                  id="deal-invoice-number"
                  value={invoiceNumber}
                  onChange={(event) => setInvoiceNumber(event.target.value)}
                  placeholder="INV-2026-001"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="deal-invoice-status">Invoice status</Label>
                <Select
                  value={invoiceStatus}
                  onValueChange={(value) =>
                    setInvoiceStatus(value as InvoiceStatus)
                  }
                >
                  <SelectTrigger id="deal-invoice-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVOICE_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {formatEnumLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="deal-invoice-due-date">Invoice due date</Label>
                <Input
                  id="deal-invoice-due-date"
                  type="date"
                  value={invoiceDueDate}
                  onChange={(event) => setInvoiceDueDate(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="deal-invoice-paid-at">
                  Invoice paid date
                </Label>
                <Input
                  id="deal-invoice-paid-at"
                  type="date"
                  value={invoicePaidAt}
                  onChange={(event) => setInvoicePaidAt(event.target.value)}
                  disabled={!isEditing}
                />
                {!isEditing ? (
                  <p className="text-muted-foreground text-xs">
                    Recorded when editing or marking an invoice paid.
                  </p>
                ) : null}
              </div>
            </div>

            {deal ? (
              <div className="bg-muted/40 space-y-2 rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">Invoice file</p>
                    <p className="text-muted-foreground text-xs">
                      Uploading promotes not needed or draft invoices to
                      generated.
                    </p>
                  </div>
                  <Label
                    htmlFor="deal-invoice-upload"
                    className="inline-flex cursor-pointer items-center"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      asChild
                      disabled={uploadingInvoice}
                    >
                      <span>
                        {uploadingInvoice ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Upload className="size-4" />
                        )}
                        {uploadingInvoice ? "Uploading..." : "Upload invoice"}
                      </span>
                    </Button>
                  </Label>
                  <input
                    id="deal-invoice-upload"
                    type="file"
                    className="sr-only"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.html,application/pdf,image/*,text/html"
                    onChange={handleInvoiceUpload}
                    disabled={uploadingInvoice}
                  />
                </div>
                {safeInvoiceUrl ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <a
                      href={safeInvoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary inline-flex items-center gap-1 hover:underline"
                    >
                      <ExternalLink className="size-3.5" />
                      View uploaded invoice
                    </a>
                    {dealDetail?.deal.invoiceGeneratedAt ? (
                      <span className="text-muted-foreground">
                        Uploaded {formatDate(dealDetail.deal.invoiceGeneratedAt)}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    No invoice file attached yet.
                  </p>
                )}
              </div>
            ) : null}
          </TabsContent>
        </div>
      </Tabs>

      <SheetFooter className="flex-row justify-end gap-2 border-t px-4 py-3">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || !canCreate}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Saving...
            </>
          ) : isEditing ? (
            "Save changes"
          ) : (
            "Create deal"
          )}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function DealsView() {
  const convex = useConvex();
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const {
    activeWorkspace,
    activeWorkspaceId,
    isLoading: isWorkspaceLoading,
  } = useWorkspace();

  const [workflowFilter, setWorkflowFilter] = useState<string>(ALL_VALUE);
  const [invoiceFilter, setInvoiceFilter] = useState<string>(ALL_VALUE);
  const [campaignFilter, setCampaignFilter] = useState<string>(ALL_VALUE);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [pendingWorkflowOverrides, setPendingWorkflowOverrides] = useState<
    Record<string, DealWorkflowStatus>
  >({});

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Doc<"deals"> | null>(null);
  const [sheetKey, setSheetKey] = useState(0);

  const [deletingDeal, setDeletingDeal] = useState<Doc<"deals"> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [updatingWorkflowId, setUpdatingWorkflowId] =
    useState<Id<"deals"> | null>(null);
  const [updatingInvoiceId, setUpdatingInvoiceId] =
    useState<Id<"deals"> | null>(null);
  const [previewingId, setPreviewingId] = useState<Id<"deals"> | null>(null);
  const [previewState, setPreviewState] = useState<PreviewState | null>(null);

  const workspaceId = isAuthenticated ? activeWorkspaceId : null;
  const fallbackCurrency = activeWorkspace?.currencyCode ?? "EUR";

  // convex/deals.ts uses a single index (campaignId > workflowStatus > invoiceStatus).
  const queryArgs = useMemo(() => {
    if (!workspaceId) {
      return "skip" as const;
    }
    if (campaignFilter !== ALL_VALUE) {
      return { workspaceId, campaignId: campaignFilter as Id<"campaigns"> };
    }
    if (workflowFilter !== ALL_VALUE) {
      return {
        workspaceId,
        workflowStatus: workflowFilter as DealWorkflowStatus,
      };
    }
    if (invoiceFilter !== ALL_VALUE) {
      return { workspaceId, invoiceStatus: invoiceFilter as InvoiceStatus };
    }
    return { workspaceId };
  }, [workspaceId, campaignFilter, workflowFilter, invoiceFilter]);

  const { results, status, loadMore } = usePaginatedQuery(
    api.deals.list,
    queryArgs,
    { initialNumItems: PAGE_SIZE },
  );

  const options = useQuery(
    api.workspaceData.getOptions,
    workspaceId ? { workspaceId } : "skip",
  );
  const activeInvoiceTemplate = useQuery(
    api.pdfTemplates.getActiveByKind,
    workspaceId ? { workspaceId, kind: "invoice" } : "skip",
  );

  const updateWorkflowStatus = useMutation(api.deals.updateWorkflowStatus);
  const updateInvoiceStatus = useMutation(api.deals.updateInvoiceStatus);
  const removeDeal = useMutation(api.deals.remove);

  const campaigns = useMemo(() => options?.campaigns ?? [], [options]);
  const brands = useMemo(() => options?.brands ?? [], [options]);
  const creators = useMemo(() => options?.creators ?? [], [options]);

  const campaignsById = useMemo(
    () => new Map(campaigns.map((item) => [item._id, item])),
    [campaigns],
  );
  const brandsById = useMemo(
    () => new Map(brands.map((item) => [item._id, item])),
    [brands],
  );
  const creatorsById = useMemo(
    () => new Map(creators.map((item) => [item._id, item])),
    [creators],
  );

  const hasSecondaryFilter =
    (campaignFilter !== ALL_VALUE &&
      (workflowFilter !== ALL_VALUE || invoiceFilter !== ALL_VALUE)) ||
    (workflowFilter !== ALL_VALUE && invoiceFilter !== ALL_VALUE);

  const filteredDeals = useMemo(() => {
    return results.filter((deal) => {
      if (campaignFilter !== ALL_VALUE && deal.campaignId !== campaignFilter) {
        return false;
      }
      if (
        workflowFilter !== ALL_VALUE &&
        deal.workflowStatus !== workflowFilter
      ) {
        return false;
      }
      if (invoiceFilter !== ALL_VALUE && deal.invoiceStatus !== invoiceFilter) {
        return false;
      }
      return true;
    });
  }, [results, campaignFilter, workflowFilter, invoiceFilter]);

  const hasAnyFilter =
    workflowFilter !== ALL_VALUE ||
    invoiceFilter !== ALL_VALUE ||
    campaignFilter !== ALL_VALUE;

  const dealsById = useMemo(
    () => new Map(filteredDeals.map((deal) => [deal._id as string, deal])),
    [filteredDeals],
  );

  const kanbanColumns = useMemo(() => {
    const grouped: Record<string, Doc<"deals">[]> = {};
    for (const statusKey of DEAL_WORKFLOW_STATUSES) {
      grouped[statusKey] = [];
    }
    for (const deal of filteredDeals) {
      const effectiveStatus =
        pendingWorkflowOverrides[deal._id] ?? deal.workflowStatus;
      if (grouped[effectiveStatus]) {
        grouped[effectiveStatus].push(deal);
      }
    }
    return grouped;
  }, [filteredDeals, pendingWorkflowOverrides]);

  const handleKanbanMove = async (move: KanbanMoveEvent) => {
    if (!workspaceId) return;
    if (move.activeContainer === move.overContainer) {
      return;
    }
    const dealId = String(move.event.active.id) as Id<"deals">;
    const nextStatus = move.overContainer as DealWorkflowStatus;
    if (!DEAL_WORKFLOW_STATUSES.includes(nextStatus)) {
      return;
    }

    setPendingWorkflowOverrides((prev) => ({
      ...prev,
      [dealId]: nextStatus,
    }));

    try {
      await updateWorkflowStatus({
        workspaceId,
        dealId,
        workflowStatus: nextStatus,
      });
      toast.success(`Moved deal to ${formatEnumLabel(nextStatus)}.`);
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          "Could not move deal. Reverted to previous column.",
        ),
      );
    } finally {
      setPendingWorkflowOverrides((prev) => {
        const next = { ...prev };
        delete next[dealId];
        return next;
      });
    }
  };

  const openCreateSheet = () => {
    setEditingDeal(null);
    setSheetKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const openEditSheet = (deal: Doc<"deals">) => {
    setEditingDeal(deal);
    setSheetKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const handleWorkflowChange = async (
    dealId: Id<"deals">,
    nextStatus: DealWorkflowStatus,
  ) => {
    if (!workspaceId) return;
    setUpdatingWorkflowId(dealId);
    try {
      await updateWorkflowStatus({
        workspaceId,
        dealId,
        workflowStatus: nextStatus,
      });
      toast.success(`Workflow updated to ${formatEnumLabel(nextStatus)}.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update workflow status."));
    } finally {
      setUpdatingWorkflowId(null);
    }
  };

  const handleMarkInvoicePaid = async (dealId: Id<"deals">) => {
    if (!workspaceId) return;
    setUpdatingInvoiceId(dealId);
    try {
      await updateInvoiceStatus({
        workspaceId,
        dealId,
        invoiceStatus: "paid",
      });
      toast.success("Invoice marked as paid.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to mark invoice as paid."));
    } finally {
      setUpdatingInvoiceId(null);
    }
  };

  const handlePreviewInvoice = async (deal: Doc<"deals">) => {
    if (!workspaceId) return;
    setPreviewingId(deal._id);
    try {
      const detail = await convex.query(api.deals.get, {
        workspaceId,
        dealId: deal._id,
      });
      const context: InvoiceRenderContext = {
        deal: {
          id: detail.deal._id,
          name: detail.deal.name,
          brandPrice: detail.deal.brandPrice,
          creatorPayout: detail.deal.creatorPayout,
          agencyMargin: detail.deal.agencyMargin,
          invoiceNumber: detail.deal.invoiceNumber,
          invoiceDueDate: detail.deal.invoiceDueDate,
          paymentTerms: detail.deal.paymentTerms,
        },
        campaign: detail.campaign
          ? {
              title: detail.campaign.title,
              currencyCode: detail.campaign.currencyCode,
            }
          : null,
        brand: detail.brand
          ? {
              name: detail.brand.name,
              contactName: detail.brand.contactName,
              contactEmail: detail.brand.contactEmail,
            }
          : null,
        creator: detail.creator
          ? {
              displayName: detail.creator.displayName,
              legalName: detail.creator.legalName,
            }
          : null,
        fallbackCurrency,
      };

      let html: string;
      let usedFallback = false;
      try {
        html = renderInvoiceHtml(context, activeInvoiceTemplate);
      } catch (templateError) {
        toast.error(
          getErrorMessage(
            templateError,
            "Active invoice template has invalid placeholders. Previewing default template.",
          ),
        );
        html = renderInvoiceHtml(context, DEFAULT_INVOICE_TEMPLATE);
        usedFallback = true;
      }

      const invoiceLabel =
        detail.deal.invoiceNumber?.trim() ||
        `INV-${detail.deal._id.slice(-8).toUpperCase()}`;

      setPreviewState({
        title: `Invoice — ${detail.deal.name}`,
        description: usedFallback
          ? "Previewed with the built-in default template because the active custom template failed validation."
          : activeInvoiceTemplate
            ? `Rendered with "${activeInvoiceTemplate.name}" template.`
            : "Rendered with the built-in default invoice template.",
        html,
        fileName: `${invoiceLabel}-${detail.deal.name}.html`,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to generate invoice preview."));
    } finally {
      setPreviewingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!workspaceId || !deletingDeal) return;
    setDeleting(true);
    try {
      await removeDeal({ workspaceId, dealId: deletingDeal._id });
      toast.success("Deal deleted.");
      setDeletingDeal(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete deal."));
    } finally {
      setDeleting(false);
    }
  };

  if (!isAuthLoading && !isAuthenticated) {
    return (
      <WorkspaceAuthGate
        returnTo="/deals"
        description="Sign in to manage deals, margins, and invoices."
      />
    );
  }

  if (isAuthLoading || isWorkspaceLoading || !workspaceId) {
    return <DealsLoadingSkeleton />;
  }

  return (
    <div className="space-y-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={workflowFilter} onValueChange={setWorkflowFilter}>
          <SelectTrigger className="w-[180px]" aria-label="Filter by workflow">
            <SelectValue placeholder="All workflows" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All workflows</SelectItem>
            {DEAL_WORKFLOW_STATUSES.map((item) => (
              <SelectItem key={item} value={item}>
                {formatEnumLabel(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={invoiceFilter} onValueChange={setInvoiceFilter}>
          <SelectTrigger className="w-[180px]" aria-label="Filter by invoice">
            <SelectValue placeholder="All invoices" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All invoices</SelectItem>
            {INVOICE_STATUSES.map((item) => (
              <SelectItem key={item} value={item}>
                {formatEnumLabel(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={campaignFilter} onValueChange={setCampaignFilter}>
          <SelectTrigger className="w-[220px]" aria-label="Filter by campaign">
            <SelectValue placeholder="All campaigns" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All campaigns</SelectItem>
            {campaigns.map((campaign) => (
              <SelectItem key={campaign._id} value={campaign._id}>
                {campaign.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasAnyFilter ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setWorkflowFilter(ALL_VALUE);
              setInvoiceFilter(ALL_VALUE);
              setCampaignFilter(ALL_VALUE);
            }}
          >
            <X className="size-4" />
            Clear
          </Button>
        ) : null}

        <div className="ml-auto flex items-center gap-2">
          <ToggleGroup
            type="single"
            value={viewMode}
            onValueChange={(value) => {
              if (value === "list" || value === "kanban") {
                setViewMode(value);
              }
            }}
            variant="outline"
            size="sm"
            aria-label="Deals view mode"
          >
            <ToggleGroupItem value="list" aria-label="List view">
              <LayoutList className="size-4" />
              <span className="hidden sm:inline">List</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="kanban" aria-label="Kanban view">
              <Columns3 className="size-4" />
              <span className="hidden sm:inline">Kanban</span>
            </ToggleGroupItem>
          </ToggleGroup>

          <Button onClick={openCreateSheet}>
            <Plus className="size-4" />
            New deal
          </Button>
        </div>
      </div>

      {hasSecondaryFilter && status === "CanLoadMore" ? (
        <p className="text-muted-foreground text-xs">
          Combining filters queries by the highest-priority index (campaign,
          then workflow, then invoice) and applies additional filters to loaded
          rows. Load more to check remaining deals.
        </p>
      ) : null}

      {status === "LoadingFirstPage" ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      ) : filteredDeals.length === 0 ? (
        <CrmEmptyState
          icon={Handshake}
          title={hasAnyFilter ? "No matching deals" : "No deals yet"}
          description={
            hasAnyFilter
              ? "Try adjusting your filters or load more deals if additional filters are combined."
              : "Create a deal to track creator pricing, automatic agency margins, workflow, and invoices."
          }
          action={
            hasAnyFilter ? (
              <Button
                variant="outline"
                onClick={() => {
                  setWorkflowFilter(ALL_VALUE);
                  setInvoiceFilter(ALL_VALUE);
                  setCampaignFilter(ALL_VALUE);
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button onClick={openCreateSheet}>
                <Plus className="size-4" />
                New deal
              </Button>
            )
          }
        />
      ) : viewMode === "kanban" ? (
        <TooltipProvider>
          <Kanban
            value={kanbanColumns}
            onValueChange={() => {}}
            onMove={(move) => void handleKanbanMove(move)}
            getItemValue={(deal) => deal._id}
          >
            <div className="overflow-x-auto pb-3">
              <KanbanBoard className="flex auto-rows-auto flex-nowrap items-start gap-3 sm:grid-cols-none">
                {DEAL_WORKFLOW_STATUSES.map((columnStatus) => {
                  const items = kanbanColumns[columnStatus] ?? [];
                  const columnTotal = items.reduce(
                    (sum, item) => sum + (item.brandPrice ?? 0),
                    0,
                  );

                  return (
                    <KanbanColumn
                      key={columnStatus}
                      value={columnStatus}
                      sortable={false}
                      className="w-[256px] shrink-0"
                    >
                      <Frame spacing="xs" className="min-h-[260px]">
                        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold">
                              {formatEnumLabel(columnStatus)}
                            </span>
                            <Badge
                              variant="secondary"
                              className="h-5 px-1.5 font-mono text-[11px] tabular-nums"
                            >
                              {items.length}
                            </Badge>
                          </div>
                          {columnTotal > 0 ? (
                            <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                              {formatMoney(columnTotal, fallbackCurrency)}
                            </span>
                          ) : null}
                        </div>

                        <KanbanColumnContent
                          value={columnStatus}
                          className="min-h-[180px] gap-2"
                        >
                          {items.length === 0 ? (
                            <div className="text-muted-foreground flex h-24 items-center justify-center rounded-md border border-dashed text-xs">
                              Drop deals here
                            </div>
                          ) : (
                            items.map((deal) => {
                              const campaign = campaignsById.get(
                                deal.campaignId,
                              );
                              const creator = creatorsById.get(deal.creatorId);
                              const currency =
                                campaign?.currencyCode ?? fallbackCurrency;

                              return (
                                <KanbanItem key={deal._id} value={deal._id}>
                                  <FramePanel className="space-y-2.5 p-3">
                                    <div className="flex items-start justify-between gap-1.5">
                                      <KanbanItemHandle className="text-muted-foreground hover:text-foreground -ml-1 flex items-start gap-1">
                                        <GripVertical className="mt-0.5 size-3.5 shrink-0" />
                                        <span className="text-foreground line-clamp-2 text-left text-xs font-semibold leading-snug">
                                          {deal.name}
                                        </span>
                                      </KanbanItemHandle>
                                      <div
                                        className="flex shrink-0 items-center gap-0.5"
                                        onPointerDown={(event) =>
                                          event.stopPropagation()
                                        }
                                      >
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          className="size-6"
                                          onClick={() => openEditSheet(deal)}
                                          aria-label={`Edit ${deal.name}`}
                                        >
                                          <Pencil className="size-3" />
                                        </Button>
                                      </div>
                                    </div>

                                    <div className="text-muted-foreground space-y-1 text-[11px]">
                                      <div className="flex items-center gap-1.5">
                                        <User className="size-3 shrink-0" />
                                        <span className="truncate">
                                          {creator?.displayName ?? "—"}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <Megaphone className="size-3 shrink-0" />
                                        {campaign ? (
                                          <Link
                                            href={`/campaigns/${campaign._id}`}
                                            onPointerDown={(event) =>
                                              event.stopPropagation()
                                            }
                                            className="hover:text-foreground truncate underline-offset-2 hover:underline"
                                          >
                                            {campaign.title}
                                          </Link>
                                        ) : (
                                          <span>—</span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="bg-muted/40 flex items-center justify-between rounded border px-2 py-1.5 font-mono text-[11px] tabular-nums">
                                      <div>
                                        <div className="text-muted-foreground text-[10px]">
                                          Brand
                                        </div>
                                        <div className="font-semibold">
                                          {formatMoney(deal.brandPrice, currency)}
                                        </div>
                                      </div>
                                      <div className="text-right">
                                        <div className="text-muted-foreground text-[10px]">
                                          Margin
                                        </div>
                                        <div className="font-semibold">
                                          {formatMoney(
                                            deal.agencyMargin,
                                            currency,
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <StatusBadge
                                          value={deal.shortlistStatus}
                                        />
                                        <StatusBadge
                                          value={deal.invoiceStatus}
                                        />
                                      </div>
                                      {deal.brandFeedback ? (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span className="text-muted-foreground inline-flex items-center">
                                              <MessageSquare className="size-3.5" />
                                            </span>
                                          </TooltipTrigger>
                                          <TooltipContent className="max-w-xs">
                                            Brand feedback: {deal.brandFeedback}
                                          </TooltipContent>
                                        </Tooltip>
                                      ) : null}
                                    </div>
                                  </FramePanel>
                                </KanbanItem>
                              );
                            })
                          )}
                        </KanbanColumnContent>
                      </Frame>
                    </KanbanColumn>
                  );
                })}
              </KanbanBoard>
            </div>

            <KanbanOverlay>
              {({ value }) => {
                const deal = dealsById.get(String(value));
                if (!deal) return null;
                const campaign = campaignsById.get(deal.campaignId);
                const creator = creatorsById.get(deal.creatorId);
                const currency = campaign?.currencyCode ?? fallbackCurrency;
                return (
                  <Frame spacing="xs" className="w-[272px] shadow-xl">
                    <FramePanel className="space-y-2 p-3">
                      <div className="text-xs font-semibold">{deal.name}</div>
                      <div className="text-muted-foreground text-[11px]">
                        {creator?.displayName ?? "—"} ·{" "}
                        {campaign?.title ?? "—"}
                      </div>
                      <div className="font-mono text-xs font-medium tabular-nums">
                        {formatMoney(deal.brandPrice, currency)}
                      </div>
                    </FramePanel>
                  </Frame>
                );
              }}
            </KanbanOverlay>
          </Kanban>
        </TooltipProvider>
      ) : (
        <Card className="overflow-hidden py-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Deal</TableHead>
                  <TableHead>Campaign / Brand</TableHead>
                  <TableHead>Creator</TableHead>
                  <TableHead>Workflow</TableHead>
                  <TableHead className="hidden xl:table-cell">Shortlist</TableHead>
                  <TableHead className="text-right">
                    Price / Margin
                  </TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead className="w-[88px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDeals.map((deal) => {
                  const campaign = campaignsById.get(deal.campaignId);
                  const brand = campaign
                    ? brandsById.get(campaign.brandId)
                    : undefined;
                  const creator = creatorsById.get(deal.creatorId);
                  const currency = campaign?.currencyCode ?? fallbackCurrency;
                  const canMarkPaid =
                    deal.invoiceStatus !== "paid" &&
                    deal.invoiceStatus !== "cancelled" &&
                    deal.invoiceStatus !== "not_needed";

                  return (
                    <TableRow key={deal._id}>
                      <TableCell className="max-w-[190px] align-top">
                        <div className="truncate font-medium" title={deal.name}>
                          {deal.name}
                        </div>
                        {deal.deliverablesSummary ? (
                          <div className="text-muted-foreground line-clamp-1 text-xs">
                            {deal.deliverablesSummary}
                          </div>
                        ) : null}
                      </TableCell>

                      <TableCell className="max-w-[170px] align-top">
                        <div className="truncate text-sm font-medium">
                          {campaign ? (
                            <Link
                              href={`/campaigns/${campaign._id}`}
                              className="underline-offset-4 hover:underline"
                              title={campaign.title}
                            >
                              {campaign.title}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </div>
                        <div className="text-muted-foreground truncate text-xs">
                          {brand?.name ?? "—"}
                        </div>
                      </TableCell>

                      <TableCell className="max-w-[130px] truncate align-top text-sm">
                        {creator?.displayName ?? "—"}
                      </TableCell>

                      <TableCell className="w-[148px] align-top">
                        <Select
                          value={deal.workflowStatus}
                          onValueChange={(value) =>
                            void handleWorkflowChange(
                              deal._id,
                              value as DealWorkflowStatus,
                            )
                          }
                          disabled={updatingWorkflowId === deal._id}
                        >
                          <SelectTrigger
                            className="h-8 w-[140px] text-xs"
                            aria-label={`Workflow status for ${deal.name}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DEAL_WORKFLOW_STATUSES.map((item) => (
                              <SelectItem key={item} value={item}>
                                {formatEnumLabel(item)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>

                      <TableCell className="hidden align-top whitespace-nowrap xl:table-cell">
                        <StatusBadge value={deal.shortlistStatus} />
                      </TableCell>

                      <TableCell className="text-right align-top whitespace-nowrap tabular-nums">
                        <div className="text-sm font-medium">
                          {formatMoney(deal.brandPrice, currency)}
                        </div>
                        <div className="text-muted-foreground text-xs">
                          Payout: {formatMoney(deal.creatorPayout, currency)}
                        </div>
                        <div className="text-xs font-medium">
                          Margin: {formatMoney(deal.agencyMargin, currency)}
                        </div>
                      </TableCell>

                      <TableCell className="align-top whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge value={deal.invoiceStatus} />
                            {canMarkPaid ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-1.5 text-xs"
                                disabled={updatingInvoiceId === deal._id}
                                onClick={() =>
                                  void handleMarkInvoicePaid(deal._id)
                                }
                                title="Mark invoice as paid"
                              >
                                {updatingInvoiceId === deal._id ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="size-3" />
                                )}
                                Mark paid
                              </Button>
                            ) : null}
                          </div>
                          {deal.invoiceNumber ? (
                            <span className="text-muted-foreground font-mono text-xs">
                              {deal.invoiceNumber}
                            </span>
                          ) : null}
                          {deal.invoiceDueDate ? (
                            <span className="text-muted-foreground text-xs">
                              Due {formatDate(deal.invoiceDueDate)}
                            </span>
                          ) : null}
                          {deal.invoicePaidAt ? (
                            <span className="text-muted-foreground text-xs">
                              Paid {formatDate(deal.invoicePaidAt)}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>

                      <TableCell className="align-top text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => openEditSheet(deal)}
                            title="Edit deal"
                            aria-label={`Edit ${deal.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label={`More actions for ${deal.name}`}
                              >
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                disabled={previewingId === deal._id}
                                onSelect={() => void handlePreviewInvoice(deal)}
                              >
                                <FileText className="size-4" />
                                Preview invoice
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => setDeletingDeal(deal)}
                              >
                                <Trash2 className="size-4" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {status === "CanLoadMore" || status === "LoadingMore" ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => loadMore(PAGE_SIZE)}
            disabled={status === "LoadingMore"}
          >
            {status === "LoadingMore" ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Loading...
              </>
            ) : (
              "Load more"
            )}
          </Button>
        </div>
      ) : null}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <DealFormSheetContent
            key={sheetKey}
            workspaceId={workspaceId}
            deal={editingDeal}
            campaigns={campaigns}
            brandsById={brandsById}
            creators={creators}
            fallbackCurrency={fallbackCurrency}
            onClose={() => setSheetOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={deletingDeal !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingDeal(null);
        }}
        title="Delete deal?"
        description={
          deletingDeal
            ? `Delete "${deletingDeal.name}"? All linked contracts will also be deleted, and associated tasks will be unlinked from this deal. This action cannot be undone.`
            : ""
        }
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
      />

      <DocumentPreviewDialog
        open={previewState !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewState(null);
        }}
        title={previewState?.title ?? "Invoice preview"}
        description={previewState?.description}
        html={previewState?.html ?? ""}
        fileName={previewState?.fileName ?? "invoice.html"}
      />
    </div>
  );
}
