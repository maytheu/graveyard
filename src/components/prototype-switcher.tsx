"use client";

// PROTOTYPE — variant + theme switcher bar. Remove from main before shipping.

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useCallback } from "react";
import type { ProtoTheme } from "@/app/prototype/ui-theme/theme-css";

const VARIANTS = ["A", "B", "C"] as const;
const VARIANT_NAMES: Record<string, string> = {
  A: "Gothic Terminal",
  B: "Forensic Report",
  C: "Neon Crypt",
};

export function PrototypeSwitcher({ current, theme }: { current: string; theme: ProtoTheme }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const go = useCallback(
    (next: { variant?: string; theme?: ProtoTheme }) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.variant) params.set("variant", next.variant);
      if (next.theme) params.set("theme", next.theme);
      router.replace(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  const cycle = useCallback(
    (dir: 1 | -1) => {
      const idx = VARIANTS.indexOf(current as (typeof VARIANTS)[number]);
      go({ variant: VARIANTS[(idx + dir + VARIANTS.length) % VARIANTS.length] });
    },
    [current, go]
  );

  const toggleTheme = useCallback(() => {
    go({ theme: theme === "dark" ? "light" : "dark" });
  }, [go, theme]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const editable = (e.target as HTMLElement)?.isContentEditable;
      if (tag === "INPUT" || tag === "TEXTAREA" || editable) return;
      if (e.key === "ArrowLeft") cycle(-1);
      if (e.key === "ArrowRight") cycle(1);
      if (e.key === "t" || e.key === "T") toggleTheme();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [cycle, toggleTheme]);

  if (process.env.NODE_ENV === "production") return null;

  return (
    <div
      style={{ zIndex: 9999 }}
      className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1.5 sm:gap-2 bg-black/90 border border-zinc-600 rounded-full px-2.5 sm:px-4 py-2 shadow-2xl backdrop-blur-sm select-none max-w-[calc(100vw-1rem)]"
      aria-label="Prototype variant switcher"
    >
      <button
        onClick={() => cycle(-1)}
        className="text-zinc-400 hover:text-white w-6 h-6 shrink-0 flex items-center justify-center rounded-full hover:bg-zinc-700 transition-colors"
        aria-label="Previous variant"
      >
        ←
      </button>

      <div className="flex items-center gap-1 sm:gap-1.5 justify-center">
        {VARIANTS.map((v) => (
          <button
            key={v}
            onClick={() => go({ variant: v })}
            className={`font-mono text-xs px-2 sm:px-2.5 py-1 rounded-full transition-all whitespace-nowrap ${
              v === current
                ? "bg-white text-black font-bold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            {v}
            {v === current && (
              <span className="ml-1 text-zinc-500 font-normal hidden md:inline">
                {VARIANT_NAMES[v]}
              </span>
            )}
          </button>
        ))}
      </div>

      <button
        onClick={() => cycle(1)}
        className="text-zinc-400 hover:text-white w-6 h-6 shrink-0 flex items-center justify-center rounded-full hover:bg-zinc-700 transition-colors"
        aria-label="Next variant"
      >
        →
      </button>

      <span className="w-px h-4 bg-zinc-700 shrink-0" aria-hidden="true" />

      <button
        onClick={toggleTheme}
        className="flex items-center gap-1.5 text-zinc-300 hover:text-white font-mono text-xs px-1.5 sm:px-2 py-1 rounded-full hover:bg-zinc-800 transition-colors shrink-0"
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        title="Toggle theme (T)"
      >
        <span aria-hidden="true">{theme === "dark" ? "☾" : "☀"}</span>
        <span className="hidden sm:inline">{theme}</span>
      </button>

      <span className="text-zinc-600 text-xs font-mono hidden lg:inline">PROTOTYPE</span>
    </div>
  );
}