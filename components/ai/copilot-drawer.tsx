"use client";

import { useUIMessages, type UIMessage } from "@convex-dev/agent/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { CopilotMarkdown } from "@/components/ai/copilot-markdown";
import { CrawlProgressStrip } from "@/components/ai/crawl-progress-strip";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useIsMobile } from "@/hooks/use-mobile";
import { getErrorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

const DEFAULT_SUGGESTIONS = [
  "Which deals have overdue invoices and what is our projected margin?",
  "Add a new brand and campaign to my pipeline",
  "Summarize active campaigns and brand shortlist approval status",
  "Which vetted creators fit a new beauty or lifestyle campaign?",
  "Research a brand in my pipeline and save an outreach email draft",
] as const;

const CAMPAIGN_DETAIL_SUGGESTIONS = [
  "Audit this campaign's budget utilization and projected agency margin",
  "Summarize shortlist approval status and any pending brand feedback",
  "Draft a brand shortlist follow-up email for this campaign",
  "Which tasks are overdue or blocked across our active campaigns?",
] as const;

const CAMPAIGNS_LIST_SUGGESTIONS = [
  "Summarize active campaigns and brand shortlist approval status",
  "Which campaigns have the largest remaining budget?",
  "Draft a shortlist portal ready email for a live campaign",
  "Flag campaigns with missing deadlines or stalled creator deals",
] as const;

const DEALS_SUGGESTIONS = [
  "Which deals have overdue invoices and what is our projected margin?",
  "List approved shortlist deals that are missing signed contracts",
  "Compare our highest and lowest margin deals this quarter",
  "Create a follow-up task for any unpaid invoices due soon",
] as const;

const BRANDS_SUGGESTIONS = [
  "Research a brand in my pipeline and save an outreach email draft",
  "Find a verified brand contact email for a prospect we have not contacted",
  "Map a brand website to find ambassador or press pages and key positioning",
  "Which brands are waiting on a reply and have no recent interaction?",
] as const;

const CREATORS_SUGGESTIONS = [
  "Which vetted creators fit a new beauty or lifestyle campaign?",
  "Look up live social profile stats for a creator before we pitch them",
  "Compare typical payouts and estimated CPM across our vetted creators",
  "Draft a creator invite email for an upcoming campaign",
] as const;

function getStarterSuggestions(pathname: string): readonly string[] {
  if (/^\/campaigns\/[^/]+/.test(pathname)) {
    return CAMPAIGN_DETAIL_SUGGESTIONS;
  }
  if (pathname.startsWith("/campaigns")) {
    return CAMPAIGNS_LIST_SUGGESTIONS;
  }
  if (pathname.startsWith("/deals") || pathname.startsWith("/contracts")) {
    return DEALS_SUGGESTIONS;
  }
  if (pathname.startsWith("/brands")) {
    return BRANDS_SUGGESTIONS;
  }
  if (pathname.startsWith("/creators")) {
    return CREATORS_SUGGESTIONS;
  }
  return DEFAULT_SUGGESTIONS;
}

const TOOL_LABELS: Record<string, string> = {
  getDashboardSummary: "Checking workspace KPIs",
  searchCrm: "Searching workspace records",
  listBrands: "Reviewing brands",
  listCreators: "Reviewing creators",
  listCampaigns: "Reviewing campaigns",
  getCampaignDetail: "Loading campaign rollups",
  listDeals: "Reviewing deals & margins",
  listContracts: "Checking contracts",
  listTasks: "Checking tasks",
  listEmailTemplates: "Loading email templates",
  listEmailDrafts: "Reviewing email drafts",
  researchWeb: "Researching public web",
  mapSite: "Mapping website pages",
  extractStructuredPage: "Extracting page details",
  startSiteCrawl: "Starting site scan",
  getSiteCrawlStatus: "Checking site scan",
  cancelSiteCrawl: "Cancelling site scan",
  lookupCreatorSocialProfile: "Fetching social profile",
  findVerifiedBrandEmail: "Verifying brand contact",
  lookupBrandMetaAds: "Inspecting active Meta ads",
  saveEmailDraft: "Saving email draft",
  updateEmailDraft: "Updating email draft",
  archiveEmailDraft: "Archiving email draft",
  deleteEmailDraft: "Deleting email draft",
  createBrand: "Creating brand",
  updateBrand: "Updating brand",
  deleteBrand: "Deleting brand",
  createCreator: "Creating creator",
  updateCreator: "Updating creator",
  deleteCreator: "Deleting creator",
  createCampaign: "Creating campaign",
  updateCampaign: "Updating campaign",
  deleteCampaign: "Deleting campaign",
  createDeal: "Creating deal",
  updateDeal: "Updating deal",
  deleteDeal: "Deleting deal",
  createContract: "Creating contract",
  updateContract: "Updating contract",
  transitionContractStatus: "Updating contract status",
  deleteContract: "Deleting contract",
  createTask: "Creating task",
  updateTask: "Updating task",
  deleteTask: "Deleting task",
  createEmailTemplate: "Creating email template",
  updateEmailTemplate: "Updating email template",
  deleteEmailTemplate: "Deleting email template",
  searchWorkspaceMemory: "Recalling workspace memory",
  saveWorkspaceMemory: "Saving workspace memory",
};

interface ToolPartView {
  key: string;
  toolName: string;
  label: string;
  isRunning: boolean;
  isError: boolean;
  summary: string | null;
}

interface ThreadItem {
  threadId: string;
  title: string;
  updatedAt: number;
}

type HistoryBucketLabel = "Today" | "Earlier this week" | "Older";

function groupThreadsByRecency(
  threads: ThreadItem[],
): Array<{ label: HistoryBucketLabel; items: ThreadItem[] }> {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

  const today: ThreadItem[] = [];
  const earlierThisWeek: ThreadItem[] = [];
  const older: ThreadItem[] = [];

  for (const thread of threads) {
    if (thread.updatedAt >= startOfToday) {
      today.push(thread);
    } else if (thread.updatedAt >= sevenDaysAgo) {
      earlierThisWeek.push(thread);
    } else {
      older.push(thread);
    }
  }

  const groups: Array<{ label: HistoryBucketLabel; items: ThreadItem[] }> = [];
  if (today.length > 0) groups.push({ label: "Today", items: today });
  if (earlierThisWeek.length > 0) {
    groups.push({ label: "Earlier this week", items: earlierThisWeek });
  }
  if (older.length > 0) groups.push({ label: "Older", items: older });
  return groups;
}

function formatToolSummary(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, 220) : null;
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim().slice(0, 220);
    }
    if (typeof record.summary === "string" && record.summary.trim()) {
      return record.summary.trim().slice(0, 220);
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error.trim().slice(0, 220);
    }
    if (typeof record.reason === "string" && record.reason.trim()) {
      return record.reason.trim().slice(0, 220);
    }
    if (record.deleted === true) {
      const target =
        (typeof record.name === "string" && record.name.trim()) ||
        (typeof record.displayName === "string" && record.displayName.trim()) ||
        (typeof record.title === "string" && record.title.trim()) ||
        (typeof record.subject === "string" && record.subject.trim());
      return target ? `Deleted: ${target.slice(0, 140)}` : "Deleted record";
    }
    if (typeof record.name === "string" && record.name.trim()) {
      const suffix =
        typeof record.status === "string" && record.status.trim()
          ? ` (${record.status.replaceAll("_", " ")})`
          : "";
      return `${record.name.trim().slice(0, 140)}${suffix}`;
    }
    if (typeof record.displayName === "string" && record.displayName.trim()) {
      const suffix =
        typeof record.status === "string" && record.status.trim()
          ? ` (${record.status.replaceAll("_", " ")})`
          : "";
      return `${record.displayName.trim().slice(0, 140)}${suffix}`;
    }
    if (typeof record.subject === "string" && record.subject.trim()) {
      return `Draft: ${record.subject.trim().slice(0, 140)}`;
    }
    if (typeof record.title === "string" && record.title.trim()) {
      const suffix =
        typeof record.status === "string" && record.status.trim()
          ? ` (${record.status.replaceAll("_", " ")})`
          : "";
      return `${record.title.trim().slice(0, 140)}${suffix}`;
    }
    if (typeof record.count === "number") {
      return `Found ${record.count} result${record.count === 1 ? "" : "s"}`;
    }
    try {
      const json = JSON.stringify(value);
      return json.length > 220 ? `${json.slice(0, 217)}...` : json;
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) {
    return `Returned ${value.length} item${value.length === 1 ? "" : "s"}`;
  }
  return String(value).slice(0, 220);
}

