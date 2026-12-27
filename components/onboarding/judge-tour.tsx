"use client";

import { Award, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  type EventData,
  EVENTS,
  Joyride,
  STATUS,
  type Step,
  type TooltipRenderProps,
} from "react-joyride";
import { toast } from "sonner";
import { useCopilot } from "@/components/ai/copilot-drawer";
import {
  JUDGE_TOUR_STEPS,
  type JudgeTourStep,
} from "@/components/onboarding/judge-tour-steps";
import { Button } from "@/components/ui/button";

const JUDGE_STEP_STORAGE_KEY = "bloomshine:judge-tour-step:v1";
const JUDGE_TOUR_EVENT = "bloomshine:judge-tour-change";

interface JudgeTourContextValue {
  isActive: boolean;
  stepIndex: number;
  startJudgeTour: () => void;
  stopJudgeTour: () => void;
  goToStep: (index: number) => void;
}

const DEFAULT_CONTEXT: JudgeTourContextValue = {
  isActive: false,
  stepIndex: 0,
  startJudgeTour: () => {},
  stopJudgeTour: () => {},
  goToStep: () => {},
};

const JudgeTourContext = createContext<JudgeTourContextValue>(DEFAULT_CONTEXT);

function subscribeJudgeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(JUDGE_TOUR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(JUDGE_TOUR_EVENT, callback);
  };
}

function getStoredStepIndex(): number {
  try {
    const raw = window.sessionStorage.getItem(JUDGE_STEP_STORAGE_KEY);
    if (raw === null) return -1;
    const parsed = Number.parseInt(raw, 10);
    if (
      Number.isNaN(parsed) ||
      parsed < 0 ||
      parsed >= JUDGE_TOUR_STEPS.length
    ) {
      return -1;
    }
    return parsed;
  } catch {
    return -1;
  }
}

function getServerStepIndex(): number {
  return -1;
}

function writeStoredStepIndex(index: number | null) {
  try {
    if (index === null) {
      window.sessionStorage.removeItem(JUDGE_STEP_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(JUDGE_STEP_STORAGE_KEY, String(index));
    }
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
  window.dispatchEvent(new Event(JUDGE_TOUR_EVENT));
}

function splitRoute(route: string): { path: string; search: string } {
  const idx = route.indexOf("?");
  if (idx === -1) return { path: route, search: "" };
  return { path: route.slice(0, idx), search: route.slice(idx + 1) };
}

function matchesStepRoute(
  step: JudgeTourStep,
  pathname: string,
  searchParams: ReturnType<typeof useSearchParams>,
): boolean {
  if (step.autoAction === "open-first-campaign") {
    return pathname === "/campaigns" || pathname.startsWith("/campaigns/");
  }
  const { path, search } = splitRoute(step.route);
  if (pathname !== path) {
    return false;
  }
  if (!search) {
    return true;
  }
  const currentSearch = searchParams?.toString() ?? "";
  return currentSearch.includes(search);
}

function useResolvedTarget(
  step: JudgeTourStep | null,
  enabled: boolean,
): string | null {
  const subscribeDom = useCallback(
    (callback: () => void) => {
      if (!enabled || !step || typeof MutationObserver === "undefined") {
        return () => {};
      }
      const observer = new MutationObserver(callback);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-state", "data-copilot", "data-tour"],
      });
      return () => observer.disconnect();
    },
    [enabled, step],
  );

  const getSnapshot = useCallback((): string | null => {
    if (!enabled || !step || typeof document === "undefined") {
      return null;
    }
    if (document.querySelector(step.target)) {
      return step.target;
    }
    if (step.fallbackTarget && document.querySelector(step.fallbackTarget)) {
      return step.fallbackTarget;
    }
    return null;
  }, [enabled, step]);

  return useSyncExternalStore(subscribeDom, getSnapshot, () => null);
}

const STACK_KEYWORD_PATTERN =
  /(@convex-dev\/agent|WorkOS AuthKit|Firecrawl v2|Sentry v11|Supermemory|Firecrawl|Composio|Convex|WorkOS|Sentry|Treg)/g;

