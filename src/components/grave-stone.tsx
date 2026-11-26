"use client";

import Link from "next/link";
import { DecayMeter } from "./decay-meter";
import type { Job } from "@/lib/types";

interface GraveStoneProps {
  job: Job;
}

function verdictLabel(verdict: string | null): { text: string; color: string } {
  switch (verdict) {
    case "REVIVED":
      return { text: "REVIVED", color: "text-green-400" };
    case "PARTIAL":
      return { text: "PARTIAL", color: "text-yellow-400" };
    case "BLOCKED":
      return { text: "BLOCKED", color: "text-red-400" };
    default:
      return { text: "—", color: "text-zinc-500" };
  }
}

function statusBadge(status: string): { text: string; color: string } {
  switch (status) {
    case "done":
      return { text: "done", color: "text-green-500" };
    case "running":
      return { text: "running", color: "text-blue-400" };
    case "failed":
      return { text: "failed", color: "text-red-500" };
    case "refused":
      return { text: "refused", color: "text-orange-400" };
    default:
      return { text: "queued", color: "text-zinc-400" };
  }
}

function daysAgo(ts: number): string {
  const days = Math.floor((Date.now() / 1000 - ts) / 86400);
  if (days === 0) return "today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

export function GraveStone({ job }: GraveStoneProps) {
  const verdict = verdictLabel(job.verdict);
  const status = statusBadge(job.status);
  const isLit = job.verdict === "REVIVED";

  return (
    <Link
      href={`/p/${job.id}`}
      className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 rounded-lg"
      aria-label={`${job.pkg}@${job.version} — ${job.status}${job.verdict ? `, verdict: ${job.verdict}` : ""}`}
    >
      <article className="relative bg-zinc-900 border border-zinc-700 rounded-lg p-4 hover:border-zinc-500 transition-colors">
        {/* Candle */}
        {isLit && (
          <div
            className="absolute -top-2 right-3 motion-safe:animate-bounce"
            aria-label="Candle lit — package revived"
            role="img"
          >
            🕯️
          </div>
        )}

        {/* Gravestone icon */}
        <div className="text-2xl mb-2 select-none" aria-hidden="true">
          {isLit ? "✨" : "🪦"}
        </div>

        {/* Package name */}
        <h2 className="text-zinc-100 font-mono text-sm font-semibold truncate mb-0.5">
          {job.pkg}
        </h2>
        <p className="text-zinc-500 font-mono text-xs mb-3">@{job.version}</p>

        {/* Decay meter */}
        {job.rotBefore !== null && (
          <div className="mb-3">
            <DecayMeter score={job.rotBefore} size="sm" />
          </div>
        )}

        {/* Status / verdict */}
        <div className="flex items-center justify-between text-xs font-mono">
          <span className={status.color}>{status.text}</span>
          {job.verdict && <span className={`font-bold ${verdict.color}`}>{verdict.text}</span>}
        </div>

        {/* Timestamps */}
        <p className="text-zinc-600 text-xs mt-2 font-mono">submitted {daysAgo(job.createdAt)}</p>
      </article>
    </Link>
  );
}
