"use client";

import { useConvexAuth } from "convex/react";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type Controls,
  type EventData,
  EVENTS,
  Joyride,
  STATUS,
} from "react-joyride";
import { PRODUCT_TOUR_STEPS } from "@/components/onboarding/tour-steps";
import { TourTooltip } from "@/components/onboarding/tour-tooltip";
import { useWorkspace } from "@/components/workspace-context";

const TOUR_STORAGE_KEY = "bloomshine:product-tour-completed:v1";
const TOUR_PENDING_KEY = "bloomshine:product-tour-pending:v1";
const TOUR_STORAGE_EVENT = "bloomshine:product-tour-change";
const JUDGE_STEP_STORAGE_KEY = "bloomshine:judge-tour-step:v1";
const JUDGE_TOUR_EVENT = "bloomshine:judge-tour-change";

interface ProductTourContextValue {
  hasCompletedTour: boolean;
  isTourRunning: boolean;
  startTour: () => void;
  stopTour: () => void;
}

const DEFAULT_CONTEXT: ProductTourContextValue = {
  hasCompletedTour: false,
  isTourRunning: false,
  startTour: () => {},
  stopTour: () => {},
};

const ProductTourContext = createContext<ProductTourContextValue>(DEFAULT_CONTEXT);

const subscribeNoop = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

function subscribeTourStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(TOUR_STORAGE_EVENT, callback);
  window.addEventListener(JUDGE_TOUR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TOUR_STORAGE_EVENT, callback);
    window.removeEventListener(JUDGE_TOUR_EVENT, callback);
  };
}

function getStoredJudgeTourActive(): boolean {
  try {
    return window.sessionStorage.getItem(JUDGE_STEP_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function getServerJudgeTourActive(): boolean {
  return false;
}

function getStoredTourCompleted(): boolean {
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getServerTourCompleted(): boolean {
  return false;
}

function getStoredTourPending(): boolean {
  try {
    return window.sessionStorage.getItem(TOUR_PENDING_KEY) === "true";
  } catch {
    return false;
  }
}

function getServerTourPending(): boolean {
  return false;
}

function persistTourCompleted() {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, "true");
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
  window.dispatchEvent(new Event(TOUR_STORAGE_EVENT));
}

function setPendingTour(pending: boolean) {
  try {
    if (pending) {
      window.sessionStorage.setItem(TOUR_PENDING_KEY, "true");
    } else {
      window.sessionStorage.removeItem(TOUR_PENDING_KEY);
    }
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
  window.dispatchEvent(new Event(TOUR_STORAGE_EVENT));
}

export function ProductTourProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspaceId, isLoading: isWorkspaceLoading } = useWorkspace();

  const isMounted = useSyncExternalStore(
    subscribeNoop,
    getClientMounted,
    getServerMounted,
  );
  const hasCompletedTour = useSyncExternalStore(
    subscribeTourStorage,
    getStoredTourCompleted,
    getServerTourCompleted,
  );
  const isPendingTour = useSyncExternalStore(
    subscribeTourStorage,
    getStoredTourPending,
    getServerTourPending,
  );
  const isJudgeTourActive = useSyncExternalStore(
    subscribeTourStorage,
    getStoredJudgeTourActive,
    getServerJudgeTourActive,
  );

  const [manualRun, setManualRun] = useState(false);
  const [runId, setRunId] = useState(0);

  const shouldAutoStart =
    isMounted &&
    isAuthenticated &&
    !isWorkspaceLoading &&
    Boolean(activeWorkspaceId) &&
    pathname === "/dashboard" &&
    !hasCompletedTour &&
    !isJudgeTourActive;

  const shouldRunPending =
    isMounted &&
    isAuthenticated &&
    !isWorkspaceLoading &&
    Boolean(activeWorkspaceId) &&
    pathname === "/dashboard" &&
    isPendingTour &&
    !isJudgeTourActive;

  const isTourRunning = isMounted && (manualRun || shouldRunPending || shouldAutoStart);

  const startTour = useCallback(() => {
    if (pathname !== "/dashboard") {
      setPendingTour(true);
      router.push("/dashboard");
      return;
    }
    setPendingTour(false);
    setRunId((current) => current + 1);
    setManualRun(true);
  }, [pathname, router]);

  const stopTour = useCallback(() => {
    setPendingTour(false);
    setManualRun(false);
  }, []);

  const handleEvent = useCallback((data: EventData, controls: Controls) => {
    if (data.type === EVENTS.TOUR_START) {
      if (getStoredTourPending()) {
        setManualRun(true);
        setPendingTour(false);
      }
      return;
    }

    if (data.type === EVENTS.TARGET_NOT_FOUND) {
      if (data.index < PRODUCT_TOUR_STEPS.length - 1) {
        controls.next();
      } else {
        persistTourCompleted();
        setPendingTour(false);
        setManualRun(false);
      }
      return;
    }

    if (
      data.type === EVENTS.TOUR_END ||
      data.status === STATUS.FINISHED ||
      data.status === STATUS.SKIPPED
    ) {
      persistTourCompleted();
      setPendingTour(false);
      setManualRun(false);
    }
  }, []);

  const value = useMemo<ProductTourContextValue>(
    () => ({
      hasCompletedTour,
      isTourRunning,
      startTour,
      stopTour,
    }),
    [hasCompletedTour, isTourRunning, startTour, stopTour],
  );

  return (
    <ProductTourContext.Provider value={value}>
      {children}
      {isTourRunning ? (
        <Joyride
          key={runId}
          run={isTourRunning}
          continuous
          scrollToFirstStep
          steps={PRODUCT_TOUR_STEPS}
          tooltipComponent={TourTooltip}
          onEvent={handleEvent}
          options={{
            skipBeacon: true,
            overlayColor: "rgba(0, 0, 0, 0.45)",
            arrowColor: "var(--card)",
            backgroundColor: "var(--card)",
            textColor: "var(--card-foreground)",
            primaryColor: "var(--primary)",
            zIndex: 1000,
            spotlightRadius: 10,
            buttons: ["back", "close", "primary", "skip"],
          }}
        />
      ) : null}
    </ProductTourContext.Provider>
  );
}

export function useProductTour() {
  return useContext(ProductTourContext);
}
