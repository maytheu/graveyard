// PROTOTYPE variant C — Neon Crypt
// Dark indigo/purple, animated gradient borders, glassmorphism cards, ambient glow.

"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { Job } from "@/lib/types";

// --- Animated gradient border wrapper ---
function GlowCard({
  children,
  className = "",
  href,
  active = false,
}: {
  children: React.ReactNode;
  className?: string;
  href?: string;
  active?: boolean;
}) {
  const inner = (
    <div
      className={`relative rounded-xl bg-indigo-950/60 backdrop-blur-sm border border-indigo-800/40 p-4 transition-all duration-300 ${
        active ? "border-purple-500/60 shadow-[0_0_20px_rgba(168,85,247,0.2)]" : "hover:border-purple-700/60 hover:shadow-[0_0_16px_rgba(99,60,180,0.25)]"
      } ${className}`}
    >
      {children}
    </div>
  );
  if (href) {
    return (
      <Link href={href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-xl">
        {inner}
      </Link>
    );
  }
  return inner;
}

// --- Ambient background ---
function AmbientBg() {
  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 0 }}>
      {/* Large radial blobs */}
      <div
        className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full opacity-20"
        style={{ background: "radial-gradient(circle, #7c3aed 0%, transparent 70%)" }}
      />
      <div
        className="absolute top-1/3 -right-60 w-[500px] h-[500px] rounded-full opacity-15"
        style={{ background: "radial-gradient(circle, #4f46e5 0%, transparent 70%)" }}
      />
      <div
        className="absolute -bottom-20 left-1/3 w-[400px] h-[400px] rounded-full opacity-10"
        style={{ background: "radial-gradient(circle, #db2777 0%, transparent 70%)" }}
      />
    </div>
  );
}

// --- Neon submit form ---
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
    <form onSubmit={submit} className="relative">
      <div className="flex gap-3 items-center bg-indigo-950/80 border border-indigo-700/50 rounded-xl px-5 py-3 focus-within:border-purple-500 focus-within:shadow-[0_0_20px_rgba(168,85,247,0.3)] transition-all backdrop-blur-sm">
        <span className="text-purple-400 text-lg select-none" aria-hidden="true">🪦</span>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Enter package name…"
          className="flex-1 bg-transparent text-indigo-100 placeholder:text-indigo-600 outline-none font-mono text-sm"
          disabled={loading}
          autoComplete="off"
          spellCheck={false}
          aria-label="npm package name"
        />
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="relative text-sm font-semibold px-5 py-2 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          style={{
            background: loading || !value.trim()
              ? "rgb(109 40 217 / 0.3)"
              : "linear-gradient(135deg, #7c3aed, #4f46e5)",
            boxShadow: value.trim() && !loading ? "0 0 16px rgba(124,58,237,0.5)" : undefined,
            color: "white",
          }}
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full border-2 border-purple-300 border-t-transparent animate-spin" />
              Reviving…
            </span>
          ) : (
            "Resurrect"
          )}
        </button>
      </div>
      {error && (
        <p className="text-pink-400 text-xs font-mono mt-2">{error}</p>
      )}
    </form>
  );
}

// --- Decay ring (radial progress) ---
function DecayRing({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const dash = circ * (pct / 100);

  const hue = Math.round(280 - pct * 1.5); // purple → pink → red
  const color = pct >= 70 ? "#f43f5e" : pct >= 40 ? "#f59e0b" : "#a78bfa";

  return (
    <div className="relative w-14 h-14 shrink-0">
      <svg viewBox="0 0 48 48" className="w-14 h-14 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
        <circle
          cx="24" cy="24" r={r}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 4px ${color})` }}
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-mono font-bold text-xs"
        style={{ color }}
      >
        {pct}
      </span>
    </div>
  );
}

// --- Verdict pill ---
function VerdictPill({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const map: Record<string, { from: string; to: string; shadow: string }> = {
    REVIVED: { from: "#22c55e", to: "#16a34a", shadow: "rgba(34,197,94,0.4)" },
    PARTIAL: { from: "#f59e0b", to: "#d97706", shadow: "rgba(245,158,11,0.4)" },
    BLOCKED: { from: "#ef4444", to: "#dc2626", shadow: "rgba(239,68,68,0.4)" },
  };
  const s = map[verdict];
  if (!s) return <span className="text-xs text-indigo-400 font-mono">{verdict}</span>;
  return (
    <span
      className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full text-white"
      style={{
        background: `linear-gradient(90deg, ${s.from}, ${s.to})`,
        boxShadow: `0 0 8px ${s.shadow}`,
      }}
    >
      {verdict === "REVIVED" && "✦ "}
      {verdict}
    </span>
  );
}

// --- Animated status dot ---
function StatusDot({ status }: { status: string }) {
  const map: Record<string, string> = {
    done: "bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.8)]",
    running: "bg-blue-400 shadow-[0_0_6px_rgba(96,165,250,0.8)] animate-pulse",
    failed: "bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.8)]",
    refused: "bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.8)]",
    queued: "bg-indigo-400",
  };
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ${map[status] ?? "bg-zinc-500"}`}
      aria-label={status}
    />
  );
}

