"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { Command as CommandPrimitive } from "cmdk";
import {
  Building2,
  CheckSquare,
  FileCode2,
  FileText,
  Globe,
  Handshake,
  Inbox,
  LayoutDashboard,
  Loader2,
  Mail,
  Megaphone,
  Search,
  Send,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { StatusBadge } from "@/components/crm/status-badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useWorkspace } from "@/components/workspace-context";
import { api } from "@/convex/_generated/api";
import { formatEnumLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const Command = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={cn(
      "bg-popover text-popover-foreground flex h-full w-full flex-col overflow-hidden rounded-xl",
      className,
    )}
    {...props}
  />
));
Command.displayName = CommandPrimitive.displayName;

const CommandInput = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Input
    ref={ref}
    className={cn(
      "placeholder:text-muted-foreground border-border mb-2 flex h-12 w-full border-b bg-transparent px-4 py-3 text-sm outline-none",
      className,
    )}
    {...props}
  />
));
CommandInput.displayName = CommandPrimitive.Input.displayName;

const CommandList = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    className={cn(
      "max-h-[420px] overflow-x-hidden overflow-y-auto pb-2",
      className,
    )}
    {...props}
  />
));
CommandList.displayName = CommandPrimitive.List.displayName;

const CommandGroup = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      "[&_[cmdk-group-heading]]:text-muted-foreground overflow-hidden px-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&:not(:first-child)]:mt-2",
      className,
    )}
    {...props}
  />
));
CommandGroup.displayName = CommandPrimitive.Group.displayName;

const CommandItem = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={cn(
      "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground text-foreground relative flex h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm transition-colors outline-none select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
      className,
    )}
    {...props}
  />
));
CommandItem.displayName = CommandPrimitive.Item.displayName;

interface SearchItem {
  title: string;
  url: string;
  group: string;
  icon: LucideIcon;
}