function extractToolParts(message: UIMessage): ToolPartView[] {
  const parts: ToolPartView[] = [];
  for (let index = 0; index < message.parts.length; index += 1) {
    const rawPart = message.parts[index] as Record<string, unknown>;
    const partType = typeof rawPart.type === "string" ? rawPart.type : "";

    const isDynamicTool = partType === "dynamic-tool";
    const isTypedTool = partType.startsWith("tool-") && partType.length > 5;
    if (!isDynamicTool && !isTypedTool) {
      continue;
    }

    const toolName =
      typeof rawPart.toolName === "string"
        ? rawPart.toolName
        : isTypedTool
          ? partType.slice(5)
          : "tool";
    const state = typeof rawPart.state === "string" ? rawPart.state : "";
    const isRunning =
      state === "input-streaming" ||
      state === "input-available" ||
      state === "call" ||
      state === "partial-call";
    const isError = state === "output-error" || state === "error";
    const label = TOOL_LABELS[toolName] ?? toolName;
    const summary =
      formatToolSummary(rawPart.output) ??
      formatToolSummary(rawPart.errorText) ??
      formatToolSummary(rawPart.input);

    const callId =
      typeof rawPart.toolCallId === "string"
        ? rawPart.toolCallId
        : `${message.key}-${index}`;

    parts.push({
      key: callId,
      toolName,
      label,
      isRunning,
      isError,
      summary,
    });
  }
  return parts;
}

function formatShortDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}

function ThreadMessages({
  workspaceId,
  threadId,
  copiedId,
  onCopy,
}: {
  workspaceId: Id<"workspaces">;
  threadId: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const { results: messages, status, loadMore } = useUIMessages(
    api.crmAgent.listThreadMessages,
    { workspaceId, threadId },
    { initialNumItems: 50, stream: true },
  );

  if (status === "LoadingFirstPage") {
    return (
      <div className="text-muted-foreground flex flex-1 items-center justify-center gap-2 py-12 text-xs">
        <Loader2 className="size-4 animate-spin" />
        Loading conversation...
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center px-6 py-12 text-center text-xs">
        Start a conversation about your brands, creators, campaigns, or deals.
      </div>
    );
  }

  return (
    <>
      {status === "CanLoadMore" ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => loadMore(25)}
          >
            Load earlier messages
          </Button>
        </div>
      ) : null}
      {messages.map((message, index) => {
        const isUser = message.role === "user";
        const isStreaming = message.status === "streaming";
        const isLast = index === messages.length - 1;
        const toolParts = isUser ? [] : extractToolParts(message);
        const text = message.text ?? "";

        return (
          <MessageScrollerItem
            key={message.key}
            messageId={message.key}
            scrollAnchor={isLast}
          >
            <Message align={isUser ? "end" : "start"}>
              <MessageContent>
                {toolParts.length > 0 ? (
                  <Trace>
                    {toolParts.map((tool) => (
                      <TraceCollapsible key={tool.key}>
                        <TraceCollapsibleTrigger>
                          <TraceLine
                            status={
                              tool.isError
                                ? "error"
                                : tool.isRunning
                                  ? "running"
                                  : undefined
                            }
                          >
                            <TraceIcon>
                              {tool.isRunning ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-3.5" />
                              )}
                            </TraceIcon>
                            <TraceTitle>{tool.label}</TraceTitle>
                          </TraceLine>
                        </TraceCollapsibleTrigger>
                        {tool.summary ? (
                          <TraceCollapsibleContent>
                            {tool.summary}
                          </TraceCollapsibleContent>
                        ) : null}
                      </TraceCollapsible>
                    ))}
                  </Trace>
                ) : null}

                {text || isStreaming ? (
                  <Bubble
                    variant={isUser ? "default" : "ghost"}
                    align={isUser ? "end" : "start"}
                  >
                    <BubbleContent>
                      {text ? (
                        isUser ? (
                          <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {text}
                          </div>
                        ) : (
                          <CopilotMarkdown content={text} />
                        )
                      ) : (
                        <div className="text-muted-foreground flex items-center gap-2 text-xs">
                          <Loader2 className="size-3.5 animate-spin" />
                          Thinking...
                        </div>
                      )}
                    </BubbleContent>
                  </Bubble>
                ) : null}

                {!isUser && !isStreaming && text ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-foreground h-6 px-2 text-[11px]"
                      onClick={() => onCopy(message.key, text)}
                    >
                      {copiedId === message.key ? (
                        <>
                          <Check className="size-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                ) : null}
              </MessageContent>
            </Message>
          </MessageScrollerItem>
        );
      })}
    </>
  );
}

interface CopilotContextValue {
  open: boolean;
  setOpen: (open: boolean | ((current: boolean) => boolean)) => void;
  toggleOpen: () => void;
  showHistory: boolean;
  setShowHistory: (show: boolean | ((current: boolean) => boolean)) => void;
  historySearch: string;
  setHistorySearch: (value: string) => void;
  selectedThreadId: string | null;
  activeThread: ThreadItem | null;
  threads: ThreadItem[];
  recentThreads: ThreadItem[];
  isThreadsLoading: boolean;
  input: string;
  setInput: (value: string) => void;
  isSending: boolean;
  copiedId: string | null;
  renamingThreadId: string | null;
  renameValue: string;
  setRenameValue: (value: string) => void;
  isRenaming: boolean;
  handleNewChat: () => void;
  handleSelectThread: (threadId: string) => void;
  handleOpenHistory: () => void;
  handleStartRename: (thread: ThreadItem, event: React.MouseEvent) => void;
  handleCancelRename: () => void;
  handleConfirmRename: (threadId: string) => Promise<void>;
  handleDeleteThread: (
    threadId: string,
    event: React.MouseEvent,
  ) => Promise<void>;
  handleSubmit: (promptOverride?: string) => Promise<void>;
  handleCopy: (id: string, text: string) => void;
}

const DEFAULT_COPILOT_CONTEXT: CopilotContextValue = {
  open: false,
  setOpen: () => {},
  toggleOpen: () => {},
  showHistory: false,
  setShowHistory: () => {},
  historySearch: "",
  setHistorySearch: () => {},
  selectedThreadId: null,
  activeThread: null,
  threads: [],
  recentThreads: [],
  isThreadsLoading: false,
  input: "",
  setInput: () => {},
  isSending: false,
  copiedId: null,
  renamingThreadId: null,
  renameValue: "",
  setRenameValue: () => {},
  isRenaming: false,
  handleNewChat: () => {},
  handleSelectThread: () => {},
  handleOpenHistory: () => {},
  handleStartRename: () => {},
  handleCancelRename: () => {},
  handleConfirmRename: async () => {},
  handleDeleteThread: async () => {},
  handleSubmit: async () => {},
  handleCopy: () => {},
};

const CopilotContext = React.createContext<CopilotContextValue>(
  DEFAULT_COPILOT_CONTEXT,
);

export function useCopilot(): CopilotContextValue {
  return React.useContext(CopilotContext);
}

const RECENT_CHATS_PREVIEW_COUNT = 3;

export function CopilotProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspaceId } = useWorkspace();

  const isPortalRoute = Boolean(pathname?.startsWith("/portal"));
  const threadsResult = useQuery(
    api.crmAgent.listThreads,
    isAuthenticated && activeWorkspaceId && !isPortalRoute
      ? { workspaceId: activeWorkspaceId }
      : "skip",
  );
  const sendMessage = useMutation(api.crmAgent.sendMessage);
  const renameThread = useMutation(api.crmAgent.renameThread);
  const deleteThread = useMutation(api.crmAgent.deleteThread);

  const [open, setOpen] = React.useState(false);
  const [showHistory, setShowHistory] = React.useState(false);
  const [historySearch, setHistorySearch] = React.useState("");
  const [selectedThreadByWorkspace, setSelectedThreadByWorkspace] =
    React.useState<Record<string, string | null>>({});
  const [inputByWorkspace, setInputByWorkspace] = React.useState<
    Record<string, string>
  >({});
  const [renamingThreadId, setRenamingThreadId] = React.useState<string | null>(
    null,
  );
  const [renameValue, setRenameValue] = React.useState("");
  const [isRenaming, setIsRenaming] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const toggleOpen = React.useCallback(() => {
    setOpen((current) => !current);
  }, []);

  React.useEffect(() => {
    if (isPortalRoute) {
      return;
    }
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "j" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((current) => !current);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [isPortalRoute]);

  const workspaceKey = activeWorkspaceId ?? "";
  const selectedThreadId = workspaceKey
    ? (selectedThreadByWorkspace[workspaceKey] ?? null)
    : null;
  const input = workspaceKey ? (inputByWorkspace[workspaceKey] ?? "") : "";

  const setInput = React.useCallback(
    (value: string) => {
      if (!workspaceKey) return;
      setInputByWorkspace((current) => ({ ...current, [workspaceKey]: value }));
    },
    [workspaceKey],
  );

  const threads = React.useMemo(() => threadsResult ?? [], [threadsResult]);
  const isThreadsLoading = Boolean(
    isAuthenticated &&
      activeWorkspaceId &&
      !isPortalRoute &&
      threadsResult === undefined,
  );
  const recentThreads = React.useMemo(
    () => threads.slice(0, RECENT_CHATS_PREVIEW_COUNT),
    [threads],
  );
  const activeThread = selectedThreadId
    ? (threads.find((t) => t.threadId === selectedThreadId) ?? null)
    : null;

  const handleNewChat = React.useCallback(() => {
    if (workspaceKey) {
      setSelectedThreadByWorkspace((current) => ({
        ...current,
        [workspaceKey]: null,
      }));
      setInputByWorkspace((current) => ({ ...current, [workspaceKey]: "" }));
    }
    setShowHistory(false);
    setRenamingThreadId(null);
  }, [workspaceKey]);

  const handleSelectThread = React.useCallback(
    (threadId: string) => {
      if (workspaceKey) {
        setSelectedThreadByWorkspace((current) => ({
          ...current,
          [workspaceKey]: threadId,
        }));
      }
      setShowHistory(false);
      setRenamingThreadId(null);
    },
    [workspaceKey],
  );

  const handleOpenHistory = React.useCallback(() => {
    setShowHistory(true);
    setRenamingThreadId(null);
  }, []);

  const handleStartRename = React.useCallback(
    (thread: ThreadItem, event: React.MouseEvent) => {
      event.stopPropagation();
      setRenamingThreadId(thread.threadId);
      setRenameValue(thread.title);
    },
    [],
  );

  const handleCancelRename = React.useCallback(() => {
    setRenamingThreadId(null);
    setRenameValue("");
  }, []);

  const handleConfirmRename = React.useCallback(
    async (threadId: string) => {
      if (!activeWorkspaceId || isRenaming) return;
      const trimmed = renameValue.trim();
      if (!trimmed) {
        toast.error("Conversation title cannot be empty.");
        return;
      }
      setIsRenaming(true);
      try {
        await renameThread({
          workspaceId: activeWorkspaceId,
          threadId,
          title: trimmed,
        });
        setRenamingThreadId(null);
        setRenameValue("");
        toast.success("Conversation renamed.");
      } catch (error) {
        toast.error(
          getErrorMessage(
            error,
            "Could not rename conversation. Please try again.",
          ),
        );
      } finally {
        setIsRenaming(false);
      }
    },
    [activeWorkspaceId, isRenaming, renameThread, renameValue],
  );

  const handleDeleteThread = React.useCallback(
    async (threadId: string, event: React.MouseEvent) => {
      event.stopPropagation();
      if (!activeWorkspaceId) {
        return;
      }
      try {
        await deleteThread({
          workspaceId: activeWorkspaceId,
          threadId,
        });
        if (workspaceKey && selectedThreadId === threadId) {
          setSelectedThreadByWorkspace((current) => ({
            ...current,
            [workspaceKey]: null,
          }));
        }
        if (renamingThreadId === threadId) {
          setRenamingThreadId(null);
        }
        toast.success("Conversation deleted.");
      } catch (error) {
        toast.error(
          getErrorMessage(
            error,
            "Could not delete conversation. Please try again.",
          ),
        );
      }
    },
    [activeWorkspaceId, deleteThread, renamingThreadId, selectedThreadId, workspaceKey],
  );

  const handleSubmit = React.useCallback(
    async (promptOverride?: string) => {
      const prompt = (promptOverride ?? input).trim();
      if (!prompt || !activeWorkspaceId || isSending) {
        return;
      }

      setIsSending(true);
      if (!promptOverride && workspaceKey) {
        setInputByWorkspace((current) => ({ ...current, [workspaceKey]: "" }));
      }
      try {
        const response = await sendMessage({
          workspaceId: activeWorkspaceId,
          threadId: selectedThreadId ?? undefined,
          prompt,
        });
        if (workspaceKey) {
          setSelectedThreadByWorkspace((current) => ({
            ...current,
            [workspaceKey]: response.threadId,
          }));
        }
        setShowHistory(false);
      } catch (error) {
        if (!promptOverride && workspaceKey) {
          setInputByWorkspace((current) => ({
            ...current,
            [workspaceKey]: prompt,
          }));
        }
        toast.error(
          getErrorMessage(error, "Could not send message. Please try again."),
        );
      } finally {
        setIsSending(false);
      }
    },
    [activeWorkspaceId, input, isSending, selectedThreadId, sendMessage, workspaceKey],
  );

  const handleCopy = React.useCallback((id: string, text: string) => {
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopiedId(id);
        setTimeout(() => {
          setCopiedId((current) => (current === id ? null : current));
        }, 1600);
      },
      () => {
        toast.error("Could not copy message.");
      },
    );
  }, []);

  const contextValue = React.useMemo<CopilotContextValue>(
    () => ({
      open,
      setOpen,
      toggleOpen,
      showHistory,
      setShowHistory,
      historySearch,
      setHistorySearch,
      selectedThreadId,
      activeThread,
      threads,
      recentThreads,
      isThreadsLoading,
      input,
      setInput,
      isSending,
      copiedId,
      renamingThreadId,
      renameValue,
      setRenameValue,
      isRenaming,
      handleNewChat,
      handleSelectThread,
      handleOpenHistory,
      handleStartRename,
      handleCancelRename,
      handleConfirmRename,
      handleDeleteThread,
      handleSubmit,
      handleCopy,
    }),
    [
      open,
      toggleOpen,
      showHistory,
      historySearch,
      selectedThreadId,
      activeThread,
      threads,
      recentThreads,
      isThreadsLoading,
      input,
      setInput,
      isSending,
      copiedId,
      renamingThreadId,
      renameValue,
      isRenaming,
      handleNewChat,
      handleSelectThread,
      handleOpenHistory,
      handleStartRename,
      handleCancelRename,
      handleConfirmRename,
      handleDeleteThread,
      handleSubmit,
      handleCopy,
    ],
  );

  return (
    <CopilotContext.Provider value={contextValue}>
      {children}
    </CopilotContext.Provider>
  );
}