function renderHighlightedDescription(text: string): ReactNode[] {
  const parts = text.split(STACK_KEYWORD_PATTERN);
  return parts.map((part, index) => {
    const isKeyword = index % 2 === 1;
    if (!isKeyword) {
      return part;
    }
    return (
      <mark
        key={`${part}-${index}`}
        className="bg-primary/15 text-foreground ring-primary/25 rounded px-1 py-px font-medium ring-1 ring-inset"
      >
        {part}
      </mark>
    );
  });
}

function JudgeJoyrideTooltip({
  judgeStep,
  stepIndex,
  totalSteps,
  onPrev,
  onNext,
  onClose,
  tooltipProps,
}: TooltipRenderProps & {
  judgeStep: JudgeTourStep;
  stepIndex: number;
  totalSteps: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const progressPct = Math.round(((stepIndex + 1) / totalSteps) * 100);

  return (
    <div
      {...tooltipProps}
      data-slot="judge-tour-tooltip"
      className="bg-card text-card-foreground border-border w-[380px] max-w-[calc(100vw-2rem)] rounded-xl border p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="text-muted-foreground flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wide">
            <Award className="text-primary size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Judge tour · Step {stepIndex + 1} of {totalSteps}
            </span>
          </div>
          <h3 className="text-sm font-semibold leading-snug">{judgeStep.title}</h3>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground -mt-1 -mr-1 size-7 shrink-0"
          aria-label="Close Judge tour"
          onClick={onClose}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div
        className="bg-muted mt-2.5 h-1 w-full overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <div
          className="bg-primary h-full rounded-full transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
        {renderHighlightedDescription(judgeStep.description)}
      </p>

      <div className="mt-4 flex items-center justify-between gap-2">
        {!isLast ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground h-8 px-2 text-xs"
            onClick={onClose}
          >
            Skip
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {!isFirst ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs"
              onClick={onPrev}
            >
              Back
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            className="h-8 px-3 text-xs"
            onClick={onNext}
          >
            {isLast ? "Finish" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function JudgeTourRunner({
  step,
  stepIndex,
  onPrev,
  onNext,
  onClose,
}: {
  step: JudgeTourStep;
  stepIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { setOpen: setCopilotOpen } = useCopilot();
  const performedActionForRef = useRef<string | null>(null);

  const onRoute = matchesStepRoute(step, pathname, searchParams);

  useEffect(() => {
    if (!onRoute) {
      const { path, search } = splitRoute(step.route);
      const currentSearch = searchParams?.toString() ?? "";
      if (pathname !== path || (search && !currentSearch.includes(search))) {
        router.push(step.route);
      }
      return;
    }

    if (performedActionForRef.current === step.id) {
      return;
    }

    if (step.autoAction === "open-copilot") {
      performedActionForRef.current = step.id;
      setCopilotOpen(true);
      return;
    }

    if (step.autoAction === "close-copilot") {
      performedActionForRef.current = step.id;
      setCopilotOpen(false);
      return;
    }

    if (
      step.autoAction === "deals-kanban" ||
      step.autoAction === "tasks-kanban"
    ) {
      const timer = window.setTimeout(() => {
        const btn = document.querySelector<HTMLButtonElement>(
          'button[aria-label="Kanban view"]',
        );
        if (btn) {
          btn.click();
          performedActionForRef.current = step.id;
        }
      }, 250);
      return () => window.clearTimeout(timer);
    }

    if (step.autoAction === "deals-list") {
      const timer = window.setTimeout(() => {
        const btn = document.querySelector<HTMLButtonElement>(
          'button[aria-label="List view"]',
        );
        if (btn) {
          btn.click();
          performedActionForRef.current = step.id;
        }
      }, 250);
      return () => window.clearTimeout(timer);
    }

    if (step.autoAction === "open-first-campaign") {
      if (pathname.startsWith("/campaigns/")) {
        performedActionForRef.current = step.id;
        return;
      }
      const timer = window.setTimeout(() => {
        const link = document.querySelector<HTMLAnchorElement>(
          'a[href^="/campaigns/"]',
        );
        if (link) {
          const href = link.getAttribute("href");
          if (href) {
            performedActionForRef.current = step.id;
            router.push(href);
          }
        }
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [onRoute, step, pathname, searchParams, router, setCopilotOpen]);

  const resolvedTarget = useResolvedTarget(step, onRoute);

  const joyrideSteps = useMemo<Step[]>(() => {
    if (!resolvedTarget) return [];
    return [
      {
        target: resolvedTarget,
        title: step.title,
        content: step.description,
        placement: step.placement,
      },
    ];
  }, [resolvedTarget, step.title, step.description, step.placement]);

  const handleEvent = useCallback(
    (data: EventData) => {
      if (data.type === EVENTS.TOUR_END && data.status === STATUS.SKIPPED) {
        onClose();
      }
    },
    [onClose],
  );

  if (!onRoute || !resolvedTarget || joyrideSteps.length === 0) {
    return null;
  }

  return (
    <Joyride
      key={`${step.id}-${resolvedTarget}`}
      run
      continuous
      scrollToFirstStep
      steps={joyrideSteps}
      onEvent={handleEvent}
      tooltipComponent={(props) => (
        <JudgeJoyrideTooltip
          {...props}
          judgeStep={step}
          stepIndex={stepIndex}
          totalSteps={JUDGE_TOUR_STEPS.length}
          onPrev={onPrev}
          onNext={onNext}
          onClose={onClose}
        />
      )}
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
  );
}

export function JudgeTourProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { setOpen: setCopilotOpen } = useCopilot();
  const storedIndex = useSyncExternalStore(
    subscribeJudgeStorage,
    getStoredStepIndex,
    getServerStepIndex,
  );

  const isActive = storedIndex >= 0;
  const activeStep = isActive ? (JUDGE_TOUR_STEPS[storedIndex] ?? null) : null;

  const goToStep = useCallback(
    (index: number) => {
      if (index < 0 || index >= JUDGE_TOUR_STEPS.length) {
        writeStoredStepIndex(null);
        setCopilotOpen(false);
        return;
      }
      const nextStep = JUDGE_TOUR_STEPS[index];
      let destination = nextStep.route;
      if (nextStep.autoAction === "open-first-campaign") {
        const campaignLink = document.querySelector<HTMLAnchorElement>(
          'a[href^="/campaigns/"]',
        );
        const href = campaignLink?.getAttribute("href");
        if (href) {
          destination = href;
        }
      }

      writeStoredStepIndex(index);
      if (nextStep.autoAction === "open-copilot") {
        setCopilotOpen(true);
      } else {
        setCopilotOpen(false);
      }
      router.push(destination);
    },
    [router, setCopilotOpen],
  );

  const startJudgeTour = useCallback(() => {
    goToStep(0);
  }, [goToStep]);

  const stopJudgeTour = useCallback(() => {
    writeStoredStepIndex(null);
    setCopilotOpen(false);
  }, [setCopilotOpen]);

  const value = useMemo<JudgeTourContextValue>(
    () => ({
      isActive,
      stepIndex: isActive ? storedIndex : 0,
      startJudgeTour,
      stopJudgeTour,
      goToStep,
    }),
    [isActive, storedIndex, startJudgeTour, stopJudgeTour, goToStep],
  );

  return (
    <JudgeTourContext.Provider value={value}>
      {children}
      {isActive && activeStep ? (
        <Suspense fallback={null}>
          <JudgeTourRunner
            key={activeStep.id}
            step={activeStep}
            stepIndex={storedIndex}
            onPrev={() => goToStep(storedIndex - 1)}
            onNext={() => {
              if (storedIndex >= JUDGE_TOUR_STEPS.length - 1) {
                stopJudgeTour();
                toast.success("Judge tour complete!");
              } else {
                goToStep(storedIndex + 1);
              }
            }}
            onClose={stopJudgeTour}
          />
        </Suspense>
      ) : null}
    </JudgeTourContext.Provider>
  );
}

export function useJudgeTour() {
  return useContext(JudgeTourContext);
}
