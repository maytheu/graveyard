// PROTOTYPE variant B — Forensic Report
// Sepia newsprint by default, "night edition" in dark mode. Tokens in theme-css.ts.

"use client";

import { useState } from "react";
import Link from "next/link";
import type { Job } from "@/lib/types";

function ForensicForm() {
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  };

  return (
    <form onSubmit={submit} className="max-w-lg">
      <div className="flex flex-col sm:flex-row">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="package-name"
          className="flex-1 bg-[var(--panel-2)] border pv-hairline rounded sm:rounded-r-none sm:border-r-0 px-4 py-2.5 text-[var(--fg)] placeholder:text-[var(--dim)] font-mono text-sm focus:outline-none focus:shadow-[0_0_0_2px_var(--glow)] transition-shadow"
          disabled={loading}
          autoComplete="off"
          spellCheck={false}
          aria-label="npm package name"
        />
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="bg-[var(--rule)] text-[var(--panel)] font-semibold text-sm px-5 py-2.5 rounded sm:rounded-l-none border pv-rule hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          {loading ? "Filing…" : "Open Case"}
        </button>
      </div>
      {error && <p role="alert" className="text-[var(--bad)] text-xs mt-2">{error}</p>}
    </form>
  );
}

// --- Decay indicator (ink-stamped circle) ---
function RotStamp({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const severity =
    pct >= 80 ? { label: "CRITICAL", color: "var(--bad)" } :
    pct >= 60 ? { label: "SEVERE", color: "var(--warn)" } :
    pct >= 40 ? { label: "MODERATE", color: "var(--warn)" } :
               { label: "MILD", color: "var(--ok)" };

  return (
    <div
      className="w-14 h-14 rounded-full border-4 flex flex-col items-center justify-center transition-transform duration-300 group-hover:rotate-0"
      role="meter"
      aria-label={`Decay score: ${pct}`}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{ borderColor: severity.color, color: severity.color, transform: "rotate(-8deg)" }}
    >
      <span className="font-mono font-black text-sm">{pct}</span>
      <span className="font-mono text-[8px] tracking-widest">{severity.label}</span>
    </div>
  );
}

function VerdictStamp({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const color =
    verdict === "REVIVED" ? "var(--ok)" :
    verdict === "PARTIAL" ? "var(--warn)" :
    verdict === "BLOCKED" ? "var(--bad)" : "var(--muted)";
  return (
    <span
      className="inline-block border-2 bg-[var(--panel-2)] font-black font-mono text-xs px-2 py-0.5 rounded tracking-widest"
      style={{ borderColor: color, color, transform: "rotate(2deg)", opacity: 0.9 }}
    >
      {verdict}
    </span>
  );
}

function CaseCard({ job, index }: { job: Job; index: number }) {
  const daysOld = Math.floor((Date.now() / 1000 - job.createdAt) / 86400);

  return (
    <Link
      href={`/p/${job.id}`}
      className="proto-rise block group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rule)] rounded"
      style={{ "--i": index } as React.CSSProperties}
    >
      <article className="bg-[var(--panel)] border pv-hairline rounded p-4 hover:shadow-[0_10px_24px_var(--glow)] hover:-translate-y-0.5 transition-all duration-300">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[var(--dim)] font-mono text-[10px] uppercase tracking-widest mb-0.5">
              Case #{job.id.slice(-6).toUpperCase()}
            </p>
            <h2 className="text-[var(--strong)] font-mono font-bold text-sm truncate">
              {job.pkg}
            </h2>
            <p className="text-[var(--muted)] font-mono text-xs">@{job.version}</p>
          </div>
          {job.rotBefore !== null && (
            <div className="shrink-0"><RotStamp score={job.rotBefore} /></div>
          )}
        </div>

        <div className="border-t border-dashed pv-hairline my-3" />

        <div className="flex items-end justify-between gap-2">
          <div>
            <span
              className="font-mono text-xs font-semibold"
              style={{
                color: job.status === "done" ? "var(--ok)"
                  : job.status === "running" ? "var(--run)"
                  : job.status === "failed" ? "var(--bad)"
                  : "var(--muted)",
              }}
            >
              {job.status}
            </span>
            <p className="text-[var(--dim)] text-[10px] font-mono mt-0.5">
              filed {daysOld === 0 ? "today" : `${daysOld}d ago`}
            </p>
          </div>
          <VerdictStamp verdict={job.verdict} />
        </div>
      </article>
    </Link>
  );
}

export function VariantB({ jobs }: { jobs: Job[] }) {
  return (
    <div className="relative min-h-screen pb-28 bg-[var(--bg)] text-[var(--fg)]">
      {/* paper grain */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(circle at 20% 10%, var(--paper) 0%, transparent 45%), radial-gradient(circle at 85% 70%, var(--paper) 0%, transparent 40%)",
        }}
      />

      <header className="relative bg-[var(--panel)] border-b-4 pv-rule px-4 sm:px-6 py-5">
        <div className="max-w-5xl mx-auto">
          <div className="text-center border-b pv-hairline pb-3 mb-3">
            <p className="text-[var(--muted)] text-[10px] sm:text-xs tracking-[0.3em] sm:tracking-[0.4em] uppercase font-mono">
              Forensic Registry
            </p>
            <h1
              className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--strong)] leading-none my-1"
              style={{ fontFamily: "Georgia, serif" }}
            >
              THE GRAVEYARD
            </h1>
            <p className="text-[var(--muted)] text-[10px] sm:text-xs tracking-[0.2em] sm:tracking-[0.3em] uppercase font-mono">
              Abandoned Package Investigations
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--muted)] text-xs font-mono">
            <span className="hidden sm:inline">Est. npm registry 1.0.0</span>
            <span>{jobs.length} case{jobs.length !== 1 ? "s" : ""} on record</span>
            <span className="hidden sm:inline">Open case files submitted daily</span>
          </div>
        </div>
      </header>

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <section className="bg-[var(--panel)] border-l-4 pv-rule px-5 sm:px-6 py-5 mb-8 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-4 -top-4 text-9xl text-[var(--panel-2)] font-black select-none pointer-events-none"
            style={{ fontFamily: "Georgia, serif" }}
          >
            ?
          </div>
          <h2 className="text-[var(--muted)] text-xs uppercase tracking-widest font-mono mb-1">
            Open a new case
          </h2>
          <p className="text-[var(--muted)] text-sm mb-4" style={{ fontFamily: "Georgia, serif" }}>
            We&apos;ll determine cause of death.
          </p>
          <div className="relative"><ForensicForm /></div>
        </section>

        {jobs.length === 0 ? (
          <div className="text-center py-24 border-2 border-dashed pv-hairline rounded">
            <p className="text-[var(--muted)] font-mono text-sm">No cases on file.</p>
            <p className="text-[var(--dim)] text-xs mt-1 font-mono">Submit a package above to open the first case.</p>
          </div>
        ) : (
          <>
            <h2 className="text-[var(--muted)] font-mono text-xs uppercase tracking-widest mb-4">
              Case files — {jobs.length} record{jobs.length !== 1 ? "s" : ""}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {jobs.map((job, i) => <CaseCard key={job.id} job={job} index={i} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}