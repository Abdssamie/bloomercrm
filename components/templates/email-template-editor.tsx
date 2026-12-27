"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowLeft,
  Braces,
  Check,
  ChevronDown,
  Copy,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { CrmEmptyState, WorkspaceAuthGate } from "@/components/crm/empty-state";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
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
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/components/workspace-context";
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
  formatEnumLabel,
  getErrorMessage,
  isOneOf,
  optionalString,
} from "@/lib/format";
import { cn } from "@/lib/utils";

type EmailTemplateDoc = Doc<"emailTemplates">;
type EditorField = "subject" | "body";

interface VariableOption {
  key: string;
  label: string;
  group: string;
  insertValue: string;
  detail?: string;
}

interface VariableTriggerState {
  field: EditorField;
  start: number;
  end: number;
  query: string;
  top: number;
  left: number;
  placeAbove: boolean;
}

const VARIABLE_GROUPS = [
  "Agency",
  "Brand",
  "Creator",
  "Campaign & Deal",
  "General",
  "Custom",
] as const;

const MENU_WIDTH = 280;
const MENU_MAX_HEIGHT = 264;

function detectVariableTrigger(
  value: string,
  caretPos: number,
): { start: number; end: number; query: string } | null {
  const before = value.slice(0, caretPos);
  const openIdx = before.lastIndexOf("{");
  if (openIdx === -1) {
    return null;
  }

  const between = before.slice(openIdx + 1);
  if (between.includes("}") || between.includes("\n")) {
    return null;
  }
  if (!/^[a-zA-Z0-9._ ]*$/.test(between)) {
    return null;
  }

  // Replace both braces if the user already typed "{{".
  const start = openIdx > 0 && value[openIdx - 1] === "{" ? openIdx - 1 : openIdx;

  // Consume up to two immediately following "}" characters so we don't leave duplicates.
  let end = caretPos;
  if (value[end] === "}") {
    end += 1;
    if (value[end] === "}") {
      end += 1;
    }
  }

  return { start, end, query: between.trim() };
}

function getCaretViewportPosition(
  element: HTMLInputElement | HTMLTextAreaElement,
  position: number,
): { top: number; left: number; placeAbove: boolean } {
  const rect = element.getBoundingClientRect();
  const computed = window.getComputedStyle(element);
  const isTextarea = element.tagName === "TEXTAREA";

  const mirror = document.createElement("div");
  mirror.style.position = "fixed";
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.top = "-9999px";
  mirror.style.left = "-9999px";
  mirror.style.boxSizing = computed.boxSizing;
  mirror.style.width = `${element.clientWidth}px`;
  mirror.style.fontFamily = computed.fontFamily;
  mirror.style.fontSize = computed.fontSize;
  mirror.style.fontWeight = computed.fontWeight;
  mirror.style.fontStyle = computed.fontStyle;
  mirror.style.letterSpacing = computed.letterSpacing;
  mirror.style.wordSpacing = computed.wordSpacing;
  mirror.style.lineHeight = computed.lineHeight;
  mirror.style.textTransform = computed.textTransform;
  mirror.style.textIndent = computed.textIndent;
  mirror.style.paddingTop = computed.paddingTop;
  mirror.style.paddingRight = computed.paddingRight;
  mirror.style.paddingBottom = computed.paddingBottom;
  mirror.style.paddingLeft = computed.paddingLeft;
  mirror.style.whiteSpace = isTextarea ? "pre-wrap" : "pre";
  if (isTextarea) {
    mirror.style.wordWrap = "break-word";
    mirror.style.overflowWrap = "break-word";
  }

  mirror.textContent = element.value.slice(0, position);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);

  const markerOffsetLeft = marker.offsetLeft;
  const markerOffsetTop = marker.offsetTop;
  document.body.removeChild(mirror);

  const lineHeight = Number.parseFloat(computed.lineHeight) || 20;
  const borderLeft = Number.parseFloat(computed.borderLeftWidth) || 0;
  const borderTop = Number.parseFloat(computed.borderTopWidth) || 0;

  const rawLeft = rect.left + borderLeft + markerOffsetLeft - element.scrollLeft;
  const rawBottom =
    rect.top + borderTop + markerOffsetTop - element.scrollTop + lineHeight + 4;
  const rawTop = rect.top + borderTop + markerOffsetTop - element.scrollTop - 4;

  const maxLeft = Math.max(12, window.innerWidth - MENU_WIDTH - 12);
  const left = Math.min(Math.max(12, rawLeft), maxLeft);
  const placeAbove =
    rawBottom + MENU_MAX_HEIGHT > window.innerHeight - 12 &&
    rawTop - MENU_MAX_HEIGHT > 12;

  return {
    top: placeAbove ? rawTop : rawBottom,
    left,
    placeAbove,
  };
}

