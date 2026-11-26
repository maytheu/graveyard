"use client";

import { useEffect, useState } from "react";

interface ProgressEvent {
  type: string;
  seq?: number;
  payload?: Record<string, unknown>;
  stage?: string;
  status?: string;
}

interface JobProgressProps {
  jobId: string;
}

const STAGE_LABELS: Record<string, string> = {
  queued: "Queued",
  ingesting: "Fetching package…",
  autopsying: "Analysing…",
  planning: "Building plan…",
  reviving: "Applying fixes…",
  verifying: "Running tests…",
  reporting: "Generating report…",
  done: "Complete",
};

export function JobProgress({ jobId }: JobProgressProps) {
  const [stage, setStage] = useState<string>("queued");
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const es = new EventSource(`/api/jobs/${jobId}/events`);

    es.onmessage = (e: MessageEvent<string>) => {
      try {
        const event = JSON.parse(e.data) as ProgressEvent;
        if (event.type === "close" || event.type === "timeout") {
          es.close();
          setDone(true);
          // Refresh page to show results
          window.location.reload();
          return;
        }
        if (event.type === "stage" && event.payload) {
          setStage(String(event.payload.stage ?? ""));
        }
        setEvents((prev) => [...prev.slice(-20), event]);
      } catch {
        // ignore parse errors
      }
    };

    es.onerror = () => {
      es.close();
      setDone(true);
    };

    return () => es.close();
  }, [jobId]);

  if (done) return null;

  const stageLabel = STAGE_LABELS[stage] ?? stage;

  return (
    <section
      className="bg-zinc-900 border border-zinc-700 rounded-lg p-5"
      role="status"
      aria-live="polite"
      aria-label={`Job progress: ${stageLabel}`}
    >
      <div className="flex items-center gap-3 mb-4">
        <div
          className="w-3 h-3 rounded-full bg-blue-500 motion-safe:animate-pulse"
          aria-hidden="true"
        />
        <span className="font-mono text-sm text-zinc-200">{stageLabel}</span>
      </div>

      {/* Stage progress bar */}
      <div className="flex gap-1 mb-4" role="progressbar" aria-label="Pipeline stages">
        {Object.keys(STAGE_LABELS)
          .filter((s) => s !== "queued" && s !== "done")
          .map((s) => {
            const stages = ["ingesting", "autopsying", "planning", "reviving", "verifying", "reporting"];
            const currentIdx = stages.indexOf(stage);
            const thisIdx = stages.indexOf(s);
            const isComplete = thisIdx < currentIdx;
            const isCurrent = thisIdx === currentIdx;
            return (
              <div
                key={s}
                className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                  isComplete
                    ? "bg-green-500"
                    : isCurrent
                      ? "bg-blue-500"
                      : "bg-zinc-700"
                }`}
                aria-label={`${s}: ${isComplete ? "complete" : isCurrent ? "in progress" : "pending"}`}
              />
            );
          })}
      </div>

      {/* Recent events log */}
      <div className="space-y-1 max-h-32 overflow-y-auto">
        {events.slice(-8).map((ev, i) => (
          <div key={i} className="text-xs font-mono text-zinc-500">
            <span className="text-zinc-600">{ev.type}</span>{" "}
            {ev.payload ? JSON.stringify(ev.payload).substring(0, 60) : ""}
          </div>
        ))}
      </div>
    </section>
  );
}
