// PROTOTYPE variant A — Gothic Terminal
// Dense green-on-black terminal; scanline sweep, glowing decay bars,
// phosphor paper theme in light mode. Tokens live in theme-css.ts.

"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { Job } from "@/lib/types";

// --- Scanline overlay + slow sweep ---
function Scanlines() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 50 }}>
      <div
        className="absolute inset-0"
        style={{
          background:
            "repeating-linear-gradient(0deg, transparent, transparent 2px, var(--scan) 2px, var(--scan) 4px)",
          mixBlendMode: "multiply",
        }}
      />
      <div
        className="proto-scan absolute inset-x-0 h-1/3"
        style={{ background: "linear-gradient(180deg, transparent, var(--glow), transparent)", opacity: 0.25 }}
      />
    </div>
  );
}

// --- Glowing decay bar ---
function GlowBar({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const color = pct >= 70 ? "var(--bad)" : pct >= 40 ? "var(--warn)" : "var(--ok)";
  return (
    <div className="w-full h-1.5 rounded-full bg-[var(--panel-2)] border pv-hairline overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-700"
        style={{
          width: `${pct}%`,
          background: color,
          boxShadow: `0 0 6px ${color}`,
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
      if (data.jobId) window.location.href = `/p/${data.jobId}`;
    } catch { setError("network error"); }
    finally { setLoading(false); }
  };

  return (
    <form onSubmit={submit} className="font-mono">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border pv-hairline rounded bg-[var(--panel)] px-3 sm:px-4 py-3 focus-within:shadow-[0_0_12px_var(--glow)] transition-shadow">
        <span className="text-[var(--strong)] select-none">{'$>'}</span>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-[var(--fg)] outline-none placeholder:text-[var(--dim)] caret-transparent text-sm"
          placeholder="npm-package-name"
          disabled={loading}
          autoComplete="off"
          spellCheck={false}
          aria-label="Package name"
        />
        <span
          aria-hidden="true"
          className="hidden sm:inline-block w-2 h-4 bg-[var(--strong)] transition-opacity duration-100"
          style={{ opacity: blink && !loading ? 1 : 0 }}
        />
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="ml-auto sm:ml-4 text-xs text-[var(--bg)] bg-[var(--strong)] hover:bg-[var(--accent)] disabled:opacity-30 disabled:cursor-not-allowed px-3 py-1 rounded transition-colors font-bold"
        >
          {loading ? "RUNNING…" : "EXECUTE"}
        </button>
      </div>
      {error && <p className="text-[var(--bad)] text-xs mt-1 font-mono">ERR: {error}</p>}
    </form>
  );
}

function VerdictChip({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const map: Record<string, string> = {
    REVIVED: "var(--ok)",
    PARTIAL: "var(--warn)",
    BLOCKED: "var(--bad)",
  };
  const color = map[verdict];
  return (
    <span
      className="text-[10px] font-mono border px-1.5 py-0.5 rounded"
      style={color ? { color, borderColor: color } : undefined}
    >
      {verdict}
    </span>
  );
}

function statusColor(status: string): string {
  return status === "done" ? "var(--ok)"
    : status === "running" ? "var(--run)"
    : status === "failed" ? "var(--bad)"
    : status === "refused" ? "var(--warn)"
    : "var(--muted)";
}

function TerminalRow({ job, index }: { job: Job; index: number }) {
  return (
    <Link
      href={`/p/${job.id}`}
      className="proto-rise group block px-4 py-3 font-mono text-xs border-b pv-hairline hover:bg-[var(--panel-2)] transition-colors"
      style={{ "--i": index } as React.CSSProperties}
    >
      {/* Mobile: two compact lines */}
      <div className="sm:hidden">
        <div className="flex items-baseline gap-2">
          <span className="text-[var(--strong)] truncate group-hover:text-[var(--accent)]">{job.pkg}</span>
          <span className="text-[var(--dim)] shrink-0">@{job.version}</span>
          <div className="ml-auto shrink-0"><VerdictChip verdict={job.verdict} /></div>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: statusColor(job.status) }} />
          <span className="text-[var(--muted)] shrink-0">{job.status}</span>
          <div className="flex-1 min-w-0 flex items-center gap-2">
            {job.rotBefore !== null ? (
              <>
                <GlowBar score={job.rotBefore} />
                <span className="text-[var(--dim)] w-6 text-right shrink-0">{job.rotBefore}</span>
              </>
            ) : <span className="text-[var(--dim)]">—</span>}
          </div>
        </div>
      </div>

      {/* Desktop: fixed columns */}
      <div className="hidden sm:grid sm:grid-cols-[11rem_4rem_1fr_4rem_4rem] items-center gap-4">
        <span className="text-[var(--strong)] truncate group-hover:text-[var(--accent)]">{job.pkg}</span>
        <span className="text-[var(--dim)]">@{job.version}</span>
        <div className="min-w-0 flex items-center gap-2">
          {job.rotBefore !== null ? (
            <>
              <GlowBar score={job.rotBefore} />
              <span className="text-[var(--muted)] w-6 text-right shrink-0">{job.rotBefore}</span>
            </>
          ) : <span className="text-[var(--dim)]">—</span>}
        </div>
        <span className="text-right" style={{ color: statusColor(job.status) }}>{job.status}</span>
        <div className="text-right"><VerdictChip verdict={job.verdict} /></div>
      </div>
    </Link>
  );
}

// --- Main export ---
export function VariantA({ jobs }: { jobs: Job[] }) {
  return (
    <div className="min-h-screen pb-28 font-mono text-[var(--fg)]" style={{ backgroundColor: "var(--bg)" }}>
      <Scanlines />

      <header className="relative border-b pv-hairline px-4 sm:px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div>
            <h1
              className="proto-flicker text-lg font-bold tracking-widest text-[var(--strong)]"
              style={{ textShadow: "0 0 8px var(--glow)" }}
            >
              ▓▓ GRAVEYARD.SYS
            </h1>
            <p className="text-[var(--dim)] text-xs mt-0.5 tracking-widest">
              NPM PACKAGE RESURRECTION TERMINAL v2.1
            </p>
          </div>
          <div className="text-[var(--dim)] text-xs text-right hidden sm:block">
            <div>PACKAGES: {jobs.length}</div>
            <div>STATUS: ONLINE</div>
          </div>
        </div>
      </header>

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <section className="mb-8">
          <p className="text-[var(--muted)] text-xs mb-2 tracking-wide uppercase">
            {"// enter target package identifier"}
          </p>
          <TerminalInput />
        </section>

        {jobs.length > 0 && (
          <div className="hidden sm:grid grid-cols-[11rem_4rem_1fr_4rem_4rem] items-center gap-4 px-4 py-1.5 text-[10px] text-[var(--muted)] uppercase tracking-widest border-b pv-hairline mb-1">
            <span>PACKAGE</span>
            <span>VER</span>
            <span>ROT SCORE</span>
            <span className="text-right">STATUS</span>
            <span className="text-right">VERDICT</span>
          </div>
        )}

        {jobs.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-[var(--muted)] text-sm animate-pulse">_ AWAITING TARGET PACKAGE _</p>
          </div>
        ) : (
          <div className="border pv-hairline rounded overflow-hidden bg-[var(--panel)]">
            {jobs.map((job, i) => <TerminalRow key={job.id} job={job} index={i} />)}
          </div>
        )}
      </div>
    </div>
  );
}