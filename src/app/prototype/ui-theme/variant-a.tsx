// PROTOTYPE variant A — Gothic Terminal
// Dense green-on-black, scanline texture, typewriter input, glowing decay bars.

"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import type { Job } from "@/lib/types";

// --- Scanline overlay ---
function Scanlines() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0"
      style={{
        background:
          "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.15) 2px, rgba(0,0,0,0.15) 4px)",
        zIndex: 50,
        mixBlendMode: "multiply",
      }}
    />
  );
}

// --- Glowing decay bar ---
function GlowBar({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const hue = Math.round(120 - pct * 1.2); // green → red
  const color = `hsl(${hue}, 90%, 50%)`;
  return (
    <div className="w-full h-1.5 rounded-full bg-black border border-zinc-800 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-700"
        style={{
          width: `${pct}%`,
          background: color,
          boxShadow: `0 0 6px ${color}, 0 0 12px ${color}44`,
        }}
      />
    </div>
  );
}

// --- Typewriter input ---
function TerminalInput() {
  const [value, setValue] = useState("");
  const [blink, setBlink] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router_push = (href: string) => { window.location.href = href; };

  useEffect(() => {
    const t = setInterval(() => setBlink((b) => !b), 530);
    return () => clearInterval(t);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: value.trim() }),
      });
      const data = await res.json() as { jobId?: string; error?: string };
      if (!res.ok) { setError(data.error ?? "error"); return; }
      if (data.jobId) router_push(`/p/${data.jobId}`);
    } catch { setError("network error"); }
    finally { setLoading(false); }
  };

  return (
    <form onSubmit={submit} className="font-mono">
      <div
        className="flex items-center gap-0 border border-green-700 rounded bg-black px-4 py-3 focus-within:border-green-400 focus-within:shadow-[0_0_12px_rgba(74,222,128,0.3)] transition-all"
      >
        <span className="text-green-500 mr-2 select-none">{'$>'}</span>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="flex-1 bg-transparent text-green-300 outline-none placeholder:text-green-900 caret-transparent text-sm"
          placeholder="npm-package-name"
          disabled={loading}
          autoComplete="off"
          spellCheck={false}
          aria-label="Package name"
        />
        {/* fake cursor */}
        <span
          aria-hidden="true"
          className="inline-block w-2 h-4 bg-green-400 ml-0.5 transition-opacity duration-100"
          style={{ opacity: blink && !loading ? 1 : 0 }}
        />
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="ml-4 text-xs text-green-900 bg-green-500 hover:bg-green-400 disabled:opacity-30 disabled:cursor-not-allowed px-3 py-1 rounded transition-colors font-bold"
        >
          {loading ? "RUNNING…" : "EXECUTE"}
        </button>
      </div>
      {error && (
        <p className="text-red-500 text-xs mt-1 font-mono">ERR: {error}</p>
      )}
    </form>
  );
}

// --- Verdict chip ---
function VerdictChip({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const map: Record<string, string> = {
    REVIVED: "text-green-400 border-green-700",
    PARTIAL: "text-yellow-400 border-yellow-700",
    BLOCKED: "text-red-500 border-red-800",
  };
  return (
    <span className={`text-[10px] font-mono border px-1.5 py-0.5 rounded ${map[verdict] ?? "text-zinc-500 border-zinc-700"}`}>
      {verdict}
    </span>
  );
}

// --- Single record row ---
function TerminalRow({ job }: { job: Job }) {
  const statusColor =
    job.status === "done" ? "text-green-500" :
    job.status === "running" ? "text-blue-400" :
    job.status === "failed" ? "text-red-500" : "text-zinc-500";

  return (
    <Link
      href={`/p/${job.id}`}
      className="flex items-center gap-4 px-4 py-2.5 font-mono text-xs border-b border-zinc-900 hover:bg-green-950/30 hover:border-green-900 transition-colors group"
    >
      {/* name */}
      <span className="text-green-300 w-40 truncate shrink-0 group-hover:text-green-200">
        {job.pkg}
      </span>
      {/* version */}
      <span className="text-zinc-600 w-16 shrink-0">@{job.version}</span>
      {/* decay bar */}
      <div className="flex-1 min-w-0">
        {job.rotBefore !== null ? (
          <div className="flex items-center gap-2">
            <GlowBar score={job.rotBefore} />
            <span className="text-zinc-500 w-6 text-right shrink-0">{job.rotBefore}</span>
          </div>
        ) : (
          <span className="text-zinc-700">—</span>
        )}
      </div>
      {/* status */}
      <span className={`w-16 shrink-0 text-right ${statusColor}`}>{job.status}</span>
      {/* verdict */}
      <div className="w-16 shrink-0 text-right">
        <VerdictChip verdict={job.verdict} />
      </div>
    </Link>
  );
}

// --- Main export ---
export function VariantA({ jobs }: { jobs: Job[] }) {
  return (
    <div className="min-h-screen bg-black text-green-300 font-mono">
      <Scanlines />

      {/* Header */}
      <header className="border-b border-green-900 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-widest text-green-400"
              style={{ textShadow: "0 0 8px rgba(74,222,128,0.6)" }}>
              ▓▓ GRAVEYARD.SYS
            </h1>
            <p className="text-green-900 text-xs mt-0.5 tracking-widest">
              NPM PACKAGE RESURRECTION TERMINAL v2.1
            </p>
          </div>
          <div className="text-green-900 text-xs text-right hidden sm:block">
            <div>PACKAGES: {jobs.length}</div>
            <div>STATUS: ONLINE</div>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-6">
        {/* Input */}
        <section className="mb-8">
          <p className="text-green-700 text-xs mb-2 tracking-wide uppercase">
            // enter target package identifier
          </p>
          <TerminalInput />
        </section>

        {/* Table header */}
        {jobs.length > 0 && (
          <div className="flex items-center gap-4 px-4 py-1.5 font-mono text-[10px] text-green-900 uppercase tracking-widest border-b border-green-900 mb-1">
            <span className="w-40 shrink-0">PACKAGE</span>
            <span className="w-16 shrink-0">VER</span>
            <span className="flex-1">ROT SCORE</span>
            <span className="w-16 shrink-0 text-right">STATUS</span>
            <span className="w-16 shrink-0 text-right">VERDICT</span>
          </div>
        )}

        {/* Rows */}
        {jobs.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-green-900 text-sm animate-pulse">
              _ AWAITING TARGET PACKAGE _
            </p>
          </div>
        ) : (
          <div className="border border-green-900 rounded overflow-hidden">
            {jobs.map((job) => <TerminalRow key={job.id} job={job} />)}
          </div>
        )}
      </div>
    </div>
  );
}