// --- Crypt card ---
function CryptCard({ job }: { job: Job }) {
  const daysOld = Math.floor((Date.now() / 1000 - job.createdAt) / 86400);

  return (
    <GlowCard href={`/p/${job.id}`}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-indigo-100 font-mono font-bold text-sm truncate">
            {job.pkg}
          </h2>
          <p className="text-indigo-500 font-mono text-xs">@{job.version}</p>
        </div>
        {job.rotBefore !== null && <DecayRing score={job.rotBefore} />}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StatusDot status={job.status} />
          <span className="text-indigo-400 font-mono text-xs">{job.status}</span>
        </div>
        <VerdictPill verdict={job.verdict} />
      </div>

      <p className="text-indigo-700 font-mono text-[10px] mt-2">
        {daysOld === 0 ? "submitted today" : `${daysOld}d ago`}
      </p>
    </GlowCard>
  );
}

// --- Main export ---
export function VariantC({ jobs }: { jobs: Job[] }) {
  return (
    <div className="min-h-screen relative" style={{ background: "linear-gradient(135deg, #0f0a1e 0%, #1a1035 50%, #0d0d1a 100%)" }}>
      <AmbientBg />

      <div className="relative" style={{ zIndex: 1 }}>
        {/* Header */}
        <header className="px-6 py-6 border-b border-indigo-900/40">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div>
              <h1
                className="text-2xl font-black tracking-tight"
                style={{
                  background: "linear-gradient(90deg, #c084fc, #818cf8, #6366f1)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  filter: "drop-shadow(0 0 12px rgba(192,132,252,0.4))",
                }}
              >
                🪦 Graveyard
              </h1>
              <p className="text-indigo-500 text-xs font-mono mt-0.5">
                Resurrect abandoned npm packages
              </p>
            </div>
            <div className="text-right hidden sm:block">
              <div className="text-indigo-400 font-mono text-xs">{jobs.length} in the crypt</div>
            </div>
          </div>
        </header>

        <div className="max-w-5xl mx-auto px-6 py-8">
          {/* Hero submit */}
          <section className="mb-12">
            <div className="text-center mb-6">
              <h2
                className="text-3xl sm:text-4xl font-black mb-2"
                style={{
                  background: "linear-gradient(90deg, #e879f9, #818cf8)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Bring it back.
              </h2>
              <p className="text-indigo-400 font-mono text-sm">
                Name a dead npm package. Get a forensic autopsy and a working fork.
              </p>
            </div>
            <div className="max-w-xl mx-auto">
              <NeonForm />
            </div>
          </section>

          {/* Grid */}
          {jobs.length === 0 ? (
            <div className="text-center py-24">
              <div
                className="text-6xl mb-4"
                style={{ filter: "drop-shadow(0 0 20px rgba(168,85,247,0.6))" }}
              >
                🏚️
              </div>
              <p className="text-indigo-400 font-mono text-sm">The crypt is empty.</p>
              <p className="text-indigo-700 font-mono text-xs mt-1">Submit a package to begin.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-indigo-400 font-mono text-xs uppercase tracking-widest">
                  — Crypt registry —
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {jobs.map((job) => <CryptCard key={job.id} job={job} />)}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
