"use client";

import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { FlaskConical, Plus, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { CurrencySelect } from "@/components/crm/currency-select";
import { ConnectedInboxesTab } from "@/components/settings/connected-inboxes-tab";
import { useWorkspace } from "@/components/workspace-context";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  CUSTOM_VARIABLE_KEY_REGEX,
  MAX_CUSTOM_VARIABLES,
} from "@/convex/lib/emailTemplates";
import type {
  WorkspaceCustomVariable,
  WorkspaceRole,
} from "@/convex/lib/validators";
import { formatEnumLabel, getErrorMessage } from "@/lib/format";

const WORKSPACE_ROLES: readonly WorkspaceRole[] = ["owner", "admin", "member"];

type SettingsTab = "account" | "workspace" | "members" | "inboxes";

function parseSettingsTab(value: string | null): SettingsTab {
  if (value === "workspace" || value === "members" || value === "inboxes") {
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
  const { activeWorkspace, activeWorkspaceId, role, setActiveWorkspaceId } =
    useWorkspace();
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
  const createDemoWorkspace = useMutation(api.demoSandbox.createDemoWorkspace);
  const resetDemoWorkspace = useMutation(api.demoSandbox.resetDemoWorkspace);

  const [workspaceNameInput, setWorkspaceNameInput] = useState<string | null>(null);
  const [currencyInput, setCurrencyInput] = useState<string | null>(null);
  const [signatureInput, setSignatureInput] = useState<string | null>(null);
  const [customVarsInput, setCustomVarsInput] = useState<
    WorkspaceCustomVariable[] | null
  >(null);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [savingOutreach, setSavingOutreach] = useState(false);
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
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
              Sign in to manage your account, workspaces,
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
  const signatureValue =
    signatureInput ?? activeWorkspace?.emailSignature ?? "";
  const customVarsValue =
    customVarsInput ?? activeWorkspace?.customVariables ?? [];
  const canEditWorkspace = role === "owner" || role === "admin";

  const handleSaveOutreachSettings = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!activeWorkspaceId) {
      return;
    }
    for (const entry of customVarsValue) {
      const key = entry.key.trim();
      if (!CUSTOM_VARIABLE_KEY_REGEX.test(key)) {
        toast.error(
          `Invalid variable key "${key || "(empty)"}". Use lowercase letters, numbers, and underscores starting with a letter.`,
        );
        return;
      }
      if (!entry.label.trim()) {
        toast.error(`Add a label for custom variable "${key}".`);
        return;
      }
    }

    setSavingOutreach(true);
    try {
      const trimmedSignature = signatureValue.trim();
      await updateWorkspace({
        workspaceId: activeWorkspaceId,
        emailSignature: trimmedSignature || undefined,
        customVariables: customVarsValue.map((entry) => ({
          key: entry.key.trim(),
          label: entry.label.trim(),
          value: entry.value.trim(),
        })),
        clearFields:
          activeWorkspace?.emailSignature && !trimmedSignature
            ? ["emailSignature"]
            : undefined,
      });
      setSignatureInput(null);
      setCustomVarsInput(null);
      toast.success("Outreach settings saved");
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not save outreach settings"),
      );
    } finally {
      setSavingOutreach(false);
    }
  };

  const handleAddCustomVariable = () => {
    if (customVarsValue.length >= MAX_CUSTOM_VARIABLES) {
      return;
    }
    setCustomVarsInput([
      ...customVarsValue,
      { key: "", label: "", value: "" },
    ]);
  };

  const handleUpdateCustomVariable = (
    index: number,
    patch: Partial<WorkspaceCustomVariable>,
  ) => {
    setCustomVarsInput(
      customVarsValue.map((item, idx) =>
        idx === index ? { ...item, ...patch } : item,
      ),
    );
  };

  const handleRemoveCustomVariable = (index: number) => {
    setCustomVarsInput(customVarsValue.filter((_, idx) => idx !== index));
  };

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

  const handleLaunchDemoSandbox = async () => {
    setLaunchingDemo(true);
    try {
      const result = await createDemoWorkspace({});
      setActiveWorkspaceId(result.workspaceId);
      toast.success("Demo sandbox created", {
        description: "Switched to Bloomshine Demo Agency.",
        action: {
          label: "Open shortlist portal",
          onClick: () => {
            window.open(result.portalPath, "_blank", "noopener,noreferrer");
          },
        },
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not launch demo sandbox"));
    } finally {
      setLaunchingDemo(false);
    }
  };

  const handleResetDemoWorkspace = async () => {
    if (!activeWorkspaceId) {
      return;
    }
    setResettingDemo(true);
    try {
      const result = await resetDemoWorkspace({
        workspaceId: activeWorkspaceId,
      });
      toast.success("Demo data reset", {
        action: {
          label: "Open shortlist portal",
          onClick: () => {
            window.open(result.portalPath, "_blank", "noopener,noreferrer");
          },
        },
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not reset demo data"));
    } finally {
      setResettingDemo(false);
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
          <TabsTrigger value="inboxes">Connected inboxes</TabsTrigger>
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
                  {syncedUser ? "Account connected" : "Setup pending"}
                </Badge>
                {role ? (
                  <Badge variant="outline">
                    Role: {formatEnumLabel(role)}
                  </Badge>
                ) : null}
              </div>

              <Separator />

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Account ID
                  </dt>
                  <dd className="font-mono text-xs">{user.id}</dd>
                </div>
                {organizationId ? (
                  <div>
                    <dt className="text-muted-foreground text-xs">
                      Organization ID
                    </dt>
                    <dd className="font-mono text-xs">{organizationId}</dd>
                  </div>
                ) : null}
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

        <TabsContent value="workspace" className="space-y-4">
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
                  <CurrencySelect
                    id="settings-workspace-currency"
                    value={currencyValue}
                    onValueChange={setCurrencyInput}
                    disabled={!canEditWorkspace || !activeWorkspace}
                    className="w-full"
                    ariaLabel="Default currency"
                  />
                </div>
                {activeWorkspace ? (
                  <p className="text-muted-foreground font-mono text-xs">
                    Slug: {activeWorkspace.slug}
                  </p>
                ) : null}
              </CardContent>
              <CardFooter className="pt-4">
                <Button
                  type="submit"
                  disabled={!canEditWorkspace || !activeWorkspace || savingWorkspace}
                >
                  {savingWorkspace ? "Saving..." : "Save changes"}
                </Button>
              </CardFooter>
            </form>
          </Card>

          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Outreach &amp; Email Signature</CardTitle>
              <CardDescription>
                Define your workspace signature and reusable custom variables
                for email templates.
              </CardDescription>
            </CardHeader>
            <form onSubmit={(event) => void handleSaveOutreachSettings(event)}>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="settings-email-signature">
                    Default email signature
                  </Label>
                  <Textarea
                    id="settings-email-signature"
                    rows={4}
                    value={signatureValue}
                    onChange={(event) => setSignatureInput(event.target.value)}
                    placeholder={"Best regards,\nThe Partnerships Team"}
                    disabled={!canEditWorkspace || !activeWorkspace}
                    maxLength={2000}
                  />
                  <p className="text-muted-foreground text-xs">
                    Inserted wherever{" "}
                    <span className="font-mono">{"{{sender.signature}}"}</span>{" "}
                    appears in your email templates.
                  </p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">Custom variables</p>
                      <p className="text-muted-foreground text-xs">
                        Reference in templates as{" "}
                        <span className="font-mono">{"{{agency.<key>}}"}</span>{" "}
                        (up to {MAX_CUSTOM_VARIABLES}).
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddCustomVariable}
                      disabled={
                        !canEditWorkspace ||
                        !activeWorkspace ||
                        customVarsValue.length >= MAX_CUSTOM_VARIABLES
                      }
                    >
                      <Plus className="size-4" />
                      Add variable
                    </Button>
                  </div>

                  {customVarsValue.length === 0 ? (
                    <p className="text-muted-foreground rounded-md border border-dashed px-3 py-4 text-center text-xs">
                      No custom variables yet. Add items like{" "}
                      <span className="font-mono">booking_link</span> or{" "}
                      <span className="font-mono">agency_deck_url</span>.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {customVarsValue.map((variable, index) => {
                        const keyTrimmed = variable.key.trim();
                        const isKeyInvalid =
                          keyTrimmed.length > 0 &&
                          !CUSTOM_VARIABLE_KEY_REGEX.test(keyTrimmed);
                        return (
                          <div
                            key={index}
                            className="bg-muted/30 grid gap-2 rounded-md border p-2.5 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-start"
                          >
                            <div className="space-y-1">
                              <Label className="text-[11px]">Key</Label>
                              <Input
                                value={variable.key}
                                onChange={(event) =>
                                  handleUpdateCustomVariable(index, {
                                    key: event.target.value,
                                  })
                                }
                                placeholder="booking_link"
                                className="h-8 font-mono text-xs"
                                disabled={!canEditWorkspace}
                              />
                              {isKeyInvalid ? (
                                <p className="text-destructive text-[10px]">
                                  Lowercase letters, digits, _ only
                                </p>
                              ) : keyTrimmed ? (
                                <p className="text-muted-foreground font-mono text-[10px]">
                                  {`{{agency.${keyTrimmed}}}`}
                                </p>
                              ) : null}
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px]">Label</Label>
                              <Input
                                value={variable.label}
                                onChange={(event) =>
                                  handleUpdateCustomVariable(index, {
                                    label: event.target.value,
                                  })
                                }
                                placeholder="Booking Link"
                                className="h-8 text-xs"
                                disabled={!canEditWorkspace}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px]">Value</Label>
                              <Input
                                value={variable.value}
                                onChange={(event) =>
                                  handleUpdateCustomVariable(index, {
                                    value: event.target.value,
                                  })
                                }
                                placeholder="https://..."
                                className="h-8 text-xs"
                                disabled={!canEditWorkspace}
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive mt-5 size-8"
                              aria-label={`Remove variable ${variable.key || index + 1}`}
                              disabled={!canEditWorkspace}
                              onClick={() => handleRemoveCustomVariable(index)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter>
                <Button
                  type="submit"
                  disabled={!canEditWorkspace || !activeWorkspace || savingOutreach}
                >
                  {savingOutreach ? "Saving..." : "Save outreach settings"}
                </Button>
              </CardFooter>
            </form>
          </Card>

          <Card className="max-w-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <FlaskConical
                  className="text-muted-foreground size-4"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">Demo sandbox</CardTitle>
                {activeWorkspace?.isDemo ? (
                  <Badge variant="secondary">Demo active</Badge>
                ) : null}
              </div>
              <CardDescription>
                Spin up an isolated workspace filled with sample brands,
                creators, campaigns, deals, contracts, tasks, and an active
                shortlist portal.
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={launchingDemo || resettingDemo || !syncedUser}
                onClick={() => void handleLaunchDemoSandbox()}
              >
                <FlaskConical className="size-4" aria-hidden="true" />
                {launchingDemo ? "Launching..." : "Launch demo sandbox"}
              </Button>

              {activeWorkspace?.isDemo && canEditWorkspace ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={resettingDemo || launchingDemo}
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      {resettingDemo ? "Resetting..." : "Reset demo data"}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Reset demo workspace?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This clears all records inside {activeWorkspace.name}{" "}
                        and restores the fresh sample dataset, including a new
                        shortlist portal link.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => void handleResetDemoWorkspace()}
                      >
                        Reset demo data
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </CardFooter>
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
        <TabsContent value="inboxes">
          <ConnectedInboxesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
