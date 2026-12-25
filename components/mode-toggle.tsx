"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { type MouseEvent, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useCircularTransition } from "@/hooks/use-circular-transition";
import "./circular-transition.css";

interface ModeToggleProps {
  variant?: "outline" | "ghost" | "default";
}

function subscribe() {
  return () => {};
}

export function ModeToggle({ variant = "outline" }: ModeToggleProps) {
  const { resolvedTheme } = useTheme();
  const { toggleTheme } = useCircularTransition();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const handleToggle = (event: MouseEvent<HTMLButtonElement>) => {
    toggleTheme(event);
  };

  const isDarkMode = mounted && resolvedTheme === "dark";

  return (
    <Button
      variant={variant}
      size="icon"
      onClick={handleToggle}
      className="mode-toggle-button relative cursor-pointer overflow-hidden"
    >
      {isDarkMode ? (
        <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-transform duration-300" />
      ) : (
        <Moon className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-transform duration-300" />
      )}
      <span className="sr-only">
        Switch to {isDarkMode ? "light" : "dark"} mode
      </span>
    </Button>
  );
}
