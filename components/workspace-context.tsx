"use client";

import * as Sentry from "@sentry/nextjs";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";

const STORAGE_KEY = "bloomshine.activeWorkspaceId";
const STORAGE_EVENT = "bloomshine:workspace-change";

export interface WorkspaceEntry {
  workspace: Doc<"workspaces">;
  role: Doc<"workspaceMembers">["role"];
}

interface WorkspaceContextValue {
  workspaces: WorkspaceEntry[];
  activeWorkspace: Doc<"workspaces"> | null;
  activeWorkspaceId: Id<"workspaces"> | null;
  role: Doc<"workspaceMembers">["role"] | null;
  isLoading: boolean;
  setActiveWorkspaceId: (workspaceId: Id<"workspaces">) => void;
}

const DEFAULT_CONTEXT: WorkspaceContextValue = {
  workspaces: [],
  activeWorkspace: null,
  activeWorkspaceId: null,
  role: null,
  isLoading: false,
  setActiveWorkspaceId: () => {},
};

const WorkspaceContext = createContext<WorkspaceContextValue>(DEFAULT_CONTEXT);

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function getStoredWorkspaceId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerStoredWorkspaceId(): string | null {
  return null;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { user: authUser } = useAuth();
  const entries = useQuery(api.workspaces.listMine, isAuthenticated ? {} : "skip");
  const syncCurrentUser = useMutation(api.workspaces.syncCurrentUser);
  const ensureDefault = useMutation(api.workspaces.ensureDefault);
  const syncedKeyRef = useRef<string | null>(null);

  const storedId = useSyncExternalStore(
    subscribeStorage,
    getStoredWorkspaceId,
    getServerStoredWorkspaceId,
  );

  const fallbackEmail = authUser?.email?.trim() || undefined;
  const fallbackName =
    [authUser?.firstName, authUser?.lastName].filter(Boolean).join(" ").trim() ||
    undefined;
  const fallbackAvatarUrl = authUser?.profilePictureUrl?.trim() || undefined;

  useEffect(() => {
    if (!isAuthenticated) {
      syncedKeyRef.current = null;
      return;
    }
    const syncKey = `${fallbackEmail ?? ""}|${fallbackName ?? ""}|${fallbackAvatarUrl ?? ""}`;
    if (syncedKeyRef.current === syncKey) {
      return;
    }
    syncedKeyRef.current = syncKey;

    void (async () => {
      try {
        await syncCurrentUser({
          email: fallbackEmail,
          name: fallbackName,
          avatarUrl: fallbackAvatarUrl,
        });
        await ensureDefault({});
      } catch (error) {
        syncedKeyRef.current = null;
        console.error("Failed to sync authenticated session with Convex:", error);
      }
    })();
  }, [
    isAuthenticated,
    fallbackEmail,
    fallbackName,
    fallbackAvatarUrl,
    syncCurrentUser,
    ensureDefault,
  ]);

  const setActiveWorkspaceId = useCallback((workspaceId: Id<"workspaces">) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, workspaceId);
    } catch {
      // Ignore storage quota/privacy mode failures.
    }
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }, []);

  const value = useMemo<WorkspaceContextValue>(() => {
    const workspaces = entries ?? [];
    const matched = storedId
      ? workspaces.find((entry) => entry.workspace._id === storedId)
      : undefined;
    const selected = matched ?? workspaces[0] ?? null;

    return {
      workspaces,
      activeWorkspace: selected?.workspace ?? null,
      activeWorkspaceId: selected?.workspace._id ?? null,
      role: selected?.role ?? null,
      isLoading: isAuthLoading || (isAuthenticated && entries === undefined),
      setActiveWorkspaceId,
    };
  }, [entries, storedId, isAuthLoading, isAuthenticated, setActiveWorkspaceId]);

  const activeWorkspaceId = value.activeWorkspaceId;

  useEffect(() => {
    Sentry.setTag("workspaceId", activeWorkspaceId ?? undefined);
  }, [activeWorkspaceId]);

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
