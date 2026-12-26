"use client";

import { useUIMessages, type UIMessage } from "@convex-dev/agent/react";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  MessageSquare,
  MessageSquareText,
  Plus,
  Trash2,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace-context";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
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
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/format";

const STARTER_SUGGESTIONS = [
  "Which deals have overdue invoices and what is our projected margin?",
  "Summarize active campaigns and brand shortlist approval status",
  "Which vetted creators fit a new beauty or lifestyle campaign?",
  "Research a brand in my pipeline and save an outreach email draft",
] as const;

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
  lookupCreatorSocialProfile: "Fetching social profile",
  findVerifiedBrandEmail: "Verifying brand contact",
  lookupBrandMetaAds: "Inspecting active Meta ads",
  saveEmailDraft: "Saving email draft",
  createTask: "Creating task",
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
    if (typeof record.subject === "string" && record.subject.trim()) {
      return `Draft: ${record.subject.trim().slice(0, 140)}`;
    }
    if (typeof record.title === "string" && record.title.trim()) {
      return record.title.trim().slice(0, 140);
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
    return new Intl.DateTimeFormat(undefined, {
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
                    variant={isUser ? "default" : "muted"}
                    align={isUser ? "end" : "start"}
                  >
                    <BubbleContent>
                      {text ? (
                        <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {text}
                        </div>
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

export function CopilotDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();
  const threadsResult = useQuery(
    api.crmAgent.listThreads,
    open && activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );
  const sendMessage = useMutation(api.crmAgent.sendMessage);
  const deleteThread = useMutation(api.crmAgent.deleteThread);

  const [selectedThreadId, setSelectedThreadId] = React.useState<string | null>(
    null,
  );
  const [isNewDraft, setIsNewDraft] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const threads = React.useMemo(() => threadsResult ?? [], [threadsResult]);
  const effectiveThreadId = isNewDraft
    ? null
    : selectedThreadId && threads.some((t) => t.threadId === selectedThreadId)
      ? selectedThreadId
      : (threads[0]?.threadId ?? null);

  const activeThread = effectiveThreadId
    ? threads.find((t) => t.threadId === effectiveThreadId) ?? null
    : null;

  const handleNewChat = () => {
    setIsNewDraft(true);
    setSelectedThreadId(null);
    setInput("");
  };

  const handleSelectThread = (threadId: string) => {
    setIsNewDraft(false);
    setSelectedThreadId(threadId);
  };

  const handleDeleteThread = async (
    threadId: string,
    event: React.MouseEvent,
  ) => {
    event.stopPropagation();
    if (!activeWorkspaceId) {
      return;
    }
    try {
      await deleteThread({
        workspaceId: activeWorkspaceId,
        threadId,
      });
      if (effectiveThreadId === threadId) {
        setSelectedThreadId(null);
        setIsNewDraft(false);
      }
      toast.success("Conversation deleted.");
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not delete conversation. Please try again."),
      );
    }
  };

  const handleSubmit = async (promptOverride?: string) => {
    const prompt = (promptOverride ?? input).trim();
    if (!prompt || !activeWorkspaceId || isSending) {
      return;
    }

    setIsSending(true);
    if (!promptOverride) {
      setInput("");
    }
    try {
      const response = await sendMessage({
        workspaceId: activeWorkspaceId,
        threadId: effectiveThreadId ?? undefined,
        prompt,
      });
      setIsNewDraft(false);
      setSelectedThreadId(response.threadId);
    } catch (error) {
      if (!promptOverride) {
        setInput(prompt);
      }
      toast.error(
        getErrorMessage(error, "Could not send message. Please try again."),
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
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
  };

  const canSend = Boolean(activeWorkspaceId && input.trim() && !isSending);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        <SheetHeader className="border-b px-4 py-3 pr-12">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <SheetTitle className="flex items-center gap-2 text-base">
                <MessageSquareText className="text-primary size-4 shrink-0" />
                <span className="truncate">Bloomshine Copilot</span>
              </SheetTitle>
              <SheetDescription className="truncate text-xs">
                {activeWorkspace?.name
                  ? `Workspace: ${activeWorkspace.name}`
                  : "Ask across your brands, creators, campaigns, and deals"}
              </SheetDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 max-w-44 gap-1 px-2.5 text-xs"
                    disabled={!activeWorkspaceId}
                  >
                    <MessageSquare className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {activeThread ? activeThread.title : "New chat"}
                    </span>
                    <ChevronDown className="size-3 shrink-0 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuLabel className="text-xs">
                    Recent conversations
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {threads.length === 0 ? (
                    <div className="text-muted-foreground px-2 py-3 text-center text-xs">
                      No conversations yet
                    </div>
                  ) : (
                    threads.map((thread) => (
                      <DropdownMenuItem
                        key={thread.threadId}
                        className="flex items-center justify-between gap-2"
                        onSelect={() => handleSelectThread(thread.threadId)}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium">
                            {thread.title}
                          </div>
                          <div className="text-muted-foreground text-[11px]">
                            {formatShortDate(thread.updatedAt)}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-6 shrink-0"
                          aria-label={`Delete ${thread.title}`}
                          onClick={(event) =>
                            void handleDeleteThread(thread.threadId, event)
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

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
            </div>
          </div>
        </SheetHeader>

        <div className="relative flex min-h-0 flex-1 flex-col">
          {!activeWorkspaceId ? (
            <div className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-center text-sm">
              Select a workspace to start chatting with Copilot.
            </div>
          ) : effectiveThreadId ? (
            <MessageScrollerProvider autoScroll defaultScrollPosition="end">
              <MessageScroller className="flex-1">
                <MessageScrollerViewport className="px-4 py-4">
                  <MessageScrollerContent>
                    <ThreadMessages
                      key={effectiveThreadId}
                      workspaceId={activeWorkspaceId}
                      threadId={effectiveThreadId}
                      copiedId={copiedId}
                      onCopy={handleCopy}
                    />
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton direction="end" />
              </MessageScroller>
            </MessageScrollerProvider>
          ) : (
            <div className="flex flex-1 flex-col justify-center gap-5 overflow-y-auto px-5 py-8">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <MessageSquareText className="text-primary size-4" />
                  How can I help with revenue operations?
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Ask about active campaigns, overdue invoices, creator fit, or
                  brand research. I can also save outreach email drafts and
                  follow-up tasks for your review.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                  Suggestions
                </div>
                {STARTER_SUGGESTIONS.map((suggestion) => (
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
          )}
        </div>

        <div className="border-t p-3">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          >
            <InputGroup>
              <InputGroupTextarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder="Ask about campaigns, deals, creators, or draft outreach..."
                disabled={!activeWorkspaceId || isSending}
                rows={2}
              />
              <InputGroupAddon align="block-end">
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
      </SheetContent>
    </Sheet>
  );
}
