// PROTOTYPE variant C — Neon Crypt
// Indigo/violet glass, drifting aurora blobs, animated gradient borders.
// Dark by default, "dawn crypt" in light mode. Tokens in theme-css.ts.

"use client";

import { useState } from "react";
import Link from "next/link";
import type { Job } from "@/lib/types";

function GlowCard({ children, href, className = "" }: {
  children: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const inner = (
    <div
      className={`proto-shimmer group rounded-2xl p-px transition-shadow duration-300 hover:shadow-[0_0_24px_var(--glow)] ${className}`}
      style={{ backgroundImage: "linear-gradient(120deg, var(--accent), var(--accent-2), var(--accent))" }}
    >
      <div className="rounded-[15px] bg-[var(--panel)] backdrop-blur-md p-4 h-full transition-transform duration-300 group-hover:-translate-y-0.5">
        {children}
      </div>
    </div>
  );
  if (href) {
    return (
      <Link href={href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-2xl">
        {inner}
      </Link>
    );
  }
  return inner;
}

function AmbientBg() {
  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 0 }}>
      <div
        className="proto-drift absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full opacity-20"
        style={{ background: "radial-gradient(circle, var(--accent) 0%, transparent 70%)" }}
      />
      <div
        className="proto-drift absolute top-1/3 -right-60 w-[500px] h-[500px] rounded-full opacity-15"
        style={{ background: "radial-gradient(circle, var(--accent-2) 0%, transparent 70%)", animationDuration: "28s", animationDelay: "-6s" }}
      />
      <div
        className="proto-drift absolute -bottom-20 left-1/3 w-[400px] h-[400px] rounded-full opacity-10"
        style={{ background: "radial-gradient(circle, var(--bad) 0%, transparent 70%)", animationDuration: "34s", animationDelay: "-12s" }}
      />
    </div>
  );
}

function NeonForm() {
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
    <form onSubmit={submit}>
      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 sm:items-center bg-[var(--panel)] border pv-hairline rounded-xl px-4 sm:px-5 py-3 focus-within:shadow-[0_0_20px_var(--glow)] transition-shadow backdrop-blur-sm">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-[var(--accent)] text-lg select-none" aria-hidden="true">🪦</span>
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Enter package name…"
            className="flex-1 min-w-0 bg-transparent text-[var(--fg)] placeholder:text-[var(--dim)] outline-none font-mono text-sm"
            disabled={loading}
            autoComplete="off"
            spellCheck={false}
            aria-label="npm package name"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="relative text-sm font-semibold px-5 py-2 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed text-white transition-all"
          style={{
            background: loading || !value.trim()
              ? "var(--panel-2)"
              : "linear-gradient(135deg, var(--accent), var(--accent-2))",
            boxShadow: value.trim() && !loading ? "0 0 16px var(--glow)" : undefined,
            color: value.trim() && !loading ? "#fff" : "var(--muted)",
          }}
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-3 h-3 rounded-full border-2 border-white/70 border-t-transparent animate-spin" />
              Reviving…
            </span>
          ) : (
            "Resurrect"
          )}
        </button>
      </div>
      {error && <p className="text-[var(--bad)] text-xs font-mono mt-2">{error}</p>}
    </form>
  );
}

