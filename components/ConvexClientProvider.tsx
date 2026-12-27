"use client";

import {
  AuthKitProvider,
  Impersonation,
  useAccessToken,
  useAuth,
} from "@workos-inc/authkit-nextjs/components";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { type ReactNode, useCallback, useState } from "react";
import { CopilotProvider } from "@/components/ai/copilot-drawer";
import { WorkspaceProvider } from "@/components/workspace-context";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [convex] = useState<ConvexReactClient | null>(() =>
    convexUrl ? new ConvexReactClient(convexUrl) : null,
  );

  if (!convex) {
    return (
      <AuthKitProvider>
        <Impersonation />
        {children}
      </AuthKitProvider>
    );
  }

  return (
    <AuthKitProvider>
      <Impersonation />
      <ConvexProviderWithAuth client={convex} useAuth={useAuthFromAuthKit}>
        <WorkspaceProvider>
          <CopilotProvider>{children}</CopilotProvider>
        </WorkspaceProvider>
      </ConvexProviderWithAuth>
    </AuthKitProvider>
  );
}

function useAuthFromAuthKit() {
  const { user, loading: isLoading } = useAuth();
  const { getAccessToken, refresh } = useAccessToken();

  const isAuthenticated = Boolean(user);

  const fetchAccessToken = useCallback(
    async ({
      forceRefreshToken,
    }: { forceRefreshToken?: boolean } = {}): Promise<string | null> => {
      if (!user) {
        return null;
      }

      try {
        if (forceRefreshToken) {
          return (await refresh()) ?? null;
        }
        return (await getAccessToken()) ?? null;
      } catch (error) {
        console.error("Failed to retrieve WorkOS access token:", error);
        return null;
      }
    },
    [user, refresh, getAccessToken],
  );

  return {
    isLoading,
    isAuthenticated,
    fetchAccessToken,
  };
}
