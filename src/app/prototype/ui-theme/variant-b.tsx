// PROTOTYPE variant B — Forensic Report
// Warm stone / sepia editorial layout. Newspaper column grid. Evidence-first.
// Light mode feel: off-white background, dark ink text, restrained color.

"use client";

import { useState } from "react";
import Link from "next/link";
import type { Job } from "@/lib/types";

// --- Submit form ---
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
    <form onSubmit={submit} className="flex gap-0 max-w-lg">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="package-name"
        className="flex-1 bg-stone-100 border border-stone-400 border-r-0 rounded-l px-4 py-2.5 text-stone-900 placeholder:text-stone-400 font-mono text-sm focus:outline-none focus:border-stone-600 focus:ring-1 focus:ring-stone-600 transition-colors"
        disabled={loading}
        autoComplete="off"
        spellCheck={false}
        aria-label="npm package name"
      />
      <button
        type="submit"
        disabled={loading || !value.trim()}
        className="bg-stone-800 text-stone-100 font-semibold text-sm px-5 py-2.5 rounded-r border border-stone-800 hover:bg-stone-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? "Filing…" : "Open Case"}
      </button>
      {error && (
        <p className="text-red-700 text-xs mt-2 absolute -bottom-6">{error}</p>
      )}
    </form>
  );
}

// --- Decay indicator (ink-stamped circle) ---
function RotStamp({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const severity =
    pct >= 80 ? { label: "CRITICAL", ring: "border-red-700", text: "text-red-700" } :
    pct >= 60 ? { label: "SEVERE",   ring: "border-orange-600", text: "text-orange-700" } :
    pct >= 40 ? { label: "MODERATE", ring: "border-yellow-600", text: "text-yellow-700" } :
               { label: "MILD",      ring: "border-green-600", text: "text-green-700" };

  return (
    <div
      className={`w-14 h-14 rounded-full border-4 ${severity.ring} flex flex-col items-center justify-center`}
      role="meter"
      aria-label={`Decay score: ${pct}`}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{ transform: "rotate(-8deg)" }}
    >
      <span className={`font-mono font-black text-sm ${severity.text}`}>{pct}</span>
      <span className={`font-mono text-[8px] tracking-widest ${severity.text}`}>{severity.label}</span>
    </div>
  );
}

// --- Verdict stamp (rubber stamp style) ---
function VerdictStamp({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const map: Record<string, { color: string; bg: string }> = {
    REVIVED: { color: "text-green-800", bg: "border-green-700 bg-green-50" },
    PARTIAL: { color: "text-amber-800", bg: "border-amber-600 bg-amber-50" },
    BLOCKED: { color: "text-red-800",   bg: "border-red-700 bg-red-50" },
  };
  const s = map[verdict] ?? { color: "text-stone-500", bg: "border-stone-400 bg-stone-50" };
  return (
    <span
      className={`inline-block border-2 ${s.bg} ${s.color} font-black font-mono text-xs px-2 py-0.5 rounded tracking-widest`}
      style={{ transform: "rotate(2deg)", opacity: 0.9 }}
    >
      {verdict}
    </span>
  );
}

// --- Case card ---
function CaseCard({ job }: { job: Job }) {
  const daysOld = Math.floor((Date.now() / 1000 - job.createdAt) / 86400);

  return (
    <Link
      href={`/p/${job.id}`}
      className="block group focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-600 rounded"
    >
      <article className="bg-stone-50 border border-stone-300 rounded p-4 hover:border-stone-500 hover:shadow-md transition-all">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            {/* File number */}
            <p className="text-stone-400 font-mono text-[10px] uppercase tracking-widest mb-0.5">
              Case #{job.id.slice(-6).toUpperCase()}
            </p>
            {/* Package name */}
            <h2 className="text-stone-900 font-mono font-bold text-sm truncate group-hover:text-stone-700">
              {job.pkg}
            </h2>
            <p className="text-stone-500 font-mono text-xs">@{job.version}</p>
          </div>
          {/* Rot stamp */}
          {job.rotBefore !== null && (
            <div className="shrink-0">
              <RotStamp score={job.rotBefore} />
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="border-t border-dashed border-stone-200 my-3" />

        <div className="flex items-end justify-between gap-2">
          {/* Status */}
          <div>
            <span
              className={`font-mono text-xs font-semibold ${
                job.status === "done" ? "text-green-700" :
                job.status === "running" ? "text-blue-700" :
                job.status === "failed" ? "text-red-700" : "text-stone-500"
              }`}
            >
              {job.status}
            </span>
            <p className="text-stone-400 text-[10px] font-mono mt-0.5">
              filed {daysOld === 0 ? "today" : `${daysOld}d ago`}
            </p>
          </div>
          {/* Verdict stamp */}
          <VerdictStamp verdict={job.verdict} />
        </div>
      </article>
    </Link>
  );
}

// --- Main export ---
export function VariantB({ jobs }: { jobs: Job[] }) {
  return (
    <div className="min-h-screen bg-stone-200 text-stone-900">
      {/* Masthead */}
      <header className="bg-stone-100 border-b-4 border-stone-800 px-6 py-5">
        <div className="max-w-5xl mx-auto">
          {/* Publication title */}
          <div className="text-center border-b border-stone-400 pb-3 mb-3">
            <p className="text-stone-500 text-xs tracking-[0.4em] uppercase font-mono">
              Forensic Registry
            </p>
            <h1
              className="text-4xl sm:text-5xl font-black tracking-tight text-stone-900 leading-none my-1"
              style={{ fontFamily: "Georgia, serif" }}
            >
              THE GRAVEYARD
            </h1>
            <p className="text-stone-500 text-xs tracking-[0.3em] uppercase font-mono">
              Abandoned Package Investigations
            </p>
          </div>
          {/* Byline row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-stone-500 text-xs font-mono">
            <span>Est. npm registry 1.0.0</span>
            <span>{jobs.length} case{jobs.length !== 1 ? "s" : ""} on record</span>
            <span>Open case files submitted daily</span>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Submit panel */}
        <section className="bg-stone-100 border-l-4 border-stone-800 px-6 py-5 mb-8 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-4 -top-4 text-9xl text-stone-200 font-black select-none pointer-events-none"
            style={{ fontFamily: "Georgia, serif" }}
          >
            ?
          </div>
          <h2 className="text-stone-700 text-xs uppercase tracking-widest font-mono mb-1">
            Open a new case
          </h2>
          <p className="text-stone-500 text-sm mb-4" style={{ fontFamily: "Georgia, serif" }}>
            We&apos;ll determine cause of death.
          </p>
          <div className="relative">
            <ForensicForm />
          </div>
        </section>

        {/* Cases grid */}
        {jobs.length === 0 ? (
          <div className="text-center py-24 border-2 border-dashed border-stone-300 rounded">
            <p className="text-stone-400 font-mono text-sm">No cases on file.</p>
            <p className="text-stone-400 text-xs mt-1 font-mono">Submit a package above to open the first case.</p>
          </div>
        ) : (
          <>
            <h2 className="text-stone-600 font-mono text-xs uppercase tracking-widest mb-4">
              Case files — {jobs.length} record{jobs.length !== 1 ? "s" : ""}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {jobs.map((job) => <CaseCard key={job.id} job={job} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