interface EmailTemplateEditorFormProps {
  workspaceId: Id<"workspaces">;
  template: EmailTemplateDoc | null;
}

function EmailTemplateEditorForm({
  workspaceId,
  template,
}: EmailTemplateEditorFormProps) {
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();
  const syncedUser = useQuery(api.auth.getCurrentUser, {});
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
      `Hi {{brand.contactName | "there"}},

We would love to collaborate with {{brand.name}} on {{campaign.title}}.

Creator spotlight: {{creator.displayName}} ({{creator.platform}} · {{creator.followers}} followers · {{creator.engagementRate}} engagement)
Proposed deliverables: {{deal.deliverablesSummary}}
Estimated investment: {{totals.brandPrice}}

{{sender.signature | "Best regards"}}`,
  );
  const [notes, setNotes] = useState(template?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const [previewMode, setPreviewMode] = useState<"sample" | "live">("sample");
  const [selectedBrandId, setSelectedBrandId] = useState<string>("none");
  const [selectedCreatorId, setSelectedCreatorId] = useState<string>("none");
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("none");

  const [trigger, setTrigger] = useState<VariableTriggerState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const activeFieldRef = useRef<EditorField>("body");
  const subjectInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const blurTimeoutRef = useRef<number | null>(null);

  const variableOptions: VariableOption[] = useMemo(() => {
    const builtIn: VariableOption[] = EMAIL_VARIABLE_CHIPS.map((chip) => ({
      key: chip.key,
      label: chip.label,
      group: chip.group,
      insertValue: chip.snippet ?? `{{${chip.key}}}`,
    }));
    const custom: VariableOption[] = (
      activeWorkspace?.customVariables ?? []
    ).map((item) => ({
      key: `agency.${item.key}`,
      label: item.label,
      group: "Custom",
      insertValue: `{{agency.${item.key}}}`,
      detail: item.value || undefined,
    }));
    return [...builtIn, ...custom];
  }, [activeWorkspace?.customVariables]);

  const filteredVariables = useMemo(() => {
    if (!trigger) {
      return [];
    }
    const q = trigger.query.toLowerCase();
    if (!q) {
      return variableOptions;
    }
    return variableOptions.filter(
      (option) =>
        option.key.toLowerCase().includes(q) ||
        option.label.toLowerCase().includes(q) ||
        option.group.toLowerCase().includes(q),
    );
  }, [trigger, variableOptions]);

  const safeActiveIndex =
    filteredVariables.length === 0
      ? 0
      : Math.min(activeIndex, filteredVariables.length - 1);

  const updateTriggerFromElement = (
    field: EditorField,
    element: HTMLInputElement | HTMLTextAreaElement,
  ) => {
    const caret = element.selectionStart ?? element.value.length;
    const match = detectVariableTrigger(element.value, caret);
    if (!match) {
      setTrigger(null);
      return;
    }
    const coords = getCaretViewportPosition(element, caret);
    setTrigger({
      field,
      start: match.start,
      end: match.end,
      query: match.query,
      top: coords.top,
      left: coords.left,
      placeAbove: coords.placeAbove,
    });
    setActiveIndex(0);
  };

  const replaceRangeInField = (
    field: EditorField,
    start: number,
    end: number,
    insertValue: string,
  ) => {
    if (field === "subject") {
      const nextValue = `${subject.slice(0, start)}${insertValue}${subject.slice(end)}`;
      setSubject(nextValue);
      requestAnimationFrame(() => {
        const input = subjectInputRef.current;
        if (!input) return;
        input.focus();
        const cursor = start + insertValue.length;
        input.setSelectionRange(cursor, cursor);
      });
      return;
    }

    const nextValue = `${body.slice(0, start)}${insertValue}${body.slice(end)}`;
    setBody(nextValue);
    requestAnimationFrame(() => {
      const textarea = bodyTextareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const cursor = start + insertValue.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const insertVariableFromMenu = (
    option: VariableOption,
    fieldOverride?: EditorField,
  ) => {
    const targetField = fieldOverride ?? activeFieldRef.current;
    const element =
      targetField === "subject"
        ? subjectInputRef.current
        : bodyTextareaRef.current;
    const fallbackLength = targetField === "subject" ? subject.length : body.length;
    const start = element?.selectionStart ?? fallbackLength;
    const end = element?.selectionEnd ?? fallbackLength;
    setTrigger(null);
    replaceRangeInField(targetField, start, end, option.insertValue);
  };

  const selectTriggerVariable = (option: VariableOption) => {
    if (!trigger) {
      return;
    }
    const { field, start, end } = trigger;
    setTrigger(null);
    replaceRangeInField(field, start, end, option.insertValue);
  };

  const handleFieldKeyDown = (
    event: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    if (!trigger || filteredVariables.length === 0) {
      if (trigger && event.key === "Escape") {
        event.preventDefault();
        setTrigger(null);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % filteredVariables.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (current) =>
          (current - 1 + filteredVariables.length) % filteredVariables.length,
      );
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      const chosen = filteredVariables[safeActiveIndex];
      if (chosen) {
        selectTriggerVariable(chosen);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setTrigger(null);
    }
  };

  const handleFieldBlur = () => {
    if (blurTimeoutRef.current !== null) {
      window.clearTimeout(blurTimeoutRef.current);
    }
    blurTimeoutRef.current = window.setTimeout(() => {
      setTrigger(null);
    }, 120);
  };

  const handleFieldFocus = (field: EditorField) => {
    if (blurTimeoutRef.current !== null) {
      window.clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    activeFieldRef.current = field;
  };

  const previewContext: EmailRenderContext = useMemo(() => {
    const customVariables = activeWorkspace?.customVariables ?? [];
    const workspaceContext = {
      name: activeWorkspace?.name ?? SAMPLE_EMAIL_CONTEXT.workspace?.name,
      emailSignature:
        activeWorkspace?.emailSignature ??
        SAMPLE_EMAIL_CONTEXT.workspace?.emailSignature,
      customVariables:
        customVariables.length > 0
          ? customVariables
          : SAMPLE_EMAIL_CONTEXT.workspace?.customVariables,
    };
    const senderContext = {
      name: syncedUser?.name || SAMPLE_EMAIL_CONTEXT.sender?.name,
      signature:
        activeWorkspace?.emailSignature ||
        SAMPLE_EMAIL_CONTEXT.sender?.signature,
    };

    if (previewMode === "sample") {
      return {
        ...SAMPLE_EMAIL_CONTEXT,
        workspace: workspaceContext,
        sender: senderContext,
      };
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
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const portalUrl =
      campaign?.portalEnabled && campaign.portalSlug && campaign.portalToken
        ? `${origin}/portal/${encodeURIComponent(campaign.portalSlug)}?token=${encodeURIComponent(campaign.portalToken)}`
        : "";

    return {
      workspace: workspaceContext,
      sender: senderContext,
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
            mediaKitUrl: creator.mediaKitUrl ?? "",
          }
        : SAMPLE_EMAIL_CONTEXT.creator,
      campaign: campaign
        ? {
            title: campaign.title,
            objective: campaign.objective ?? "",
            currencyCode: campaign.currencyCode,
            portalUrl,
          }
        : SAMPLE_EMAIL_CONTEXT.campaign,
      deal: matchingDeal
        ? {
            name: matchingDeal.name,
            deliverablesSummary: matchingDeal.deliverablesSummary ?? "",
            timelines: matchingDeal.timelines ?? "",
            paymentTerms: matchingDeal.paymentTerms ?? "",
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
    activeWorkspace,
    syncedUser,
  ]);

  const renderedPreview = useMemo(
    () => renderEmailTemplate({ subject, body }, previewContext),
    [subject, body, previewContext],
  );

  const selectedRecipientEmail = useMemo(() => {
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
      router.push("/templates?tab=email");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save email template"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="px-4 pb-10 lg:px-6"
    >
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <Button variant="ghost" size="sm" className="-ml-2 h-8 text-xs" asChild>
          <Link href="/templates?tab=email">
            <ArrowLeft className="size-3.5" />
            Templates
          </Link>
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link href="/templates?tab=email">Cancel</Link>
          </Button>
          <Button type="submit" size="sm" disabled={saving}>
            {saving
              ? "Saving..."
              : template
                ? "Save changes"
                : "Create template"}
          </Button>
        </div>
      </div>

      {/* Flat metadata strip directly on canvas (no card box) */}
      <div className="grid gap-4 pb-6 md:grid-cols-[minmax(0,1fr)_160px_160px_auto] md:items-end">
        <div className="space-y-1.5">
          <Label
            htmlFor="email-template-name"
            className="text-muted-foreground text-xs"
          >
            Template name
          </Label>
          <Input
            id="email-template-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Creator outreach intro"
            className="h-9"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="email-template-audience"
            className="text-muted-foreground text-xs"
          >
            Audience
          </Label>
          <Select
            value={audience}
            onValueChange={(value) => {
              if (isOneOf(EMAIL_TEMPLATE_AUDIENCES, value)) {
                setAudience(value);
              }
            }}
          >
            <SelectTrigger id="email-template-audience" className="h-9">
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
          <Label
            htmlFor="email-template-stage"
            className="text-muted-foreground text-xs"
          >
            Stage
          </Label>
          <Select
            value={stage}
            onValueChange={(value) => {
              if (isOneOf(EMAIL_TEMPLATE_STAGES, value)) {
                setStage(value);
              }
            }}
          >
            <SelectTrigger id="email-template-stage" className="h-9">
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

        <div className="flex h-9 items-center gap-2.5 md:pl-2">
          <Switch
            id="email-template-active"
            checked={isActive}
            onCheckedChange={setIsActive}
          />
          <Label
            htmlFor="email-template-active"
            className="cursor-pointer text-sm font-medium"
          >
            Active
          </Label>
        </div>
      </div>

      <Separator />

      {/* Two-column flat workspace separated by a single vertical hairline */}
      <div className="grid gap-8 pt-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] xl:gap-0">
        {/* Left column: Editor */}
        <div className="min-w-0 space-y-5 xl:pr-8">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label
                htmlFor="email-template-subject"
                className="text-muted-foreground text-xs"
              >
                Subject
              </Label>
              <span className="text-muted-foreground text-[11px]">
                Type <kbd className="font-mono text-foreground">{`{`}</kbd> to
                insert a variable
              </span>
            </div>
            <Input
              ref={subjectInputRef}
              id="email-template-subject"
              value={subject}
              onFocus={() => handleFieldFocus("subject")}
              onBlur={handleFieldBlur}
              onClick={(event) =>
                updateTriggerFromElement("subject", event.currentTarget)
              }
              onKeyDown={handleFieldKeyDown}
              onKeyUp={(event) => {
                if (
                  event.key !== "ArrowDown" &&
                  event.key !== "ArrowUp" &&
                  event.key !== "Enter" &&
                  event.key !== "Tab" &&
                  event.key !== "Escape"
                ) {
                  updateTriggerFromElement("subject", event.currentTarget);
                }
              }}
              onChange={(event) => {
                setSubject(event.target.value);
                updateTriggerFromElement("subject", event.currentTarget);
              }}
              placeholder="Campaign partnership opportunity"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label
                htmlFor="email-template-body"
                className="text-muted-foreground text-xs"
              >
                Body
              </Label>
              <div className="flex items-center gap-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1.5 px-2 text-xs"
                      onMouseDown={(event) => event.preventDefault()}
                    >
                      <Braces className="size-3.5" />
                      <span>Insert variable</span>
                      <ChevronDown className="size-3 opacity-60" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="max-h-80 w-72 overflow-y-auto"
                  >
                    {VARIABLE_GROUPS.map((groupName, groupIdx) => {
                      const items = variableOptions.filter(
                        (option) => option.group === groupName,
                      );
                      if (items.length === 0) {
                        return null;
                      }
                      return (
                        <DropdownMenuGroup key={groupName}>
                          {groupIdx > 0 ? <DropdownMenuSeparator /> : null}
                          <DropdownMenuLabel className="text-muted-foreground text-[10px] font-medium uppercase tracking-wider">
                            {groupName}
                          </DropdownMenuLabel>
                          {items.map((option) => (
                            <DropdownMenuItem
                              key={option.key}
                              onSelect={() => insertVariableFromMenu(option)}
                              className="flex items-center justify-between gap-3 py-1.5"
                            >
                              <span className="truncate text-xs">
                                {option.label}
                              </span>
                              <span className="text-muted-foreground shrink-0 font-mono text-[10px]">
                                {`{{${option.key}}}`}
                              </span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuGroup>
                      );
                    })}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link
                        href="/settings?tab=workspace"
                        className="text-muted-foreground text-xs"
                      >
                        Manage signature &amp; custom variables
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <Textarea
              ref={bodyTextareaRef}
              id="email-template-body"
              value={body}
              onFocus={() => handleFieldFocus("body")}
              onBlur={handleFieldBlur}
              onScroll={() => setTrigger(null)}
              onClick={(event) =>
                updateTriggerFromElement("body", event.currentTarget)
              }
              onKeyDown={handleFieldKeyDown}
              onKeyUp={(event) => {
                if (
                  event.key !== "ArrowDown" &&
                  event.key !== "ArrowUp" &&
                  event.key !== "Enter" &&
                  event.key !== "Tab" &&
                  event.key !== "Escape"
                ) {
                  updateTriggerFromElement("body", event.currentTarget);
                }
              }}
              onChange={(event) => {
                setBody(event.target.value);
                updateTriggerFromElement("body", event.currentTarget);
              }}
              placeholder="Write your outreach email body..."
              className="min-h-[340px] resize-y font-mono text-[13px] leading-relaxed"
            />
          </div>

          {renderedPreview.unknownPlaceholders.length > 0 ? (
            <div
              role="alert"
              className="text-destructive flex items-start gap-2 text-xs"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <p>
                Unknown placeholders:{" "}
                <span className="font-mono">
                  {renderedPreview.unknownPlaceholders
                    .map((key) => `{{${key}}}`)
                    .join(", ")}
                </span>
              </p>
            </div>
          ) : renderedPreview.emptyVariables.length > 0 ? (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <p>
                Empty in preview — add a fallback like{" "}
                <span className="font-mono">{`| "there"`}</span> for{" "}
                <span className="font-mono">
                  {renderedPreview.emptyVariables
                    .map((key) => `{{${key}}}`)
                    .join(", ")}
                </span>
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <Check className="size-3.5 text-emerald-500" />
              All variables resolved in preview
            </p>
          )}

          <div className="space-y-1.5 pt-2">
            <Label
              htmlFor="email-template-notes"
              className="text-muted-foreground text-xs"
            >
              Internal notes
            </Label>
            <Textarea
              id="email-template-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="When should the team use this template?"
              className="min-h-[84px]"
            />
          </div>
        </div>

        {/* Right column: Flat live preview (no card box, single vertical separator) */}
        <div className="border-border flex min-w-0 flex-col border-t pt-6 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-8">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <span className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">
              Preview
            </span>
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Preview data source"
                className="bg-muted inline-flex rounded-md p-0.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setPreviewMode("sample")}
                  className={cn(
                    "rounded px-2.5 py-1 transition-colors",
                    previewMode === "sample"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Sample
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("live")}
                  className={cn(
                    "rounded px-2.5 py-1 transition-colors",
                    previewMode === "live"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Workspace
                </button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground size-7"
                aria-label="Copy rendered preview"
                title="Copy preview"
                onClick={() => void handleCopyPreview()}
              >
                <Copy className="size-3.5" />
              </Button>
            </div>
          </div>

          {previewMode === "live" ? (
            <div className="border-border grid gap-2.5 border-b pb-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label
                  className="text-muted-foreground text-[11px]"
                  htmlFor="preview-brand-select"
                >
                  Brand
                </Label>
                <Select
                  value={selectedBrandId}
                  onValueChange={setSelectedBrandId}
                >
                  <SelectTrigger
                    id="preview-brand-select"
                    className="h-8 text-xs"
                  >
                    <SelectValue placeholder="Sample brand" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sample fallback</SelectItem>
                    {(options?.brands ?? []).map((brand) => (
                      <SelectItem key={brand._id} value={brand._id}>
                        {brand.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label
                  className="text-muted-foreground text-[11px]"
                  htmlFor="preview-creator-select"
                >
                  Creator
                </Label>
                <Select
                  value={selectedCreatorId}
                  onValueChange={setSelectedCreatorId}
                >
                  <SelectTrigger
                    id="preview-creator-select"
                    className="h-8 text-xs"
                  >
                    <SelectValue placeholder="Sample creator" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sample fallback</SelectItem>
                    {(options?.creators ?? []).map((creator) => (
                      <SelectItem key={creator._id} value={creator._id}>
                        {creator.displayName} (
                        {formatEnumLabel(creator.platform)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label
                  className="text-muted-foreground text-[11px]"
                  htmlFor="preview-campaign-select"
                >
                  Campaign
                </Label>
                <Select
                  value={selectedCampaignId}
                  onValueChange={setSelectedCampaignId}
                >
                  <SelectTrigger
                    id="preview-campaign-select"
                    className="h-8 text-xs"
                  >
                    <SelectValue placeholder="Sample campaign" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sample fallback</SelectItem>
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

          <div className="border-border space-y-1 border-b py-3.5 text-xs">
            <div className="flex gap-2">
              <span className="text-muted-foreground w-14 shrink-0">To</span>
              <span className="font-mono text-foreground truncate">
                {selectedRecipientEmail}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="text-muted-foreground w-14 shrink-0">
                Subject
              </span>
              <span className="font-medium text-foreground">
                {renderedPreview.subject || "(No subject)"}
              </span>
            </div>
          </div>

          <div className="max-w-prose pt-5 text-sm leading-relaxed whitespace-pre-wrap break-words">
            {renderedPreview.body || (
              <span className="text-muted-foreground">
                Start writing on the left to see your live preview.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Floating cursor-anchored variable autocomplete menu triggered by `{` */}
      {trigger && filteredVariables.length > 0 ? (
        <div
          role="listbox"
          aria-label="Merge variables"
          style={{
            top: trigger.top,
            left: trigger.left,
            width: MENU_WIDTH,
            maxHeight: MENU_MAX_HEIGHT,
            transform: trigger.placeAbove ? "translateY(-100%)" : undefined,
          }}
          className="bg-popover text-popover-foreground fixed z-50 overflow-y-auto rounded-md border p-1 shadow-md"
        >
          {filteredVariables.map((option, index) => {
            const isActiveOption = index === safeActiveIndex;
            return (
              <button
                key={option.key}
                type="button"
                role="option"
                aria-selected={isActiveOption}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  selectTriggerVariable(option);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors",
                  isActiveOption
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-accent/60",
                )}
              >
                <span className="min-w-0 truncate">
                  {option.label}
                </span>
                <span className="text-muted-foreground shrink-0 font-mono text-[10px]">
                  {`{{${option.key}}}`}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </form>
  );
}

interface EmailTemplateEditorProps {
  templateId?: string;
}

export function EmailTemplateEditor({ templateId }: EmailTemplateEditorProps) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { activeWorkspaceId, isLoading: isWorkspaceLoading } = useWorkspace();

  const existing = useQuery(
    api.emailTemplates.get,
    isAuthenticated && activeWorkspaceId && templateId
      ? {
          workspaceId: activeWorkspaceId,
          templateId: templateId as Id<"emailTemplates">,
        }
      : "skip",
  );

  if (isAuthLoading || isWorkspaceLoading) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-12 w-full" />
        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <Skeleton className="h-[480px] w-full" />
          <Skeleton className="h-[480px] w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <WorkspaceAuthGate
        returnTo={
          templateId ? `/templates/email/${templateId}` : "/templates/email/new"
        }
        description="Sign in to create or edit email templates."
      />
    );
  }

  if (!activeWorkspaceId) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    );
  }

  if (templateId && existing === undefined) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-12 w-full" />
        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <Skeleton className="h-[480px] w-full" />
          <Skeleton className="h-[480px] w-full" />
        </div>
      </div>
    );
  }

  if (templateId && !existing) {
    return (
      <div className="px-4 lg:px-6">
        <CrmEmptyState
          icon={Mail}
          title="Email template not found"
          description="This template may have been deleted or belongs to a different workspace."
          action={
            <Button asChild variant="outline">
              <Link href="/templates?tab=email">
                <ArrowLeft className="size-4" />
                Back to email templates
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <EmailTemplateEditorForm
      key={existing?._id ?? "new"}
      workspaceId={activeWorkspaceId}
      template={existing ?? null}
    />
  );
}
