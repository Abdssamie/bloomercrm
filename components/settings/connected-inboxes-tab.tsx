"use client";

import { useAction, useConvexAuth, useQuery } from "convex/react";
import {
  ExternalLink,
  Info,
  Mail,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/crm/confirm-delete-dialog";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/convex/_generated/api";
import {
  formatDate,
  formatEnumLabel,
  getErrorMessage,
  safeExternalUrl,
} from "@/lib/format";

type EmailProvider = "gmail" | "outlook";

interface ProviderMeta {
  slug: EmailProvider;
  label: string;
  description: string;
}

const PROVIDERS: readonly ProviderMeta[] = [
  {
    slug: "gmail",
    label: "Gmail",
    description: "Connect a Google Workspace or Gmail inbox to send outreach directly.",
  },
  {
    slug: "outlook",
    label: "Outlook",
    description: "Connect a Microsoft 365 or Outlook inbox to send outreach directly.",
  },
];

function isConfigurationError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("composio_api_key") ||
    lower.includes("api key") ||
    lower.includes("api_key") ||
    lower.includes("not configured") ||
    lower.includes("missing") ||
    lower.includes("unauthorized") ||
    lower.includes("origin is not allowed") ||
    lower.includes("credentials")
  );
}

function connectionStatusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "default";
    case "FAILED":
    case "EXPIRED":
    case "REVOKED":
      return "destructive";
    case "INITIATED":
    case "INITIALIZING":
      return "outline";
    default:
      return "secondary";
  }
}

function connectionStatusRank(status: string): number {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return 4;
    case "INITIALIZING":
    case "INITIATED":
      return 3;
    case "EXPIRED":
    case "FAILED":
    case "REVOKED":
      return 1;
    default:
      return 2;
  }
}

function compareConnections(
  a: { status: string; updatedAt: number },
  b: { status: string; updatedAt: number },
): number {
  const rankDiff =
    connectionStatusRank(b.status) - connectionStatusRank(a.status);
  if (rankDiff !== 0) {
    return rankDiff;
  }
  return b.updatedAt - a.updatedAt;
}

