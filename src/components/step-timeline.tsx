"use client";

import type { PlanStep } from "@/lib/types";

interface StepTimelineProps {
  steps: PlanStep[];
}

const riskColors: Record<string, string> = {
  low: "bg-green-900 text-green-300 border-green-700",
  medium: "bg-yellow-900 text-yellow-300 border-yellow-700",
  high: "bg-red-900 text-red-300 border-red-700",
};

const statusIcons: Record<string, string> = {
  applied: "✓",
  blocked: "✗",
  advisory: "○",
  skipped: "–",
  pending: "·",
};

const statusColors: Record<string, string> = {
  applied: "text-green-400",
  blocked: "text-red-400",
  advisory: "text-zinc-400",
  skipped: "text-zinc-600",
  pending: "text-zinc-500",
};

export function StepTimeline({ steps }: StepTimelineProps) {
  if (steps.length === 0) {
    return (
      <p className="text-zinc-500 text-sm">No plan steps generated.</p>
    );
  }

  return (
    <ol className="space-y-3" aria-label="Resurrection plan steps">
      {steps.map((step, i) => {
        const riskClass = riskColors[step.risk] ?? "bg-zinc-800 text-zinc-300 border-zinc-600";
        const statusIcon = statusIcons[step.status] ?? "·";
        const statusColor = statusColors[step.status] ?? "text-zinc-500";

        return (
          <li key={step.id} className="flex gap-3">
            {/* Step number */}
            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-zinc-800 border border-zinc-600 flex items-center justify-center">
              <span className="text-xs font-mono text-zinc-400">{i + 1}</span>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-mono text-sm text-zinc-200">{step.type}</span>
                <span
                  className={`text-xs px-1.5 py-0.5 rounded border font-mono ${riskClass}`}
                  aria-label={`Risk: ${step.risk}`}
                >
                  {step.risk}
                </span>
                {step.advisory && (
                  <span className="text-xs px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-600 text-zinc-400 font-mono">
                    advisory
                  </span>
                )}
                <span
                  className={`text-sm font-mono font-bold ${statusColor} ml-auto`}
                  aria-label={`Status: ${step.status}`}
                >
                  {statusIcon} {step.status}
                </span>
              </div>

              <p className="text-zinc-400 text-xs">{step.rationale}</p>

              {/* Evidence refs */}
              {step.evidence.length > 0 && (
                <ul className="mt-1 space-y-0.5">
                  {step.evidence.map((ref, j) => (
                    <li key={j} className="text-xs text-zinc-500 font-mono">
                      [{ref.kind}{ref.id ? `:${ref.id}` : ""}]{" "}
                      {ref.url ? (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-zinc-400 hover:text-zinc-200 underline"
                        >
                          {ref.note}
                        </a>
                      ) : (
                        ref.note
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
