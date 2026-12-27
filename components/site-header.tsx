"use client";

import { Award, Compass, MessageSquare } from "lucide-react";
import * as React from "react";
import { useCopilot } from "@/components/ai/copilot-drawer";
import { CommandSearch, SearchTrigger } from "@/components/command-search";
import { ModeToggle } from "@/components/mode-toggle";
import { useJudgeTour } from "@/components/onboarding/judge-tour";
import { useProductTour } from "@/components/onboarding/product-tour";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader() {
  const [searchOpen, setSearchOpen] = React.useState(false);
  const { open: copilotOpen, toggleOpen: toggleCopilot } = useCopilot();
  const { startTour, stopTour } = useProductTour();
  const { startJudgeTour, stopJudgeTour } = useJudgeTour();

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  return (
    <>
      <header className="@container/header flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
        <div className="flex w-full min-w-0 items-center gap-2 px-4 py-3 lg:px-6">
          <SidebarTrigger className="-ml-1 shrink-0" />
          <Separator
            orientation="vertical"
            className="mx-1 shrink-0 data-[orientation=vertical]:h-4"
          />
          <div className="min-w-0 max-w-xs flex-1" data-tour="command-search">
            <SearchTrigger onClick={() => setSearchOpen(true)} />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-tour="judge-tour-trigger"
              aria-label="Judge tour"
              title="Judge tour (partner showcase)"
              className="h-8 gap-1.5 px-2 text-xs @xl/header:px-2.5"
              onClick={() => {
                stopTour();
                startJudgeTour();
              }}
            >
              <Award className="text-primary size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden @xl/header:inline">Judge tour</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-tour="tour-replay"
              aria-label="Product tour"
              title="Product tour"
              className="h-8 gap-1.5 px-2 text-xs @xl/header:px-2.5"
              onClick={() => {
                stopJudgeTour();
                startTour();
              }}
            >
              <Compass className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden @xl/header:inline">Product tour</span>
            </Button>
            <ModeToggle />
            <Separator
              orientation="vertical"
              className="mx-0.5 shrink-0 data-[orientation=vertical]:h-4"
            />
            <Button
              type="button"
              variant={copilotOpen ? "secondary" : "outline"}
              size="sm"
              data-tour="copilot-trigger"
              aria-label="Toggle Copilot"
              title="Copilot (⌘J)"
              className="h-8 gap-1.5 px-2 text-xs @md/header:px-2.5"
              aria-expanded={copilotOpen}
              onClick={toggleCopilot}
            >
              <MessageSquare className="size-3.5 shrink-0" />
              <span className="hidden @md/header:inline">Copilot</span>
              <kbd className="bg-muted text-muted-foreground hidden rounded px-1 py-0.5 font-mono text-[10px] @2xl/header:inline-block">
                ⌘J
              </kbd>
            </Button>
          </div>
        </div>
      </header>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