export function ConnectedInboxesTab() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useConvexAuth();
  const connections = useQuery(
    api.composio.listEmailConnections,
    isAuthenticated ? {} : "skip",
  );
  const connectEmailAccount = useAction(api.composio.connectEmailAccount);
  const disconnectAccount = useAction(api.composio.disconnectAccount);
  const syncConnection = useAction(api.composio.syncConnection);
  const syncUserConnections = useAction(api.composio.syncUserConnections);
  const handledCallbackRef = useRef<string | null>(null);

  const [connectingProvider, setConnectingProvider] =
    useState<EmailProvider | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const [disconnectTarget, setDisconnectTarget] = useState<{
    connectedAccountId: string;
    toolkitSlug: string;
  } | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const callbackStatus = searchParams.get("status");
  const callbackAccountId = searchParams.get("connected_account_id");

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    if (!callbackStatus && !callbackAccountId) {
      return;
    }
    const callbackKey = `${callbackStatus ?? ""}|${callbackAccountId ?? ""}`;
    if (handledCallbackRef.current === callbackKey) {
      return;
    }
    handledCallbackRef.current = callbackKey;

    void (async () => {
      try {
        if (callbackAccountId) {
          await syncConnection({ connectedAccountId: callbackAccountId });
        }
        await syncUserConnections({ toolkitSlugs: ["gmail", "outlook"] });
        if (callbackStatus?.toLowerCase() === "success") {
          toast.success("Inbox connection synced.");
        } else if (callbackStatus?.toLowerCase() === "failed") {
          toast.error("Inbox connection could not be completed.");
        }
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Could not sync inbox connection status",
        );
        if (!isConfigurationError(message)) {
          toast.error(message);
        }
      } finally {
        router.replace("/settings?tab=inboxes", { scroll: false });
      }
    })();
  }, [
    isAuthenticated,
    callbackStatus,
    callbackAccountId,
    syncConnection,
    syncUserConnections,
    router,
  ]);

  const handleConnect = async (provider: EmailProvider) => {
    setConnectingProvider(provider);
    setServiceUnavailable(false);
    try {
      const callbackUrl = `${window.location.origin}/settings?tab=inboxes`;
      const result = await connectEmailAccount({
        provider,
        callbackUrl,
      });
      const redirect = safeExternalUrl(result.redirectUrl);
      if (!redirect) {
        toast.error("Received an invalid authorization redirect URL.");
        return;
      }
      window.location.assign(redirect);
    } catch (error) {
      const message = getErrorMessage(
        error,
        `Could not start ${provider} connection`,
      );
      if (isConfigurationError(message)) {
        setServiceUnavailable(true);
      } else {
        toast.error(message);
      }
    } finally {
      setConnectingProvider(null);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setServiceUnavailable(false);
    try {
      await syncUserConnections({
        toolkitSlugs: ["gmail", "outlook"],
      });
      toast.success("Inbox connection status refreshed");
    } catch (error) {
      const message = getErrorMessage(
        error,
        "Could not sync inbox connections",
      );
      if (isConfigurationError(message)) {
        setServiceUnavailable(true);
      } else {
        toast.error(message);
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) {
      return;
    }
    setDisconnecting(true);
    try {
      await disconnectAccount({
        connectedAccountId: disconnectTarget.connectedAccountId,
        revokeOnDelete: true,
      });
      toast.success(`${disconnectTarget.toolkitSlug} inbox disconnected`);
      setDisconnectTarget(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not disconnect inbox"));
    } finally {
      setDisconnecting(false);
    }
  };

  if (connections === undefined) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full rounded-lg" />
          <Skeleton className="h-44 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  const sortedConnections = [...connections].sort(compareConnections);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Connect your personal Gmail or Outlook inbox to send outreach directly
          from your workspace.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleSync()}
          disabled={syncing}
        >
          <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Refreshing..." : "Refresh status"}
        </Button>
      </div>

      {serviceUnavailable ? (
        <Card className="bg-muted/30">
          <CardHeader className="pb-3">
            <div className="flex items-start gap-2.5">
              <Info className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="space-y-1">
                <CardTitle className="text-sm font-medium">
                  Inbox connection currently unavailable
                </CardTitle>
                <CardDescription className="text-xs">
                  Direct Gmail and Outlook connections are not available in this
                  workspace right now. You can still copy drafts or open them in
                  your default mail app.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {PROVIDERS.map((provider) => {
          const providerConnections = sortedConnections.filter(
            (item) => item.toolkitSlug === provider.slug,
          );
          const activeConnection = providerConnections[0];

          return (
            <Card key={provider.slug}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="bg-muted text-muted-foreground flex size-9 items-center justify-center rounded-md">
                      <Mail className="size-4" />
                    </div>
                    <div>
                      <CardTitle className="text-base">
                        {provider.label}
                      </CardTitle>
                      <CardDescription className="mt-0.5 text-xs">
                        {provider.description}
                      </CardDescription>
                    </div>
                  </div>
                  <Badge
                    variant={
                      activeConnection
                        ? connectionStatusVariant(activeConnection.status)
                        : "secondary"
                    }
                  >
                    {activeConnection
                      ? formatEnumLabel(activeConnection.status.toLowerCase())
                      : "Not connected"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                {activeConnection ? (
                  <div className="space-y-1">
                    <div>
                      Account ID:{" "}
                      <span className="text-foreground font-mono">
                        {activeConnection.connectedAccountId}
                      </span>
                    </div>
                    <div>
                      Updated: {formatDate(activeConnection.updatedAt)}
                    </div>
                  </div>
                ) : (
                  <p>No {provider.label} account linked to your account yet.</p>
                )}
              </CardContent>
              <CardFooter className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={activeConnection ? "outline" : "default"}
                  disabled={connectingProvider !== null}
                  onClick={() => void handleConnect(provider.slug)}
                >
                  <ExternalLink className="size-4" />
                  {connectingProvider === provider.slug
                    ? "Starting..."
                    : activeConnection
                      ? `Reconnect ${provider.label}`
                      : `Connect ${provider.label}`}
                </Button>
                {activeConnection ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      setDisconnectTarget({
                        connectedAccountId: activeConnection.connectedAccountId,
                        toolkitSlug: provider.label,
                      })
                    }
                  >
                    <Unplug className="size-4" />
                    Disconnect
                  </Button>
                ) : null}
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {sortedConnections.length > 1 ? (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[120px]">Provider</TableHead>
                <TableHead className="w-[130px]">Status</TableHead>
                <TableHead>Connected account ID</TableHead>
                <TableHead className="w-[140px]">Updated</TableHead>
                <TableHead className="w-[120px] text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedConnections.map((connection) => (
                <TableRow key={connection.connectedAccountId}>
                  <TableCell className="font-medium capitalize">
                    {connection.toolkitSlug}
                  </TableCell>
                  <TableCell>
                    <Badge variant={connectionStatusVariant(connection.status)}>
                      {formatEnumLabel(connection.status.toLowerCase())}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {connection.connectedAccountId}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDate(connection.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive h-7 px-2 text-xs"
                      onClick={() =>
                        setDisconnectTarget({
                          connectedAccountId: connection.connectedAccountId,
                          toolkitSlug: connection.toolkitSlug,
                        })
                      }
                    >
                      Disconnect
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <ConfirmDeleteDialog
        open={disconnectTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDisconnectTarget(null);
          }
        }}
        title="Disconnect inbox"
        description={`Are you sure you want to disconnect this ${disconnectTarget?.toolkitSlug ?? ""} account? You can reconnect it at any time.`}
        onConfirm={() => {
          void handleConfirmDisconnect();
        }}
        loading={disconnecting}
      />
    </div>
  );
}