function CopilotPanelBody({
  showCloseButton,
  onClose,
}: {
  showCloseButton: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { activeWorkspaceId } = useWorkspace();
  const {
    showHistory,
    setShowHistory,
    historySearch,
    setHistorySearch,
    selectedThreadId,
    activeThread,
    threads,
    recentThreads,
    input,
    setInput,
    isSending,
    copiedId,
    renamingThreadId,
    renameValue,
    setRenameValue,
    isRenaming,
    handleNewChat,
    handleSelectThread,
    handleOpenHistory,
    handleStartRename,
    handleCancelRename,
    handleConfirmRename,
    handleDeleteThread,
    handleSubmit,
    handleCopy,
  } = useCopilot();

  const starterSuggestions = getStarterSuggestions(pathname ?? "/");

  const filteredThreads = React.useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    if (!query) return threads;
    return threads.filter((thread) =>
      thread.title.toLowerCase().includes(query),
    );
  }, [threads, historySearch]);

  const groupedHistory = React.useMemo(
    () => groupThreadsByRecency(filteredThreads),
    [filteredThreads],
  );

  const canSend = Boolean(activeWorkspaceId && input.trim() && !isSending);

  return (
    <>
      <div className="h-(--header-height) shrink-0 border-b px-4 flex items-center">
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {showHistory ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                onClick={() => {
                  setShowHistory(false);
                  handleCancelRename();
                }}
                aria-label="Back to conversation"
              >
                <ArrowLeft className="size-4" />
              </Button>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold">
                {showHistory
                  ? "Conversation history"
                  : activeThread
                    ? activeThread.title
                    : "Bloomshine Copilot"}
              </h2>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant={showHistory ? "secondary" : "outline"}
              size="sm"
              className="h-8 gap-1.5 px-2.5 text-xs"
              onClick={() => {
                setShowHistory((current) => !current);
                handleCancelRename();
              }}
              disabled={!activeWorkspaceId}
              aria-pressed={showHistory}
            >
              <History className="size-3.5 shrink-0" />
              <span>History</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8 shrink-0"
              onClick={handleNewChat}
              aria-label="New conversation"
              title="New conversation"
              disabled={!activeWorkspaceId}
            >
              <Plus className="size-4" />
            </Button>

            {showCloseButton ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground size-8 shrink-0"
                onClick={onClose}
                aria-label="Close Copilot panel"
                title="Close (⌘J)"
              >
                <X className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {!showHistory && activeWorkspaceId ? (
        <CrawlProgressStrip
          workspaceId={activeWorkspaceId}
          disabled={isSending}
          onSummarize={(prompt) => void handleSubmit(prompt)}
        />
      ) : null}

      {showHistory ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b px-4 py-3">
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
              <Input
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder="Search conversations..."
                className="h-9 pl-8 text-xs"
                aria-label="Search conversations"
              />
              {historySearch ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground absolute top-1/2 right-1 size-6 -translate-y-1/2"
                  onClick={() => setHistorySearch("")}
                  aria-label="Clear search"
                >
                  <X className="size-3" />
                </Button>
              ) : null}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {threads.length === 0 ? (
              <div className="text-muted-foreground flex flex-col items-center justify-center gap-2 py-16 text-center text-xs">
                <History className="size-5 opacity-60" />
                <p>No conversations yet.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleNewChat}
                >
                  Start your first chat
                </Button>
              </div>
            ) : groupedHistory.length === 0 ? (
              <div className="text-muted-foreground py-16 text-center text-xs">
                No conversations match &ldquo;{historySearch}&rdquo;.
              </div>
            ) : (
              <div className="space-y-5">
                {groupedHistory.map((group) => (
                  <section key={group.label} className="space-y-1.5">
                    <h3 className="text-muted-foreground px-2 text-[11px] font-medium tracking-wide uppercase">
                      {group.label}
                    </h3>
                    <div className="space-y-1">
                      {group.items.map((thread) => {
                        const isActive = thread.threadId === selectedThreadId;
                        const isEditingThis =
                          renamingThreadId === thread.threadId;

                        if (isEditingThis) {
                          return (
                            <form
                              key={thread.threadId}
                              onSubmit={(event) => {
                                event.preventDefault();
                                void handleConfirmRename(thread.threadId);
                              }}
                              className="bg-muted/60 flex items-center gap-1.5 rounded-md border px-2 py-1.5"
                            >
                              <Input
                                value={renameValue}
                                onChange={(event) =>
                                  setRenameValue(event.target.value)
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Escape") {
                                    handleCancelRename();
                                  }
                                }}
                                autoFocus
                                maxLength={120}
                                className="h-7 flex-1 text-xs"
                                aria-label="Conversation title"
                                disabled={isRenaming}
                              />
                              <Button
                                type="submit"
                                size="icon"
                                variant="ghost"
                                className="size-7 shrink-0"
                                disabled={isRenaming}
                                aria-label="Save title"
                              >
                                {isRenaming ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Check className="size-3.5" />
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-7 shrink-0"
                                onClick={handleCancelRename}
                                disabled={isRenaming}
                                aria-label="Cancel rename"
                              >
                                <X className="size-3.5" />
                              </Button>
                            </form>
                          );
                        }

                        return (
                          <div
                            key={thread.threadId}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleSelectThread(thread.threadId)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                handleSelectThread(thread.threadId);
                              }
                            }}
                            className={cn(
                              "group flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 transition-colors",
                              isActive
                                ? "bg-accent text-accent-foreground"
                                : "hover:bg-muted/70",
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium">
                                {thread.title}
                              </div>
                              <div className="text-muted-foreground text-[11px]">
                                {formatShortDate(thread.updatedAt)}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-foreground size-7"
                                aria-label={`Rename ${thread.title}`}
                                onClick={(event) =>
                                  handleStartRename(thread, event)
                                }
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive size-7"
                                aria-label={`Delete ${thread.title}`}
                                onClick={(event) =>
                                  void handleDeleteThread(
                                    thread.threadId,
                                    event,
                                  )
                                }
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="relative flex min-h-0 flex-1 flex-col">
            {!activeWorkspaceId ? (
              <div className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-center text-sm">
                Select a workspace to start chatting with Copilot.
              </div>
            ) : selectedThreadId ? (
              <MessageScrollerProvider autoScroll defaultScrollPosition="end">
                <MessageScroller className="flex-1">
                  <MessageScrollerViewport className="px-4 py-4">
                    <MessageScrollerContent>
                      <ThreadMessages
                        key={selectedThreadId}
                        workspaceId={activeWorkspaceId}
                        threadId={selectedThreadId}
                        copiedId={copiedId}
                        onCopy={handleCopy}
                      />
                    </MessageScrollerContent>
                  </MessageScrollerViewport>
                  <MessageScrollerButton direction="end" />
                </MessageScroller>
              </MessageScrollerProvider>
            ) : (
              <div className="flex flex-1 flex-col justify-between gap-6 overflow-y-auto px-5 py-6">
                <div className="my-auto flex flex-col gap-5">
                  <div className="text-sm font-semibold">
                    How can I help with revenue operations?
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                      Suggestions
                    </div>
                    {starterSuggestions.map((suggestion) => (
                      <Button
                        key={suggestion}
                        type="button"
                        variant="outline"
                        className="h-auto justify-start px-3 py-2.5 text-left text-xs font-normal whitespace-normal"
                        disabled={isSending}
                        onClick={() => void handleSubmit(suggestion)}
                      >
                        {suggestion}
                      </Button>
                    ))}
                  </div>
                </div>

                {recentThreads.length > 0 ? (
                  <div className="space-y-2 border-t pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                        Recent chats
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenHistory}
                        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-[11px] font-medium transition-colors"
                      >
                        <span>Chat history</span>
                        <ChevronRight className="size-3" />
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      {recentThreads.map((thread) => (
                        <button
                          key={thread.threadId}
                          type="button"
                          onClick={() => handleSelectThread(thread.threadId)}
                          className="hover:bg-muted/70 flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <MessageSquare className="text-muted-foreground size-3.5 shrink-0" />
                            <span className="truncate text-xs font-medium">
                              {thread.title}
                            </span>
                          </div>
                          <span className="text-muted-foreground shrink-0 text-[11px]">
                            {formatShortDate(thread.updatedAt)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div className="border-border shrink-0 border-t p-3">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >
              <InputGroup className="bg-card border-foreground/20 focus-within:border-ring focus-within:ring-ring/30 dark:bg-muted/40 dark:border-border rounded-lg border shadow-xs focus-within:ring-2">
                <InputGroupTextarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSubmit();
                    }
                  }}
                  placeholder="Ask about campaigns, deals, creators, or update records..."
                  disabled={!activeWorkspaceId || isSending}
                  rows={2}
                  className="px-3 pt-2.5 pb-1.5"
                />
                <InputGroupAddon align="block-end" className="px-3 pt-1 pb-2.5">
                  <span className="text-muted-foreground text-[11px]">
                    Enter to send, Shift+Enter for new line
                  </span>
                  <InputGroupButton
                    type="submit"
                    variant="default"
                    size="icon-xs"
                    disabled={!canSend}
                    aria-label="Send message"
                  >
                    {isSending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ArrowUp className="size-3.5" />
                    )}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
          </div>
        </>
      )}
    </>
  );
}

export function CopilotPanel() {
  const isMobile = useIsMobile();
  const { open, setOpen } = useCopilot();

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Bloomshine Copilot</SheetTitle>
            <SheetDescription>
              Bloomshine Copilot conversation panel
            </SheetDescription>
          </SheetHeader>
          <CopilotPanelBody
            showCloseButton={false}
            onClose={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      data-slot="copilot-panel"
      data-copilot={open ? "open" : "closed"}
      data-state={open ? "open" : "closed"}
      aria-label="Bloomshine Copilot"
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "hidden shrink-0 transition-[width,opacity] duration-200 ease-linear md:block",
        open
          ? "w-[26rem] opacity-100"
          : "pointer-events-none w-0 overflow-hidden opacity-0",
      )}
    >
      <div className="bg-background border-border sticky top-0 flex h-svh w-[26rem] flex-col overflow-hidden border-l">
        <CopilotPanelBody
          showCloseButton
          onClose={() => setOpen(false)}
        />
      </div>
    </aside>
  );
}
