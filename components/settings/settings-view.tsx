"use client";

import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { WorkspaceRole } from "@/convex/lib/validators";
import { formatEnumLabel, getErrorMessage } from "@/lib/format";

const WORKSPACE_ROLES: readonly WorkspaceRole[] = ["owner", "admin", "member"];

type SettingsTab = "account" | "workspace" | "members";

function parseSettingsTab(value: string | null): SettingsTab {
  if (value === "workspace" || value === "members") {
    return value;
  }
  return "account";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "BS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function SettingsView() {
  const { user, loading, organizationId, signOut } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspace, activeWorkspaceId, role } = useWorkspace();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = parseSettingsTab(searchParams.get("tab"));

  const handleTabChange = (value: string) => {
    const nextTab = parseSettingsTab(value);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", nextTab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const syncedUser = useQuery(
    api.auth.getCurrentUser,
    isAuthenticated ? {} : "skip",
  );
  const members = useQuery(
    api.workspaces.listMembers,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip",
  );
  const updateWorkspace = useMutation(api.workspaces.update);
  const updateMemberRole = useMutation(api.workspaces.updateMemberRole);

  const [workspaceNameInput, setWorkspaceNameInput] = useState<string | null>(null);
  const [currencyInput, setCurrencyInput] = useState<string | null>(null);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [updatingMembershipId, setUpdatingMembershipId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="space-y-4 px-4 lg:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="px-4 lg:px-6">
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Sign in required</CardTitle>
            <CardDescription>
              Sign in with WorkOS AuthKit to manage your account, workspaces,
              and team members.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex gap-2">
            <Button asChild>
              <Link href="/sign-in?returnTo=/settings">Sign in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/sign-up?returnTo=/settings">Create account</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const displayName =
    syncedUser?.name ||
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email;
  const workspaceNameValue = workspaceNameInput ?? activeWorkspace?.name ?? "";
  const currencyValue = currencyInput ?? activeWorkspace?.currencyCode ?? "EUR";
  const canEditWorkspace = role === "owner" || role === "admin";

  const handleSaveWorkspace = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeWorkspaceId) {
      return;
    }
    setSavingWorkspace(true);
    try {
      await updateWorkspace({
        workspaceId: activeWorkspaceId,
        name: workspaceNameValue,
        currencyCode: currencyValue,
      });
      setWorkspaceNameInput(null);
      setCurrencyInput(null);
      toast.success("Workspace updated");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not update workspace";
      toast.error(message);
    } finally {
      setSavingWorkspace(false);
    }
  };

  const ownerCount = (members ?? []).filter(
    (member) => member.role === "owner",
  ).length;

  const handleRoleChange = async (
    membershipId: Id<"workspaceMembers">,
    nextRole: WorkspaceRole,
  ) => {
    if (!activeWorkspaceId) {
      return;
    }
    setUpdatingMembershipId(membershipId);
    try {
      await updateMemberRole({
        workspaceId: activeWorkspaceId,
        membershipId,
        role: nextRole,
      });
      toast.success(`Member role updated to ${formatEnumLabel(nextRole)}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update member role"));
    } finally {
      setUpdatingMembershipId(null);
    }
  };

  return (
    <div className="px-4 lg:px-6">
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="workspace">Workspace</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
        </TabsList>

        <TabsContent value="account">
          <Card className="max-w-2xl">
            <CardHeader>
              <div className="flex items-center gap-4">
                <Avatar className="size-12 rounded-lg">
                  {user.profilePictureUrl ? (
                    <AvatarImage src={user.profilePictureUrl} alt={displayName} />
                  ) : null}
                  <AvatarFallback className="rounded-lg text-sm font-medium">
                    {getInitials(displayName)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-1">
                  <CardTitle className="truncate">{displayName}</CardTitle>
                  <CardDescription className="truncate">
                    {user.email}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant={user.emailVerified ? "default" : "secondary"}>
                  {user.emailVerified ? "Email verified" : "Email unverified"}
                </Badge>
                <Badge variant={syncedUser ? "outline" : "secondary"}>
                  {syncedUser ? "Synced with Convex" : "Sync pending"}
                </Badge>
                {role ? <Badge variant="outline">Role: {role}</Badge> : null}
              </div>

              <Separator />

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground text-xs">
                    WorkOS User ID
                  </dt>
                  <dd className="font-mono text-xs">{user.id}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">
                    WorkOS Organization ID
                  </dt>
                  <dd className="font-mono text-xs">
                    {organizationId ?? "None"}
                  </dd>
                </div>
              </dl>
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                onClick={() => {
                  void signOut({ returnTo: "/" });
                }}
              >
                Sign out
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="workspace">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Workspace settings</CardTitle>
              <CardDescription>
                Manage the active agency workspace used to scope brands,
                campaigns, creators, and deals.
              </CardDescription>
            </CardHeader>
            <form onSubmit={(event) => void handleSaveWorkspace(event)}>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="settings-workspace-name">Name</Label>
                  <Input
                    id="settings-workspace-name"
                    value={workspaceNameValue}
                    onChange={(event) =>
                      setWorkspaceNameInput(event.target.value)
                    }
                    disabled={!canEditWorkspace || !activeWorkspace}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-workspace-currency">
                    Default currency
                  </Label>
                  <Input
                    id="settings-workspace-currency"
                    value={currencyValue}
                    onChange={(event) => setCurrencyInput(event.target.value)}
                    disabled={!canEditWorkspace || !activeWorkspace}
                    maxLength={3}
                  />
                </div>
                {activeWorkspace ? (
                  <p className="text-muted-foreground font-mono text-xs">
                    Slug: {activeWorkspace.slug}
                  </p>
                ) : null}
              </CardContent>
              <CardFooter>
                <Button
                  type="submit"
                  disabled={!canEditWorkspace || !activeWorkspace || savingWorkspace}
                >
                  {savingWorkspace ? "Saving..." : "Save changes"}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </TabsContent>

        <TabsContent value="members">
          <Card>
            <CardHeader>
              <CardTitle>Workspace members</CardTitle>
              <CardDescription>
                Synced users with access to{" "}
                {activeWorkspace?.name ?? "this workspace"}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {members === undefined ? (
                <Skeleton className="h-24 w-full" />
              ) : members.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No members found.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((member) => (
                      <TableRow key={member.membershipId}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <Avatar className="size-7 rounded-md">
                              {member.avatarUrl ? (
                                <AvatarImage
                                  src={member.avatarUrl}
                                  alt={member.name}
                                />
                              ) : null}
                              <AvatarFallback className="rounded-md text-[10px]">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-medium">{member.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {member.email}
                        </TableCell>
                        <TableCell>
                          {canEditWorkspace &&
                          !(member.role === "owner" && ownerCount <= 1) ? (
                            <Select
                              value={member.role}
                              disabled={updatingMembershipId === member.membershipId}
                              onValueChange={(value) => {
                                void handleRoleChange(
                                  member.membershipId,
                                  value as WorkspaceRole,
                                );
                              }}
                            >
                              <SelectTrigger className="h-8 w-[124px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {WORKSPACE_ROLES.map((item) => (
                                  <SelectItem
                                    key={item}
                                    value={item}
                                    disabled={
                                      member.role === "owner" && item !== "owner"
                                    }
                                  >
                                    {formatEnumLabel(item)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="outline">
                              {formatEnumLabel(member.role)}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
