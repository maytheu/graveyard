"use client";

// PROTOTYPE — variant switcher bar. Remove from main before shipping.

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useCallback } from "react";

const VARIANTS = ["A", "B", "C"] as const;
const VARIANT_NAMES: Record<string, string> = {
  A: "Gothic Terminal",
  B: "Forensic Report",
  C: "Neon Crypt",
};

export function PrototypeSwitcher({ current }: { current: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const go = useCallback(
    (v: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("variant", v);
      router.replace(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  const cycle = useCallback(
    (dir: 1 | -1) => {
      const idx = VARIANTS.indexOf(current as (typeof VARIANTS)[number]);
      const next = VARIANTS[(idx + dir + VARIANTS.length) % VARIANTS.length];
      go(next);
    },
    [current, go]
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const editable = (e.target as HTMLElement)?.isContentEditable;
      if (tag === "INPUT" || tag === "TEXTAREA" || editable) return;
      if (e.key === "ArrowLeft") cycle(-1);
      if (e.key === "ArrowRight") cycle(1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [cycle]);

  if (process.env.NODE_ENV === "production") return null;

  return (
    <div
      style={{ zIndex: 9999 }}
      className="fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-black/90 border border-zinc-600 rounded-full px-4 py-2 shadow-2xl backdrop-blur-sm select-none"
      aria-label="Prototype variant switcher"
    >
      <button
        onClick={() => cycle(-1)}
        className="text-zinc-400 hover:text-white w-6 h-6 flex items-center justify-center rounded-full hover:bg-zinc-700 transition-colors"
        aria-label="Previous variant"
      >
        ←
      </button>

      <div className="flex items-center gap-1.5 min-w-[14rem] justify-center">
        {VARIANTS.map((v) => (
          <button
            key={v}
            onClick={() => go(v)}
            className={`font-mono text-xs px-2.5 py-1 rounded-full transition-all ${
              v === current
                ? "bg-white text-black font-bold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            {v}
            {v === current && (
              <span className="ml-1 text-zinc-500 font-normal hidden sm:inline">
                {VARIANT_NAMES[v]}
              </span>
            )}
          </button>
        ))}
      </div>

      <button
        onClick={() => cycle(1)}
        className="text-zinc-400 hover:text-white w-6 h-6 flex items-center justify-center rounded-full hover:bg-zinc-700 transition-colors"
        aria-label="Next variant"
      >
        →
      </button>

      <span className="text-zinc-600 text-xs font-mono ml-1 hidden sm:block">PROTOTYPE</span>
    </div>
  );
}
