"use client";

import { useMutation } from "convex/react";
import {
  Building2,
  Check,
  ChevronsUpDown,
  PlusCircle,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { CurrencySelect } from "@/components/crm/currency-select";
import { useWorkspace } from "@/components/workspace-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { api } from "@/convex/_generated/api";

export function WorkspaceSwitcher() {
  const { workspaces, activeWorkspace, isLoading, setActiveWorkspaceId } =
    useWorkspace();
  const createWorkspace = useMutation(api.workspaces.create);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("EUR");
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Workspace name is required");
      return;
    }

    setSubmitting(true);
    try {
      const workspaceId = await createWorkspace({
        name: trimmed,
        currencyCode: currencyCode.trim() || "EUR",
      });
      setActiveWorkspaceId(workspaceId);
      setName("");
      setCurrencyCode("EUR");
      setDialogOpen(false);
      toast.success(`Created workspace "${trimmed}"`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not create workspace";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                data-tour="workspace-switcher"
                tooltip={activeWorkspace?.name ?? "Workspaces"}
                aria-label={`Switch workspace: ${activeWorkspace?.name ?? "Workspaces"}`}
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground cursor-pointer"
              >
                <div className="bg-sidebar-primary text-sidebar-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
                  <Building2 className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium">
                      {isLoading
                        ? "Loading workspace"
                        : (activeWorkspace?.name ?? "Bloomshine")}
                    </span>
                    {activeWorkspace?.isDemo ? (
                      <Badge
                        variant="secondary"
                        className="h-4 px-1.5 text-[10px] font-medium"
                      >
                        Demo
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-muted-foreground truncate text-xs">
                    {activeWorkspace?.slug ?? "Revenue Ops"}
                  </span>
                </div>
                <ChevronsUpDown className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72 rounded-lg">
              <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {workspaces.length > 0 ? (
                workspaces.map(({ workspace }) => {
                  const isActive = workspace._id === activeWorkspace?._id;
                  return (
                    <DropdownMenuItem
                      key={workspace._id}
                      className="cursor-pointer gap-2"
                      onClick={() => {
                        setActiveWorkspaceId(workspace._id);
                        toast.success(`${workspace.name} is now active`);
                      }}
                    >
                      <Building2 className="size-4" />
                      <div className="flex flex-1 items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate font-medium">
                              {workspace.name}
                            </p>
                            {workspace.isDemo ? (
                              <Badge
                                variant="secondary"
                                className="h-4 px-1.5 text-[10px] font-medium"
                              >
                                Demo
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-muted-foreground truncate text-xs">
                            {workspace.slug}
                          </p>
                        </div>
                        {isActive ? <Check className="size-4" /> : null}
                      </div>
                    </DropdownMenuItem>
                  );
                })
              ) : (
                <DropdownMenuItem disabled>
                  {isLoading
                    ? "Loading workspaces..."
                    : "Sign in to load workspaces"}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                disabled={!activeWorkspace}
                onSelect={() => setDialogOpen(true)}
              >
                <PlusCircle className="size-4" />
                Create workspace
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="cursor-pointer">
                <Link href="/settings?tab=workspace">
                  <Settings2 className="size-4" />
                  Manage workspace
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>
              Create a new agency workspace to separate brands, creators, and
              deals.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleCreate(event)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="workspace-name">Workspace name</Label>
              <Input
                id="workspace-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Bloomshine Agency"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="workspace-currency">Default currency</Label>
              <CurrencySelect
                id="workspace-currency"
                value={currencyCode}
                onValueChange={setCurrencyCode}
                ariaLabel="Default currency"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
