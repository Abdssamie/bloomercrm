"use client";

import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from "convex/react";
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  GripVertical,
  Handshake,
  LayoutGrid,
  List,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Trash2,
} from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
import { CrmEmptyState, WorkspaceAuthGate } from "@/components/crm/empty-state";
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
} from "@/components/reui/kanban";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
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
import type { TaskPriority, TaskStatus } from "@/convex/lib/validators";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  optionalString,
} from "@/lib/format";

type ViewMode = "kanban" | "list";
type TaskDoc = Doc<"tasks">;

interface CampaignOption {
  _id: Id<"campaigns">;
  title: string;
}

interface DealOption {
  _id: Id<"deals">;
  name: string;
}

interface MemberOption {
  userId: Id<"users">;
  name: string;
  email: string;
}

interface TaskFormBodyProps {
  workspaceId: Id<"workspaces">;
  task: TaskDoc | null;
  defaultStatus: TaskStatus;
  campaigns: CampaignOption[];
  deals: DealOption[];
  members: MemberOption[];
  onClose: () => void;
}

function TaskFormBody({
  workspaceId,
  task,
  defaultStatus,
  campaigns,
  deals,
  members,
  onClose,
}: TaskFormBodyProps) {
  const createTask = useMutation(api.tasks.create);
  const updateTask = useMutation(api.tasks.update);

  const [title, setTitle] = useState(task?.title ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "normal",
  );
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [assigneeId, setAssigneeId] = useState<string>(
    task?.assigneeUserId ?? "none",
  );
  const [campaignId, setCampaignId] = useState<string>(
    task?.campaignId ?? "none",
  );
  const [dealId, setDealId] = useState<string>(task?.dealId ?? "none");
  const [body, setBody] = useState(task?.body ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error("Task title is required");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        workspaceId,
        title: trimmedTitle,
        status,
        priority,
        dueDate: optionalString(dueDate),
        body: optionalString(body),
        assigneeUserId:
          assigneeId !== "none" ? (assigneeId as Id<"users">) : undefined,
        campaignId:
          campaignId !== "none" ? (campaignId as Id<"campaigns">) : undefined,
        dealId: dealId !== "none" ? (dealId as Id<"deals">) : undefined,
      };

      if (task) {
        type TaskClearable =
          | "campaignId"
          | "dealId"
          | "assigneeUserId"
          | "dueDate"
          | "body";
        const clearFields: TaskClearable[] = [];
        const checks: Array<[TaskClearable, unknown, unknown]> = [
          ["campaignId", task.campaignId, payload.campaignId],
          ["dealId", task.dealId, payload.dealId],
          ["assigneeUserId", task.assigneeUserId, payload.assigneeUserId],
          ["dueDate", task.dueDate, payload.dueDate],
          ["body", task.body, payload.body],
        ];
        for (const [key, prevValue, nextValue] of checks) {
          if (prevValue !== undefined && nextValue === undefined) {
            clearFields.push(key);
          }
        }
        await updateTask({
          ...payload,
          taskId: task._id,
          clearFields: clearFields.length > 0 ? clearFields : undefined,
        });
        toast.success("Task updated");
      } else {
        await createTask(payload);
        toast.success("Task created");
      }
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save task"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <SheetHeader>
        <SheetTitle>{task ? "Edit task" : "New task"}</SheetTitle>
        <SheetDescription>
          Track follow-ups across campaigns, deals, and team members.
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <div className="space-y-2">
          <Label htmlFor="task-title">Title *</Label>
          <Input
            id="task-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Send signed brief to creator"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="task-status">Status</Label>
            <Select
              value={status}
              onValueChange={(value) => setStatus(value as TaskStatus)}
            >
              <SelectTrigger id="task-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASK_STATUSES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="task-priority">Priority</Label>
            <Select
              value={priority}
              onValueChange={(value) => setPriority(value as TaskPriority)}
            >
              <SelectTrigger id="task-priority">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASK_PRIORITIES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="task-due-date">Due date</Label>
            <Input
              id="task-due-date"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="task-assignee">Assignee</Label>
            <Select value={assigneeId} onValueChange={setAssigneeId}>
              <SelectTrigger id="task-assignee">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {members.map((member) => (
                  <SelectItem key={member.userId} value={member.userId}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="task-campaign">Campaign</Label>
          <Select value={campaignId} onValueChange={setCampaignId}>
            <SelectTrigger id="task-campaign">
              <SelectValue placeholder="No campaign" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No campaign</SelectItem>
              {campaigns.map((campaign) => (
                <SelectItem key={campaign._id} value={campaign._id}>
                  {campaign.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="task-deal">Deal</Label>
          <Select value={dealId} onValueChange={setDealId}>
            <SelectTrigger id="task-deal">
              <SelectValue placeholder="No deal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No deal</SelectItem>
              {deals.map((deal) => (
                <SelectItem key={deal._id} value={deal._id}>
                  {deal.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="task-body">Notes</Label>
          <Textarea
            id="task-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Add context, links, or checklist details..."
            className="min-h-[120px]"
          />
        </div>
      </div>

      <SheetFooter className="border-t sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : task ? "Save changes" : "Create task"}
        </Button>
      </SheetFooter>
    </form>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ColumnStatusIcon({ status }: { status: TaskStatus }) {
  if (status === "done") {
    return <CheckCircle2 className="text-primary size-4 shrink-0" />;
  }
  if (status === "in_progress") {
    return <Clock className="text-muted-foreground size-4 shrink-0" />;
  }
  return <Circle className="text-muted-foreground size-4 shrink-0" />;
}

interface ReuiTaskCardContentProps {
  task: TaskDoc;
  effectiveStatus: TaskStatus;
  assigneeName?: string;
  campaignTitle?: string;
  dealName?: string;
  isOverlay?: boolean;
  onMoveStatus?: (status: TaskStatus) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDueState(
  dueDate: string | undefined,
  status: TaskStatus,
): "overdue" | "today" | "upcoming" | "done" | "none" {
  if (!dueDate) {
    return "none";
  }
  if (status === "done") {
    return "done";
  }
  const today = getTodayIso();
  if (dueDate < today) {
    return "overdue";
  }
  if (dueDate === today) {
    return "today";
  }
  return "upcoming";
}

function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const config =
    priority === "urgent"
      ? {
          icon: AlertCircle,
          variant: "destructive" as const,
          className: "gap-1 px-2 py-0.5 text-[11px] font-medium",
        }
      : priority === "high"
        ? {
            icon: SignalHigh,
            variant: "outline" as const,
            className:
              "border-primary/40 text-primary bg-primary/5 gap-1 px-2 py-0.5 text-[11px] font-medium",
          }
        : priority === "low"
          ? {
              icon: SignalLow,
              variant: "secondary" as const,
              className:
                "text-muted-foreground gap-1 px-2 py-0.5 text-[11px] font-normal",
            }
          : {
              icon: SignalMedium,
              variant: "outline" as const,
              className:
                "text-muted-foreground gap-1 px-2 py-0.5 text-[11px] font-normal",
            };

  const Icon = config.icon;
  const label = formatEnumLabel(priority);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant={config.variant}
          className={config.className}
          aria-label={`Priority: ${label}`}
        >
          <Icon className="size-3 shrink-0" />
          <span>{label}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="top">Priority: {label}</TooltipContent>
    </Tooltip>
  );
}

function DueDateMeta({
  dueDate,
  status,
}: {
  dueDate: string | undefined;
  status: TaskStatus;
}) {
  if (!dueDate) {
    return <span className="text-muted-foreground/70 text-[11px]">No due date</span>;
  }

  const dueState = getDueState(dueDate, status);
  const formatted = formatDate(dueDate);

  if (dueState === "overdue") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="text-destructive inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap tabular-nums">
            <CalendarClock className="size-3 shrink-0" />
            <span>{formatted}</span>
            <span className="sr-only"> (Overdue)</span>
            <span aria-hidden="true">· Overdue</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">Due date passed ({formatted})</TooltipContent>
      </Tooltip>
    );
  }

  if (dueState === "today") {
    return (
      <span className="text-primary inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap tabular-nums">
        <Calendar className="size-3 shrink-0" />
        <span>Due today</span>
      </span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time className="text-muted-foreground inline-flex items-center gap-1 text-[11px] whitespace-nowrap tabular-nums">
          <Calendar className="size-3 shrink-0" />
          <span>{formatted}</span>
        </time>
      </TooltipTrigger>
      <TooltipContent side="top">Due date: {formatted}</TooltipContent>
    </Tooltip>
  );
}

function ReuiTaskCardContent({
  task,
  effectiveStatus,
  assigneeName,
  campaignTitle,
  dealName,
  isOverlay = false,
  onMoveStatus,
  onEdit,
  onDelete,
}: ReuiTaskCardContentProps) {
  return (
    <Frame variant="ghost" spacing="xs" className="p-0">
      <FramePanel
        className={
          isOverlay
            ? "border-primary/40 space-y-2.5 p-3 shadow-lg"
            : "hover:border-primary/40 space-y-2.5 p-3 text-left transition-all hover:shadow-xs"
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-1.5">
            {isOverlay ? (
              <GripVertical className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
            ) : (
              <KanbanItemHandle
                aria-label={`Drag ${task.title}`}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -ml-1 mt-0.5 inline-flex size-5 shrink-0 cursor-grab items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none active:cursor-grabbing"
              >
                <GripVertical className="size-3.5" aria-hidden="true" />
              </KanbanItemHandle>
            )}
            {!isOverlay && onEdit ? (
              <button
                type="button"
                onClick={onEdit}
                className="hover:text-primary focus-visible:ring-ring/50 min-w-0 flex-1 rounded text-left text-sm leading-snug font-medium focus-visible:ring-2 focus-visible:outline-none"
              >
                {task.title}
              </button>
            ) : (
              <p className="min-w-0 flex-1 text-sm leading-snug font-medium">
                {task.title}
              </p>
            )}
          </div>
          {!isOverlay && onMoveStatus && onEdit && onDelete ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-foreground -mt-0.5 -mr-1 size-6 shrink-0"
                  aria-label={`Actions for ${task.title}`}
                >
                  <MoreHorizontal className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Move to</DropdownMenuLabel>
                {TASK_STATUSES.map((target) => (
                  <DropdownMenuItem
                    key={target}
                    disabled={target === effectiveStatus}
                    onSelect={() => onMoveStatus(target)}
                  >
                    {formatEnumLabel(target)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil className="size-4" />
                  Edit task
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={onDelete}
                >
                  <Trash2 className="size-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        {task.body ? (
          <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
            {task.body}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={task.priority} />

          {campaignTitle ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="bg-muted/70 text-muted-foreground inline-flex max-w-[160px] items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]">
                  <Megaphone className="size-3 shrink-0" />
                  <span className="truncate">{campaignTitle}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">
                Campaign: {campaignTitle}
              </TooltipContent>
            </Tooltip>
          ) : null}

          {dealName ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="bg-muted/70 text-muted-foreground inline-flex max-w-[160px] items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]">
                  <Handshake className="size-3 shrink-0" />
                  <span className="truncate">{dealName}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">Deal: {dealName}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        <div className="text-muted-foreground flex items-center justify-between gap-2 border-t pt-2 text-xs">
          {assigneeName ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex min-w-0 items-center gap-1.5">
                  <Avatar className="size-5 shrink-0">
                    <AvatarFallback className="text-[9px] font-medium">
                      {getInitials(assigneeName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate text-[11px]">{assigneeName}</span>
                </div>
              </TooltipTrigger>
              <TooltipContent side="top">
                Assignee: {assigneeName}
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="text-muted-foreground/70 text-[11px]">
              Unassigned
            </span>
          )}
          <DueDateMeta dueDate={task.dueDate} status={effectiveStatus} />
        </div>
      </FramePanel>
    </Frame>
  );
}

export function TasksView() {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { activeWorkspaceId, isLoading: isWorkspaceLoading } = useWorkspace();

  const [viewMode, setViewMode] = useState<ViewMode>("kanban");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [campaignFilter, setCampaignFilter] = useState<string>("all");
  const [dealFilter, setDealFilter] = useState<string>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskDoc | null>(null);
  const [defaultNewStatus, setDefaultNewStatus] = useState<TaskStatus>("todo");
  const [formKey, setFormKey] = useState(0);

  const [deletingTask, setDeletingTask] = useState<TaskDoc | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [optimisticStatuses, setOptimisticStatuses] = useState<
    Record<string, TaskStatus>
  >({});

  const updateTask = useMutation(api.tasks.update);
  const removeTask = useMutation(api.tasks.remove);

  const options = useQuery(
    api.workspaceData.getOptions,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );

  const queryArgs = useMemo(() => {
    if (!activeWorkspaceId) {
      return "skip" as const;
    }
    return {
      workspaceId: activeWorkspaceId,
      status:
        viewMode === "list" && statusFilter !== "all"
          ? (statusFilter as TaskStatus)
          : undefined,
      campaignId:
        campaignFilter !== "all"
          ? (campaignFilter as Id<"campaigns">)
          : undefined,
      dealId:
        dealFilter !== "all" ? (dealFilter as Id<"deals">) : undefined,
    };
  }, [activeWorkspaceId, viewMode, statusFilter, campaignFilter, dealFilter]);

  const {
    results: rawTasks,
    status: paginationStatus,
    loadMore,
  } = usePaginatedQuery(api.tasks.list, queryArgs, {
    initialNumItems: 50,
  });

  const campaignMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const campaign of options?.campaigns ?? []) {
      map.set(campaign._id, campaign.title);
    }
    return map;
  }, [options]);

  const dealMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const deal of options?.deals ?? []) {
      map.set(deal._id, deal.name);
    }
    return map;
  }, [options]);

  const memberMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of options?.members ?? []) {
      map.set(member.userId, member.name);
    }
    return map;
  }, [options]);

  // Apply secondary filter constraints in render because backend indexes prioritize dealId > campaignId > status.
  const tasks = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return rawTasks.filter((task) => {
      if (normalizedSearch) {
        const haystack = `${task.title} ${task.body ?? ""}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) {
          return false;
        }
      }
      if (priorityFilter !== "all" && task.priority !== priorityFilter) {
        return false;
      }
      if (campaignFilter !== "all" && task.campaignId !== campaignFilter) {
        return false;
      }
      if (dealFilter !== "all" && task.dealId !== dealFilter) {
        return false;
      }
      if (
        viewMode === "list" &&
        statusFilter !== "all" &&
        task.status !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [
    rawTasks,
    searchTerm,
    priorityFilter,
    campaignFilter,
    dealFilter,
    statusFilter,
    viewMode,
  ]);

  const columns = useMemo(() => {
    const grouped: Record<string, TaskDoc[]> = {
      todo: [],
      in_progress: [],
      done: [],
    };
    for (const task of tasks) {
      const effectiveStatus = optimisticStatuses[task._id] ?? task.status;
      grouped[effectiveStatus].push(task);
    }
    return grouped;
  }, [tasks, optimisticStatuses]);

  const tasksById = useMemo(() => {
    const map = new Map<string, TaskDoc>();
    for (const task of tasks) {
      map.set(task._id, task);
    }
    return map;
  }, [tasks]);

  const openCreateSheet = (initialStatus: TaskStatus = "todo") => {
    setEditingTask(null);
    setDefaultNewStatus(initialStatus);
    setFormKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const openEditSheet = (task: TaskDoc) => {
    setEditingTask(task);
    setFormKey((prev) => prev + 1);
    setSheetOpen(true);
  };

  const handleStatusMove = async (task: TaskDoc, nextStatus: TaskStatus) => {
    if (!activeWorkspaceId || task.status === nextStatus) {
      return;
    }
    setOptimisticStatuses((prev) => ({ ...prev, [task._id]: nextStatus }));
    try {
      await updateTask({
        workspaceId: activeWorkspaceId,
        taskId: task._id,
        status: nextStatus,
      });
      toast.success(`Moved to ${formatEnumLabel(nextStatus)}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update task status"));
    } finally {
      setOptimisticStatuses((prev) => {
        const next = { ...prev };
        delete next[task._id];
        return next;
      });
    }
  };

  const handleKanbanMove = (details: {
    activeContainer: string;
    activeIndex: number;
    overContainer: string;
    overIndex: number;
  }) => {
    const { activeContainer, activeIndex, overContainer } = details;
    if (
      activeContainer === overContainer ||
      (overContainer !== "todo" &&
        overContainer !== "in_progress" &&
        overContainer !== "done")
    ) {
      return;
    }
    const sourceItems = columns[activeContainer];
    const movedTask = sourceItems?.[activeIndex];
    if (!movedTask) {
      return;
    }
    void handleStatusMove(movedTask, overContainer);
  };

  const handleConfirmDelete = async () => {
    if (!activeWorkspaceId || !deletingTask) {
      return;
    }
    setDeleting(true);
    try {
      await removeTask({
        workspaceId: activeWorkspaceId,
        taskId: deletingTask._id,
      });
      toast.success("Task deleted");
      setDeletingTask(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete task"));
    } finally {
      setDeleting(false);
    }
  };

  if (isAuthLoading || isWorkspaceLoading) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-full max-w-xl" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <WorkspaceAuthGate
        returnTo="/tasks"
        description="Sign in to manage campaign and deal tasks."
      />
    );
  }

  if (!activeWorkspaceId) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const isLoadingFirstPage = paginationStatus === "LoadingFirstPage";
  const hasActiveFilters =
    searchTerm.trim().length > 0 ||
    priorityFilter !== "all" ||
    campaignFilter !== "all" ||
    dealFilter !== "all" ||
    (viewMode === "list" && statusFilter !== "all");

  const clearAllFilters = () => {
    setSearchTerm("");
    setPriorityFilter("all");
    setStatusFilter("all");
    setCampaignFilter("all");
    setDealFilter("all");
  };

  return (
    <TooltipProvider delayDuration={200}>
    <div className="space-y-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 xl:flex-nowrap">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={viewMode}
            onValueChange={(value) => {
              if (value === "kanban" || value === "list") {
                setViewMode(value);
              }
            }}
            variant="outline"
            size="sm"
            aria-label="Task view mode"
          >
            <ToggleGroupItem value="kanban" aria-label="Kanban view">
              <LayoutGrid className="size-4" />
              Kanban
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="List view">
              <List className="size-4" />
              List
            </ToggleGroupItem>
          </ToggleGroup>

          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search tasks..."
              className="h-9 w-[155px] pl-8 text-sm"
              aria-label="Search tasks"
            />
          </div>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-9 w-[132px]" aria-label="Filter by priority">
              <SelectValue placeholder="All priorities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              {TASK_PRIORITIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {formatEnumLabel(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {viewMode === "list" ? (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-[130px]" aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {TASK_STATUSES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatEnumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <Select value={campaignFilter} onValueChange={setCampaignFilter}>
            <SelectTrigger
              className="h-9 w-[145px] overflow-hidden [&>span]:truncate"
              aria-label="Filter by campaign"
            >
              <SelectValue placeholder="All campaigns" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All campaigns</SelectItem>
              {(options?.campaigns ?? []).map((campaign) => (
                <SelectItem key={campaign._id} value={campaign._id}>
                  {campaign.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={dealFilter} onValueChange={setDealFilter}>
            <SelectTrigger
              className="h-9 w-[145px] overflow-hidden [&>span]:truncate"
              aria-label="Filter by deal"
            >
              <SelectValue placeholder="All deals" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All deals</SelectItem>
              {(options?.deals ?? []).map((deal) => (
                <SelectItem key={deal._id} value={deal._id}>
                  {deal.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters ? (
            <Button variant="ghost" size="sm" onClick={clearAllFilters}>
              Reset
            </Button>
          ) : null}
        </div>

        <Button className="shrink-0" onClick={() => openCreateSheet()}>
          <Plus className="size-4" />
          New task
        </Button>
      </div>

      {isLoadingFirstPage ? (
        viewMode === "kanban" ? (
          <div className="grid gap-4 md:grid-cols-3">
            {TASK_STATUSES.map((col) => (
              <Skeleton key={col} className="h-80 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <Skeleton className="h-64 w-full rounded-lg" />
        )
      ) : tasks.length === 0 ? (
        <CrmEmptyState
          icon={CheckSquare}
          title={hasActiveFilters ? "No matching tasks" : "No tasks yet"}
          description={
            hasActiveFilters
              ? "Try adjusting or clearing your filters to see more tasks."
              : "Create a task to track campaign deliverables, creator outreach, or deal follow-ups."
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={clearAllFilters}>
                Clear filters
              </Button>
            ) : (
              <Button onClick={() => openCreateSheet()}>
                <Plus className="size-4" />
                New task
              </Button>
            )
          }
        />
      ) : viewMode === "kanban" ? (
        <Kanban
          value={columns}
          onValueChange={() => {}}
          getItemValue={(item) => item._id}
          onMove={handleKanbanMove}
        >
          <KanbanBoard className="grid auto-rows-fr gap-4 md:grid-cols-3">
            {TASK_STATUSES.map((columnStatus) => {
              const columnTasks = columns[columnStatus] ?? [];
              return (
                <KanbanColumn key={columnStatus} value={columnStatus}>
                  <Frame stacked spacing="sm" className="h-full min-h-[300px]">
                    <FrameHeader className="flex-row items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ColumnStatusIcon status={columnStatus} />
                        <FrameTitle className="text-sm font-semibold">
                          {formatEnumLabel(columnStatus)}
                        </FrameTitle>
                        <Badge
                          variant="secondary"
                          className="h-5 min-w-5 justify-center px-1.5 font-mono text-[11px] tabular-nums"
                        >
                          {columnTasks.length}
                        </Badge>
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={`Add task to ${formatEnumLabel(columnStatus)}`}
                            onClick={() => openCreateSheet(columnStatus)}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          Add task to {formatEnumLabel(columnStatus)}
                        </TooltipContent>
                      </Tooltip>
                    </FrameHeader>

                    <KanbanColumnContent
                      value={columnStatus}
                      className="flex flex-1 flex-col gap-2 p-1.5 pt-0"
                    >
                      {columnTasks.length === 0 ? (
                        <div className="text-muted-foreground flex min-h-[140px] flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-6 text-center text-xs">
                          <span>Drop a task here</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground hover:text-foreground h-7 px-2 text-xs"
                            onClick={() => openCreateSheet(columnStatus)}
                          >
                            <Plus className="size-3.5" />
                            Add task
                          </Button>
                        </div>
                      ) : (
                        columnTasks.map((task) => {
                          const effectiveStatus =
                            optimisticStatuses[task._id] ?? task.status;
                          return (
                            <KanbanItem key={task._id} value={task._id}>
                              <ReuiTaskCardContent
                                task={task}
                                effectiveStatus={effectiveStatus}
                                assigneeName={
                                  task.assigneeUserId
                                    ? memberMap.get(task.assigneeUserId)
                                    : undefined
                                }
                                campaignTitle={
                                  task.campaignId
                                    ? campaignMap.get(task.campaignId)
                                    : undefined
                                }
                                dealName={
                                  task.dealId
                                    ? dealMap.get(task.dealId)
                                    : undefined
                                }
                                onMoveStatus={(target) => {
                                  void handleStatusMove(task, target);
                                }}
                                onEdit={() => openEditSheet(task)}
                                onDelete={() => setDeletingTask(task)}
                              />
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

          <KanbanOverlay>
            {({ value }) => {
              const overlayTask = tasksById.get(String(value));
              if (!overlayTask) {
                return null;
              }
              return (
                <ReuiTaskCardContent
                  task={overlayTask}
                  effectiveStatus={
                    optimisticStatuses[overlayTask._id] ?? overlayTask.status
                  }
                  assigneeName={
                    overlayTask.assigneeUserId
                      ? memberMap.get(overlayTask.assigneeUserId)
                      : undefined
                  }
                  campaignTitle={
                    overlayTask.campaignId
                      ? campaignMap.get(overlayTask.campaignId)
                      : undefined
                  }
                  dealName={
                    overlayTask.dealId
                      ? dealMap.get(overlayTask.dealId)
                      : undefined
                  }
                  isOverlay
                />
              );
            }}
          </KanbanOverlay>
        </Kanban>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead className="w-[155px]">Status</TableHead>
                <TableHead className="w-[110px]">Priority</TableHead>
                <TableHead className="w-[130px]">Due date</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Campaign / Deal</TableHead>
                <TableHead className="w-[96px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.map((task) => {
                const assigneeName = task.assigneeUserId
                  ? memberMap.get(task.assigneeUserId) ?? "—"
                  : "—";
                const campaignTitle = task.campaignId
                  ? campaignMap.get(task.campaignId)
                  : undefined;
                const dealName = task.dealId ? dealMap.get(task.dealId) : undefined;

                return (
                  <TableRow key={task._id}>
                    <TableCell className="max-w-[260px] truncate font-medium">
                      {task.title}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={task.status}
                        onValueChange={(value) => {
                          void handleStatusMove(task, value as TaskStatus);
                        }}
                      >
                        <SelectTrigger
                          className="h-8 w-[140px]"
                          aria-label={`Status for ${task.title}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TASK_STATUSES.map((item) => (
                            <SelectItem key={item} value={item}>
                              {formatEnumLabel(item)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <PriorityBadge priority={task.priority} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <DueDateMeta dueDate={task.dueDate} status={task.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {assigneeName}
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-[240px]">
                      {campaignTitle || dealName ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {campaignTitle ? (
                            <span
                              title={`Campaign: ${campaignTitle}`}
                              className="bg-muted/70 inline-flex max-w-[140px] items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
                            >
                              <Megaphone className="size-3 shrink-0" />
                              <span className="truncate">{campaignTitle}</span>
                            </span>
                          ) : null}
                          {dealName ? (
                            <span
                              title={`Deal: ${dealName}`}
                              className="bg-muted/70 inline-flex max-w-[140px] items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
                            >
                              <Handshake className="size-3 shrink-0" />
                              <span className="truncate">{dealName}</span>
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Edit ${task.title}`}
                          onClick={() => openEditSheet(task)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-8"
                          aria-label={`Delete ${task.title}`}
                          onClick={() => setDeletingTask(task)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {paginationStatus === "CanLoadMore" || paginationStatus === "LoadingMore" ? (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            onClick={() => loadMore(50)}
            disabled={paginationStatus === "LoadingMore"}
          >
            {paginationStatus === "LoadingMore" ? "Loading..." : "Load more"}
          </Button>
        </div>
      ) : null}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-lg">
          {sheetOpen ? (
            <TaskFormBody
              key={`${editingTask?._id ?? "new"}-${defaultNewStatus}-${formKey}`}
              workspaceId={activeWorkspaceId}
              task={editingTask}
              defaultStatus={defaultNewStatus}
              campaigns={options?.campaigns ?? []}
              deals={options?.deals ?? []}
              members={options?.members ?? []}
              onClose={() => setSheetOpen(false)}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={deletingTask !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingTask(null);
          }
        }}
        title="Delete task"
        description={`Are you sure you want to delete "${deletingTask?.title ?? ""}"? This action cannot be undone.`}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        loading={deleting}
      />
    </div>
    </TooltipProvider>
  );
}
