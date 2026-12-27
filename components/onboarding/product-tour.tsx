"use client";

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

const TOUR_STORAGE_KEY = "bloomshine:product-tour-completed:v1";
const TOUR_STORAGE_EVENT = "bloomshine:product-tour-change";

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
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TOUR_STORAGE_EVENT, callback);
  };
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

function persistTourCompleted() {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, "true");
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
  window.dispatchEvent(new Event(TOUR_STORAGE_EVENT));
}

export function ProductTourProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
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

  const [run, setRun] = useState(false);
  const [runId, setRunId] = useState(0);

  const startTour = useCallback(() => {
    if (pathname !== "/") {
      router.push("/");
    }
    setRunId((current) => current + 1);
    setRun(true);
  }, [pathname, router]);

  const stopTour = useCallback(() => {
    setRun(false);
  }, []);

  const handleEvent = useCallback((data: EventData, controls: Controls) => {
    if (data.type === EVENTS.TARGET_NOT_FOUND) {
      if (data.index < PRODUCT_TOUR_STEPS.length - 1) {
        controls.next();
      } else {
        persistTourCompleted();
        setRun(false);
      }
      return;
    }

    if (
      data.type === EVENTS.TOUR_END ||
      data.status === STATUS.FINISHED ||
      data.status === STATUS.SKIPPED
    ) {
      persistTourCompleted();
      setRun(false);
    }
  }, []);

  const value = useMemo<ProductTourContextValue>(
    () => ({
      hasCompletedTour,
      isTourRunning: run,
      startTour,
      stopTour,
    }),
    [hasCompletedTour, run, startTour, stopTour],
  );

  return (
    <ProductTourContext.Provider value={value}>
      {children}
      {isMounted && run ? (
        <Joyride
          key={runId}
          run={run}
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