function DecayRing({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const dash = circ * (pct / 100);
  const color = pct >= 70 ? "var(--bad)" : pct >= 40 ? "var(--warn)" : "var(--accent)";

  return (
    <div className="relative w-14 h-14 shrink-0">
      <svg viewBox="0 0 48 48" className="w-14 h-14 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--border)" strokeWidth="4" />
        <circle
          cx="24" cy="24" r={r}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ filter: "drop-shadow(0 0 4px var(--glow))" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono font-bold text-xs" style={{ color }}>
        {pct}
      </span>
    </div>
  );
}

function VerdictPill({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const color =
    verdict === "REVIVED" ? "var(--ok)" :
    verdict === "PARTIAL" ? "var(--warn)" :
    verdict === "BLOCKED" ? "var(--bad)" : null;
  if (!color) return <span className="text-xs text-[var(--muted)] font-mono">{verdict}</span>;
  return (
    <span
      className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full text-white"
      style={{ background: color, boxShadow: "0 0 8px var(--glow)" }}
    >
      {verdict === "REVIVED" && "✦ "}
      {verdict}
    </span>
  );
}

function StatusDot({ status }: { status: string }) {
  const color =
    status === "done" ? "var(--ok)" :
    status === "running" ? "var(--run)" :
    status === "failed" ? "var(--bad)" :
    status === "refused" ? "var(--warn)" : "var(--accent)";
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ${status === "running" ? "proto-pulse" : ""}`}
      style={{ background: color, boxShadow: `0 0 6px ${color}` }}
      aria-label={status}
    />
  );
}

function CryptCard({ job, index }: { job: Job; index: number }) {
  const daysOld = Math.floor((Date.now() / 1000 - job.createdAt) / 86400);

  return (
    <div className="proto-rise" style={{ "--i": index } as React.CSSProperties}>
      <GlowCard href={`/p/${job.id}`}>
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-[var(--strong)] font-mono font-bold text-sm truncate">{job.pkg}</h2>
            <p className="text-[var(--muted)] font-mono text-xs">@{job.version}</p>
          </div>
          {job.rotBefore !== null && <DecayRing score={job.rotBefore} />}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StatusDot status={job.status} />
            <span className="text-[var(--muted)] font-mono text-xs">{job.status}</span>
          </div>
          <VerdictPill verdict={job.verdict} />
        </div>

        <p className="text-[var(--dim)] font-mono text-[10px] mt-2">
          {daysOld === 0 ? "submitted today" : `${daysOld}d ago`}
        </p>
      </GlowCard>
    </div>
  );
}

export function VariantC({ jobs }: { jobs: Job[] }) {
  return (
    <div
      className="min-h-screen pb-28 relative text-[var(--fg)]"
      style={{ backgroundColor: "var(--bg)", backgroundImage: "var(--bg-img)" }}
    >
      <AmbientBg />

      <div className="relative" style={{ zIndex: 1 }}>
        <header className="px-4 sm:px-6 py-6 border-b pv-hairline">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div>
              <h1
                className="text-2xl font-black tracking-tight"
                style={{
                  backgroundImage: "linear-gradient(90deg, var(--accent), var(--accent-2), var(--accent))",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  filter: "drop-shadow(0 0 12px var(--glow))",
                }}
              >
                🪦 Graveyard
              </h1>
              <p className="text-[var(--muted)] text-xs font-mono mt-0.5">
                Resurrect abandoned npm packages
              </p>
            </div>
            <div className="text-right hidden sm:block">
              <div className="text-[var(--muted)] font-mono text-xs">{jobs.length} in the crypt</div>
            </div>
          </div>
        </header>

        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <section className="mb-12">
            <div className="text-center mb-6">
              <h2
                className="text-3xl sm:text-4xl font-black mb-2"
                style={{
                  backgroundImage: "linear-gradient(90deg, var(--accent), var(--accent-2))",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Bring it back.
              </h2>
              <p className="text-[var(--muted)] font-mono text-sm px-2">
                Name a dead npm package. Get a forensic autopsy and a working fork.
              </p>
            </div>
            <div className="max-w-xl mx-auto"><NeonForm /></div>
          </section>

          {jobs.length === 0 ? (
            <div className="text-center py-24">
              <div className="text-6xl mb-4" style={{ filter: "drop-shadow(0 0 20px var(--glow))" }}>🏚️</div>
              <p className="text-[var(--muted)] font-mono text-sm">The crypt is empty.</p>
              <p className="text-[var(--dim)] font-mono text-xs mt-1">Submit a package to begin.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-[var(--muted)] font-mono text-xs uppercase tracking-widest">
                  — Crypt registry —
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {jobs.map((job, i) => <CryptCard key={job.id} job={job} index={i} />)}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}