const SEARCH_ITEMS: SearchItem[] = [
  { title: "Overview", url: "/dashboard", group: "Workspace", icon: LayoutDashboard },
  { title: "Brands", url: "/brands", group: "Workspace", icon: Building2 },
  { title: "Campaigns", url: "/campaigns", group: "Workspace", icon: Megaphone },
  { title: "Creators", url: "/creators", group: "Workspace", icon: Users },
  { title: "Deals", url: "/deals", group: "Operations", icon: Handshake },
  { title: "Contracts", url: "/contracts", group: "Operations", icon: FileText },
  { title: "Tasks", url: "/tasks", group: "Operations", icon: CheckSquare },
  { title: "Email Templates", url: "/templates?tab=email", group: "System", icon: Mail },
  { title: "Email Drafts", url: "/templates?tab=drafts", group: "System", icon: Send },
  {
    title: "Document Templates",
    url: "/templates?tab=documents",
    group: "System",
    icon: FileCode2,
  },
  {
    title: "Connected Inboxes",
    url: "/settings?tab=inboxes",
    group: "System",
    icon: Inbox,
  },
  { title: "Settings", url: "/settings", group: "System", icon: Settings },
];

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const router = useRouter();
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspaceId } = useWorkspace();

  const [queryText, setQueryText] = React.useState("");
  const [debouncedTerm, setDebouncedTerm] = React.useState("");
  const timerRef = React.useRef<number | null>(null);

  const shouldSearchServer =
    open &&
    isAuthenticated &&
    Boolean(activeWorkspaceId) &&
    debouncedTerm.length >= 2;

  const liveResults = useQuery(
    api.search.globalSearch,
    shouldSearchServer && activeWorkspaceId
      ? { workspaceId: activeWorkspaceId, term: debouncedTerm }
      : "skip",
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setQueryText("");
      setDebouncedTerm("");
    }
    onOpenChange(nextOpen);
  };

  const handleQueryChange = (value: string) => {
    setQueryText(value);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setDebouncedTerm("");
      timerRef.current = null;
      return;
    }
    timerRef.current = window.setTimeout(() => {
      setDebouncedTerm(trimmed);
      timerRef.current = null;
    }, 180);
  };

  const handleSelect = (url: string) => {
    router.push(url);
    handleOpenChange(false);
  };

  const normalizedFilter = queryText.trim().toLowerCase();
  const filteredPageGroups = React.useMemo(() => {
    const matches = normalizedFilter
      ? SEARCH_ITEMS.filter(
          (item) =>
            item.title.toLowerCase().includes(normalizedFilter) ||
            item.group.toLowerCase().includes(normalizedFilter),
        )
      : SEARCH_ITEMS;
    return matches.reduce<Record<string, SearchItem[]>>((acc, item) => {
      if (!acc[item.group]) {
        acc[item.group] = [];
      }
      acc[item.group].push(item);
      return acc;
    }, {});
  }, [normalizedFilter]);

  const brands = liveResults?.brands ?? [];
  const creators = liveResults?.creators ?? [];
  const campaigns = liveResults?.campaigns ?? [];
  const isSearchingLive = shouldSearchServer && liveResults === undefined;
  const hasAnyPageResults = Object.keys(filteredPageGroups).length > 0;
  const hasAnyLiveResults =
    brands.length > 0 || creators.length > 0 || campaigns.length > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="border-border max-w-[580px] overflow-hidden border p-0 shadow-2xl">
        <DialogTitle className="sr-only">Command Search</DialogTitle>
        <Command shouldFilter={false}>
          <CommandInput
            value={queryText}
            onValueChange={handleQueryChange}
            placeholder="Search brands, creators, campaigns, or pages..."
            autoFocus
          />
          <CommandList>
            {isSearchingLive ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-4 text-xs">
                <Loader2 className="size-3.5 animate-spin" />
                Searching workspace records...
              </div>
            ) : null}

            {!isSearchingLive && !hasAnyPageResults && !hasAnyLiveResults ? (
              <div className="text-muted-foreground flex h-14 items-center justify-center text-sm">
                No matching records or pages found.
              </div>
            ) : null}

            {campaigns.length > 0 ? (
              <CommandGroup heading="Campaigns">
                {campaigns.map((campaign) => (
                  <CommandItem
                    key={campaign._id}
                    value={`campaign-${campaign._id}`}
                    onSelect={() => handleSelect(`/campaigns/${campaign._id}`)}
                  >
                    <Megaphone className="text-muted-foreground size-4 shrink-0" />
                    <span className="truncate font-medium">{campaign.title}</span>
                    {campaign.portalEnabled ? (
                      <Globe className="text-primary size-3.5 shrink-0" />
                    ) : null}
                    <div className="ml-auto flex items-center gap-1.5">
                      <StatusBadge value={campaign.status} />
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}

            {brands.length > 0 ? (
              <CommandGroup heading="Brands">
                {brands.map((brand) => (
                  <CommandItem
                    key={brand._id}
                    value={`brand-${brand._id}`}
                    onSelect={() => handleSelect("/brands")}
                  >
                    <Building2 className="text-muted-foreground size-4 shrink-0" />
                    <span className="truncate font-medium">{brand.name}</span>
                    {brand.industry ? (
                      <span className="text-muted-foreground truncate text-xs">
                        {brand.industry}
                      </span>
                    ) : null}
                    <div className="ml-auto">
                      <StatusBadge value={brand.status} />
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}

            {creators.length > 0 ? (
              <CommandGroup heading="Creators">
                {creators.map((creator) => (
                  <CommandItem
                    key={creator._id}
                    value={`creator-${creator._id}`}
                    onSelect={() => handleSelect("/creators")}
                  >
                    <Users className="text-muted-foreground size-4 shrink-0" />
                    <span className="truncate font-medium">
                      {creator.displayName}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatEnumLabel(creator.platform)}
                    </span>
                    <div className="ml-auto">
                      <StatusBadge value={creator.status} />
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}

            {Object.entries(filteredPageGroups).map(([group, items]) => (
              <CommandGroup key={group} heading={group}>
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CommandItem
                      key={item.url}
                      value={item.url}
                      onSelect={() => handleSelect(item.url)}
                    >
                      <Icon className="text-muted-foreground size-4 shrink-0" />
                      <span>{item.title}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function SearchTrigger({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border-input bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring relative inline-flex h-8 w-full min-w-0 items-center justify-start gap-2 overflow-hidden rounded-md border px-2.5 py-1 text-sm font-medium whitespace-nowrap shadow-xs transition-colors focus-visible:ring-1 focus-visible:outline-none @md/header:pr-12"
    >
      <Search className="size-3.5 shrink-0" />
      <span className="truncate">Search...</span>
      <kbd className="bg-muted pointer-events-none absolute top-1.5 right-1.5 hidden h-5 items-center gap-0.5 rounded border px-1.5 font-mono text-[10px] font-medium select-none @md/header:flex">
        <span>⌘</span>K
      </kbd>
    </button>
  );
}
