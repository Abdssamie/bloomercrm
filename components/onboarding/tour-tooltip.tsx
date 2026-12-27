"use client";

import { X } from "lucide-react";
import type { TooltipRenderProps } from "react-joyride";
import { Button } from "@/components/ui/button";

export function TourTooltip({
  index,
  isLastStep,
  size,
  step,
  backProps,
  closeProps,
  primaryProps,
  skipProps,
  tooltipProps,
}: TooltipRenderProps) {
  return (
    <div
      {...tooltipProps}
      className="bg-card text-card-foreground border-border w-[320px] max-w-[calc(100vw-2rem)] rounded-xl border p-4 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="text-muted-foreground font-mono text-[11px] font-medium uppercase tracking-wide">
            Step {index + 1} of {size}
          </p>
          {step.title ? (
            <h3 className="text-sm font-semibold leading-snug">{step.title}</h3>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground -mt-1 -mr-1 size-7 shrink-0"
          {...closeProps}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        {step.content}
      </p>

      <div className="mt-4 flex items-center justify-between gap-2">
        {!isLastStep ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground h-8 px-2 text-xs"
            {...skipProps}
          >
            Skip
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {index > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs"
              {...backProps}
            >
              Back
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            className="h-8 px-3 text-xs"
            {...primaryProps}
          >
            {isLastStep ? "Finish" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}
