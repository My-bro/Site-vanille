"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** Les deux icônes sont dans la page, le thème choisit laquelle s’affiche : rien à recalculer au chargement. */
export function ThemeToggle({ className, label }: { className?: string; label?: boolean }) {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#2a1a11" : "#ffffff");
  };
  return (
    <button type="button" onClick={toggle} aria-label="Changer de thème, clair ou sombre" className={cn("flex min-h-11 min-w-11 items-center justify-center gap-3", className)}>
      <Moon className="size-5 dark:hidden" strokeWidth={1.5} />
      <Sun className="hidden size-5 dark:block" strokeWidth={1.5} />
      {label && <><span className="dark:hidden">Passer en mode sombre</span><span className="hidden dark:inline">Passer en mode clair</span></>}
    </button>
  );
}
