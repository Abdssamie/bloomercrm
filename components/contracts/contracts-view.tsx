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
  ExternalLink,
  FileSignature,
  FileText,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Trash2,
  Upload,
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
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  type ContractRenderContext,
  renderContractHtml,
} from "@/convex/lib/documentTemplates";
import type {
  ContractSignerType,
  ContractStatus,
  ContractType,
} from "@/convex/lib/validators";
import {
  CONTRACT_SIGNER_TYPES,
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  optionalString,
  safeExternalUrl,
} from "@/lib/format";

const ALL_VALUE = "__all__";
const PAGE_SIZE = 25;

interface PreviewState {
  title: string;
  description: string;
  html: string;
  fileName: string;
}

interface DealOption {
  _id: Id<"deals">;
  campaignId: Id<"campaigns">;
  creatorId: Id<"creators">;
  name: string;
}

interface CampaignOption {
  _id: Id<"campaigns">;
  brandId: Id<"brands">;
  title: string;
  currencyCode: string;
}

interface BrandOption {
  _id: Id<"brands">;
  name: string;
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

function ContractsLoadingSkeleton() {
  return (
    <div className="space-y-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-52" />
        <Skeleton className="ml-auto h-9 w-32" />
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

interface ContractFormSheetContentProps {
  workspaceId: Id<"workspaces">;
  contract: Doc<"contracts"> | null;
  deals: DealOption[];
  campaignsById: Map<Id<"campaigns">, CampaignOption>;
  brandsById: Map<Id<"brands">, BrandOption>;
  onClose: () => void;
}

function ContractFormSheetContent({
  workspaceId,
  contract,
  deals,
  campaignsById,
  brandsById,
  onClose,
}: ContractFormSheetContentProps) {
  const isEditing = contract !== null;
  const createContract = useMutation(api.contracts.create);
  const updateContract = useMutation(api.contracts.update);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const attachContractFile = useMutation(api.files.attachContractFile);

  const contractDetail = useQuery(
    api.contracts.get,
    contract ? { workspaceId, contractId: contract._id } : "skip",
  );

  const [dealId, setDealId] = useState<string>(
    contract?.dealId ?? deals[0]?._id ?? "",
  );
  const [title, setTitle] = useState<string>(contract?.title ?? "");
  const [contractType, setContractType] = useState<ContractType>(
    contract?.contractType ?? "light_agreement",
  );
  const [signerType, setSignerType] = useState<ContractSignerType>(
    contract?.signerType ?? "creator",
  );
  const [signerName, setSignerName] = useState<string>(
    contract?.signerName ?? "",
  );
  const [signerEmail, setSignerEmail] = useState<string>(
    contract?.signerEmail ?? "",
  );
  const [version, setVersion] = useState<string>(contract?.version ?? "1.0");
  const [notes, setNotes] = useState<string>(contract?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<
    "draft" | "signed" | null
  >(null);

  const safeDraftUrl = safeExternalUrl(contractDetail?.draftUrl ?? undefined);
  const safeSignedUrl = safeExternalUrl(contractDetail?.signedUrl ?? undefined);
  const canCreate = isEditing || Boolean(dealId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error("Contract title is required.");
      return;
    }
    if (!isEditing && !dealId) {
      toast.error("Select a deal before creating a contract.");
      return;
    }

    setSaving(true);
    try {
      if (contract) {
        const nextSignerName = optionalString(signerName);
        const nextSignerEmail = optionalString(signerEmail);
        const nextVersion = optionalString(version);
        const nextNotes = optionalString(notes);

        type ContractClearable =
          | "signerName"
          | "signerEmail"
          | "version"
          | "notes";
        const clearFields: ContractClearable[] = [];
        const checks: Array<[ContractClearable, unknown, unknown]> = [
          ["signerName", contract.signerName, nextSignerName],
          ["signerEmail", contract.signerEmail, nextSignerEmail],
          ["version", contract.version, nextVersion],
          ["notes", contract.notes, nextNotes],
        ];
        for (const [key, prevValue, nextValue] of checks) {
          if (prevValue !== undefined && nextValue === undefined) {
            clearFields.push(key);
          }
        }

        await updateContract({
          workspaceId,
          contractId: contract._id,
          title: trimmedTitle,
          contractType,
          signerType,
          signerName: nextSignerName,
          signerEmail: nextSignerEmail,
          version: nextVersion,
          notes: nextNotes,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Contract updated.");
      } else {
        await createContract({
          workspaceId,
          dealId: dealId as Id<"deals">,
          title: trimmedTitle,
          contractType,
          signerType,
          signerName: optionalString(signerName),
          signerEmail: optionalString(signerEmail),
          version: optionalString(version),
          notes: optionalString(notes),
        });
        toast.success("Contract created.");
      }
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save contract."));
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (
    kind: "draft" | "signed",
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !contract) {
      return;
    }
    setUploadingKind(kind);
    try {
      const uploadUrl = await generateUploadUrl({ workspaceId });
      const storageId = await uploadToConvexStorage(uploadUrl, file);
      await attachContractFile({
        workspaceId,
        contractId: contract._id,
        storageId,
        kind,
      });
      toast.success(
        kind === "signed"
          ? "Signed contract uploaded and parent deal updated to contract signed."
          : "Draft contract uploaded.",
      );
    } catch (error) {
      toast.error(
        getErrorMessage(error, `Failed to upload ${kind} contract file.`),
      );
    } finally {
      setUploadingKind(null);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
      <SheetHeader className="border-b">
        <SheetTitle>
          {isEditing ? "Edit contract" : "New contract"}
        </SheetTitle>
        <SheetDescription>
          {isEditing
            ? "Update agreement details or upload draft and signed copies."
            : "Create a draft agreement linked to a deal."}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <div className="space-y-1.5">
          <Label htmlFor="contract-deal">Deal *</Label>
          {deals.length === 0 && !isEditing ? (
            <p className="text-muted-foreground rounded-md border border-dashed p-2.5 text-xs">
              No deals yet.{" "}
              <Link
                href="/deals"
                className="text-foreground underline underline-offset-4"
              >
                Create a deal
              </Link>{" "}
              first.
            </p>
          ) : (
            <Select
              value={dealId}
              onValueChange={setDealId}
              disabled={isEditing}
            >
              <SelectTrigger id="contract-deal" className="w-full">
                <SelectValue placeholder="Select deal" />
              </SelectTrigger>
              <SelectContent>
                {deals.map((deal) => {
                  const campaign = campaignsById.get(deal.campaignId);
                  const brand = campaign
                    ? brandsById.get(campaign.brandId)
                    : undefined;
                  return (
                    <SelectItem key={deal._id} value={deal._id}>
                      {brand ? `${deal.name} (${brand.name})` : deal.name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contract-title">Title *</Label>
          <Input
            id="contract-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Creator Campaign Agreement"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="contract-type">Contract type</Label>
            <Select
              value={contractType}
              onValueChange={(value) => setContractType(value as ContractType)}
            >
              <SelectTrigger id="contract-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTRACT_TYPES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contract-version-field">Version</Label>
            <Input
              id="contract-version-field"
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              placeholder="1.0"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="contract-signer-type">Signer type</Label>
            <Select
              value={signerType}
              onValueChange={(value) =>
                setSignerType(value as ContractSignerType)
              }
            >
              <SelectTrigger id="contract-signer-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTRACT_SIGNER_TYPES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isEditing ? (
            <div className="space-y-1.5">
              <Label>Current status</Label>
              <div className="flex h-9 items-center">
                <StatusBadge value={contract.status} />
              </div>
              <p className="text-muted-foreground text-xs">
                Use Mark sent, Mark signed, Decline, or Void in the table to
                change status safely.
              </p>
            </div>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="contract-signer-name">Signer name</Label>
            <Input
              id="contract-signer-name"
              value={signerName}
              onChange={(event) => setSignerName(event.target.value)}
              placeholder="Full legal name"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contract-signer-email">Signer email</Label>
            <Input
              id="contract-signer-email"
              type="email"
              value={signerEmail}
              onChange={(event) => setSignerEmail(event.target.value)}
              placeholder="signer@example.com"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contract-notes">Notes</Label>
          <Textarea
            id="contract-notes"
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Redlines, legal review notes, or special conditions"
          />
        </div>

        {contract ? (
          <div className="space-y-3 border-t pt-4">
            <div>
              <h3 className="text-sm font-medium">Contract files</h3>
              <p className="text-muted-foreground text-xs">
                Uploading a signed copy also marks this contract signed and
                updates the parent deal workflow to contract signed.
              </p>
            </div>

            <div className="bg-muted/40 space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Draft copy</p>
                <Label
                  htmlFor="contract-draft-upload"
                  className="inline-flex cursor-pointer items-center"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    asChild
                    disabled={uploadingKind !== null}
                  >
                    <span>
                      {uploadingKind === "draft" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Upload className="size-4" />
                      )}
                      {uploadingKind === "draft"
                        ? "Uploading..."
                        : "Upload draft"}
                    </span>
                  </Button>
                </Label>
                <input
                  id="contract-draft-upload"
                  type="file"
                  className="sr-only"
                  accept=".pdf,.doc,.docx,.html,application/pdf,text/html"
                  onChange={(event) => void handleFileUpload("draft", event)}
                  disabled={uploadingKind !== null}
                />
              </div>
              {safeDraftUrl ? (
                <a
                  href={safeDraftUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary inline-flex items-center gap-1 text-xs hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  Open draft file
                </a>
              ) : (
                <p className="text-muted-foreground text-xs">
                  No draft file uploaded yet.
                </p>
              )}
            </div>

            <div className="bg-muted/40 space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Signed copy</p>
                <Label
                  htmlFor="contract-signed-upload"
                  className="inline-flex cursor-pointer items-center"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    asChild
                    disabled={uploadingKind !== null}
                  >
                    <span>
                      {uploadingKind === "signed" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Upload className="size-4" />
                      )}
                      {uploadingKind === "signed"
                        ? "Uploading..."
                        : "Upload signed"}
                    </span>
                  </Button>
                </Label>
                <input
                  id="contract-signed-upload"
                  type="file"
                  className="sr-only"
                  accept=".pdf,.doc,.docx,.html,application/pdf,text/html"
                  onChange={(event) => void handleFileUpload("signed", event)}
                  disabled={uploadingKind !== null}
                />
              </div>
              {safeSignedUrl ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <a
                    href={safeSignedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary inline-flex items-center gap-1 hover:underline"
                  >
                    <ExternalLink className="size-3.5" />
                    Open signed file
                  </a>
                  {contractDetail?.contract.signedAt ? (
                    <span className="text-muted-foreground">
                      Signed {formatDate(contractDetail.contract.signedAt)}
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground text-xs">
                  No signed file uploaded yet.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            New contracts start in Draft status. Using Mark Sent or Mark Signed
            on a contract also updates the parent deal workflow status
            (contract sent / contract signed).
          </p>
        )}
      </div>

      <SheetFooter className="flex-row justify-end gap-2 border-t">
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
            "Create contract"
          )}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function ContractsView() {
  const convex = useConvex();
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const {
    activeWorkspace,
    activeWorkspaceId,
    isLoading: isWorkspaceLoading,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<string>(ALL_VALUE);
  const [dealFilter, setDealFilter] = useState<string>(ALL_VALUE);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingContract, setEditingContract] =
    useState<Doc<"contracts"> | null>(null);
  const [sheetKey, setSheetKey] = useState(0);

  const [deletingContract, setDeletingContract] =
    useState<Doc<"contracts"> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [actionId, setActionId] = useState<Id<"contracts"> | null>(null);
  const [previewingId, setPreviewingId] = useState<Id<"contracts"> | null>(
    null,
  );
  const [previewState, setPreviewState] = useState<PreviewState | null>(null);

  const workspaceId = isAuthenticated ? activeWorkspaceId : null;
  const fallbackCurrency = activeWorkspace?.currencyCode ?? "EUR";

  // convex/contracts.ts selects a single index (dealId > status).
  const queryArgs = useMemo(() => {
    if (!workspaceId) {
      return "skip" as const;
    }
    if (dealFilter !== ALL_VALUE) {
      return { workspaceId, dealId: dealFilter as Id<"deals"> };
    }
    if (statusFilter !== ALL_VALUE) {
      return { workspaceId, status: statusFilter as ContractStatus };
    }
    return { workspaceId };
  }, [workspaceId, dealFilter, statusFilter]);

  const { results, status, loadMore } = usePaginatedQuery(
    api.contracts.list,
    queryArgs,
    { initialNumItems: PAGE_SIZE },
  );

  const options = useQuery(
    api.workspaceData.getOptions,
    workspaceId ? { workspaceId } : "skip",
  );
  const activeContractTemplate = useQuery(
    api.pdfTemplates.getActiveByKind,
    workspaceId ? { workspaceId, kind: "contract" } : "skip",
  );

  const markSent = useMutation(api.contracts.markSent);
  const markSigned = useMutation(api.contracts.markSigned);
  const setTerminalStatus = useMutation(api.contracts.setTerminalStatus);
  const removeContract = useMutation(api.contracts.remove);

  const deals = useMemo(() => options?.deals ?? [], [options]);
  const campaigns = useMemo(() => options?.campaigns ?? [], [options]);
  const brands = useMemo(() => options?.brands ?? [], [options]);

  const dealsById = useMemo(
    () => new Map(deals.map((item) => [item._id, item])),
    [deals],
  );
  const campaignsById = useMemo(
    () => new Map(campaigns.map((item) => [item._id, item])),
    [campaigns],
  );
  const brandsById = useMemo(
    () => new Map(brands.map((item) => [item._id, item])),
    [brands],
  );

  const hasSecondaryFilter =
    dealFilter !== ALL_VALUE && statusFilter !== ALL_VALUE;

  const filteredContracts = useMemo(() => {
    return results.filter((contract) => {
      if (dealFilter !== ALL_VALUE && contract.dealId !== dealFilter) {
        return false;
      }
      if (statusFilter !== ALL_VALUE && contract.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [results, dealFilter, statusFilter]);

  const hasAnyFilter = statusFilter !== ALL_VALUE || dealFilter !== ALL_VALUE;

  const openCreateSheet = () => {
    setEditingContract(null);
    setSheetKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const openEditSheet = (contract: Doc<"contracts">) => {
    setEditingContract(contract);
    setSheetKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const handleMarkSent = async (contract: Doc<"contracts">) => {
    if (!workspaceId) return;
    setActionId(contract._id);
    try {
      await markSent({ workspaceId, contractId: contract._id });
      toast.success(
        "Contract marked sent. Parent deal workflow updated to contract sent.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to mark contract sent."));
    } finally {
      setActionId(null);
    }
  };

  const handleMarkSigned = async (contract: Doc<"contracts">) => {
    if (!workspaceId) return;
    setActionId(contract._id);
    try {
      await markSigned({ workspaceId, contractId: contract._id });
      toast.success(
        "Contract marked signed. Parent deal workflow updated to contract signed.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to mark contract signed."));
    } finally {
      setActionId(null);
    }
  };

  const handleTerminalStatus = async (
    contract: Doc<"contracts">,
    nextStatus: "declined" | "voided",
  ) => {
    if (!workspaceId) return;
    setActionId(contract._id);
    try {
      await setTerminalStatus({
        workspaceId,
        contractId: contract._id,
        status: nextStatus,
      });
      toast.success(`Contract marked ${nextStatus}.`);
    } catch (error) {
      toast.error(getErrorMessage(error, `Failed to mark contract ${nextStatus}.`));
    } finally {
      setActionId(null);
    }
  };

  const handlePreviewContract = async (contract: Doc<"contracts">) => {
    if (!workspaceId) return;
    setPreviewingId(contract._id);
    try {
      const detail = await convex.query(api.deals.get, {
        workspaceId,
        dealId: contract.dealId,
      });
      const context: ContractRenderContext = {
        contract: {
          title: contract.title,
          version: contract.version,
          signerName: contract.signerName,
          signerEmail: contract.signerEmail,
          signerType: contract.signerType,
        },
        deal: {
          name: detail.deal.name,
          brandPrice: detail.deal.brandPrice,
          creatorPayout: detail.deal.creatorPayout,
          agencyMargin: detail.deal.agencyMargin,
          paymentTerms: detail.deal.paymentTerms,
          deliverablesSummary: detail.deal.deliverablesSummary,
          usageRights: detail.deal.usageRights,
          exclusivity: detail.deal.exclusivity,
          revisionPolicy: detail.deal.revisionPolicy,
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
        html = renderContractHtml(context, activeContractTemplate);
      } catch (templateError) {
        toast.error(
          getErrorMessage(
            templateError,
            "Active contract template has invalid placeholders. Previewing default template.",
          ),
        );
        html = renderContractHtml(context, null);
        usedFallback = true;
      }

      setPreviewState({
        title: `Contract — ${contract.title}`,
        description: usedFallback
          ? "Previewed with the built-in default template because the active custom template failed validation."
          : activeContractTemplate
            ? `Rendered with "${activeContractTemplate.name}" template.`
            : "Rendered with the built-in default contract template.",
        html,
        fileName: `${contract.title}-v${contract.version ?? "1.0"}.html`,
      });
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Failed to generate contract preview."),
      );
    } finally {
      setPreviewingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!workspaceId || !deletingContract) return;
    setDeleting(true);
    try {
      await removeContract({ workspaceId, contractId: deletingContract._id });
      toast.success("Contract deleted.");
      setDeletingContract(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete contract."));
    } finally {
      setDeleting(false);
    }
  };

  if (!isAuthLoading && !isAuthenticated) {
    return (
      <WorkspaceAuthGate
        returnTo="/contracts"
        description="Sign in to manage contracts and stored agreement files."
      />
    );
  }

  if (isAuthLoading || isWorkspaceLoading || !workspaceId) {
    return <ContractsLoadingSkeleton />;
  }

  return (
    <div className="space-y-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]" aria-label="Filter by status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All statuses</SelectItem>
            {CONTRACT_STATUSES.map((item) => (
              <SelectItem key={item} value={item}>
                {formatEnumLabel(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={dealFilter} onValueChange={setDealFilter}>
          <SelectTrigger className="w-[240px]" aria-label="Filter by deal">
            <SelectValue placeholder="All deals" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All deals</SelectItem>
            {deals.map((deal) => (
              <SelectItem key={deal._id} value={deal._id}>
                {deal.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasAnyFilter ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStatusFilter(ALL_VALUE);
              setDealFilter(ALL_VALUE);
            }}
          >
            <X className="size-4" />
            Clear
          </Button>
        ) : null}

        <Button className="ml-auto" onClick={openCreateSheet}>
          <Plus className="size-4" />
          New contract
        </Button>
      </div>

      <p className="text-muted-foreground text-xs">
        Mark Sent and Mark Signed also sync the parent deal workflow status to{" "}
        <span className="font-medium">Contract sent</span> or{" "}
        <span className="font-medium">Contract signed</span>.
        {hasSecondaryFilter && status === "CanLoadMore"
          ? " When filtering by both deal and status, status applies to loaded rows."
          : ""}
      </p>

      {status === "LoadingFirstPage" ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      ) : filteredContracts.length === 0 ? (
        <CrmEmptyState
          icon={FileSignature}
          title={hasAnyFilter ? "No matching contracts" : "No contracts yet"}
          description={
            hasAnyFilter
              ? "Try adjusting your filters or load more contracts."
              : "Create a contract to preview HTML/PDF agreements, track signatures, and store draft or signed copies."
          }
          action={
            hasAnyFilter ? (
              <Button
                variant="outline"
                onClick={() => {
                  setStatusFilter(ALL_VALUE);
                  setDealFilter(ALL_VALUE);
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden py-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Deal</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Signer</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Sent / Signed</TableHead>
                  <TableHead className="w-[190px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredContracts.map((contract) => {
                  const deal = dealsById.get(contract.dealId);
                  const campaign = deal
                    ? campaignsById.get(deal.campaignId)
                    : undefined;
                  const brand = campaign
                    ? brandsById.get(campaign.brandId)
                    : undefined;
                  const isBusy = actionId === contract._id;
                  const canMarkSent = contract.status === "draft";
                  const canMarkSigned =
                    contract.status === "draft" || contract.status === "sent";
                  const canVoidOrDecline =
                    contract.status !== "signed" &&
                    contract.status !== "voided" &&
                    contract.status !== "declined";

                  return (
                    <TableRow key={contract._id}>
                      <TableCell className="max-w-[200px] align-top">
                        <div className="truncate font-medium" title={contract.title}>
                          {contract.title}
                        </div>
                        {(contract.draftStorageId ||
                          contract.signedStorageId) ? (
                          <div className="text-muted-foreground text-xs">
                            {contract.draftStorageId ? "Draft file" : ""}
                            {contract.draftStorageId && contract.signedStorageId
                              ? " · "
                              : ""}
                            {contract.signedStorageId ? "Signed file" : ""}
                          </div>
                        ) : null}
                      </TableCell>

                      <TableCell className="max-w-[170px] align-top">
                        <div className="truncate text-sm font-medium" title={deal?.name}>
                          {deal?.name ?? "—"}
                        </div>
                        {brand ? (
                          <div className="text-muted-foreground truncate text-xs">
                            {brand.name}
                          </div>
                        ) : null}
                      </TableCell>

                      <TableCell className="align-top text-sm whitespace-nowrap">
                        {formatEnumLabel(contract.contractType)}
                      </TableCell>

                      <TableCell className="align-top whitespace-nowrap">
                        <StatusBadge value={contract.status} />
                      </TableCell>

                      <TableCell className="max-w-[160px] align-top">
                        <div className="text-sm">
                          {formatEnumLabel(contract.signerType)}
                        </div>
                        {contract.signerName ? (
                          <div className="text-muted-foreground truncate text-xs">
                            {contract.signerName}
                          </div>
                        ) : null}
                        {contract.signerEmail ? (
                          <div
                            className="text-muted-foreground truncate text-xs"
                            title={contract.signerEmail}
                          >
                            {contract.signerEmail}
                          </div>
                        ) : null}
                      </TableCell>

                      <TableCell className="align-top font-mono text-xs whitespace-nowrap">
                        {contract.version ?? "1.0"}
                      </TableCell>

                      <TableCell className="align-top text-xs whitespace-nowrap">
                        <div>
                          <span className="text-muted-foreground">Sent: </span>
                          {formatDate(contract.sentAt)}
                        </div>
                        <div>
                          <span className="text-muted-foreground">
                            Signed:{" "}
                          </span>
                          {formatDate(contract.signedAt)}
                        </div>
                      </TableCell>

                      <TableCell className="align-top text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {canMarkSent ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 px-2.5 text-xs"
                              disabled={isBusy}
                              onClick={() => void handleMarkSent(contract)}
                              title="Mark sent (also sets parent deal workflow to Contract sent)"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Send className="size-3.5" />
                              )}
                              Mark sent
                            </Button>
                          ) : canMarkSigned ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 px-2.5 text-xs"
                              disabled={isBusy}
                              onClick={() => void handleMarkSigned(contract)}
                              title="Mark signed (also sets parent deal workflow to Contract signed)"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-3.5" />
                              )}
                              Mark signed
                            </Button>
                          ) : null}

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => void handlePreviewContract(contract)}
                            disabled={previewingId === contract._id}
                            title="Preview contract"
                            aria-label={`Preview ${contract.title}`}
                          >
                            {previewingId === contract._id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <FileText className="size-4" />
                            )}
                          </Button>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label={`More actions for ${contract.title}`}
                              >
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canMarkSent && canMarkSigned ? (
                                <DropdownMenuItem
                                  disabled={isBusy}
                                  onSelect={() => void handleMarkSigned(contract)}
                                >
                                  <CheckCircle2 className="size-4" />
                                  Mark signed
                                </DropdownMenuItem>
                              ) : null}
                              {canVoidOrDecline ? (
                                <>
                                  <DropdownMenuItem
                                    disabled={isBusy}
                                    onSelect={() =>
                                      void handleTerminalStatus(
                                        contract,
                                        "declined",
                                      )
                                    }
                                  >
                                    Decline
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={isBusy}
                                    onSelect={() =>
                                      void handleTerminalStatus(
                                        contract,
                                        "voided",
                                      )
                                    }
                                  >
                                    Void
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              ) : null}
                              <DropdownMenuItem
                                onSelect={() => openEditSheet(contract)}
                              >
                                <Pencil className="size-4" />
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => setDeletingContract(contract)}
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
          <ContractFormSheetContent
            key={sheetKey}
            workspaceId={workspaceId}
            contract={editingContract}
            deals={deals}
            campaignsById={campaignsById}
            brandsById={brandsById}
            onClose={() => setSheetOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={deletingContract !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingContract(null);
        }}
        title="Delete contract?"
        description={
          deletingContract
            ? `Delete "${deletingContract.title}"? This removes the contract record permanently and cannot be undone.`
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
        title={previewState?.title ?? "Contract preview"}
        description={previewState?.description}
        html={previewState?.html ?? ""}
        fileName={previewState?.fileName ?? "contract.html"}
      />
    </div>
  );
}
