import { notFound } from "next/navigation";
import Link from "next/link";
import { getJob, getAutopsy, getPlan, getArtifacts } from "@/lib/db/repository";
import { DecayMeter } from "@/components/decay-meter";
import { StepTimeline } from "@/components/step-timeline";
import { DiffView } from "@/components/diff-view";
import { JobProgress } from "@/components/job-progress";
import type { AutopsyResult, ResurrectionPlan } from "@/lib/types";
import fs from "fs";

export const dynamic = "force-dynamic";

function daysAgo(isoDate: string): string {
  const days = Math.floor((Date.now() - new Date(isoDate).getTime()) / (1000 * 60 * 60 * 24));
  if (days === 0) return "published today";
  if (days === 1) return "last published 1 day ago";
  return `last published ${days.toLocaleString()} days ago`;
}

function verdictStyle(verdict: string | null) {
  if (verdict === "REVIVED") return "text-green-400 border-green-700 bg-green-950";
  if (verdict === "PARTIAL") return "text-yellow-400 border-yellow-700 bg-yellow-950";
  if (verdict === "BLOCKED") return "text-red-400 border-red-700 bg-red-950";
  return "text-zinc-400 border-zinc-700 bg-zinc-900";
}

export default async function DetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [job, autopsyRow, planRow, artifactRows] = await Promise.all([
    getJob(id),
    getAutopsy(id),
    getPlan(id),
    getArtifacts(id),
  ]);

  if (!job) notFound();

  const autopsy = autopsyRow ? (JSON.parse(autopsyRow.json) as AutopsyResult) : null;
  const plan = planRow ? (JSON.parse(planRow.json) as ResurrectionPlan) : null;

  const patchArtifact = artifactRows.find((a) => a.kind === "changes.patch");
  const patchContent =
    patchArtifact && fs.existsSync(patchArtifact.path)
      ? fs.readFileSync(patchArtifact.path, "utf8")
      : "";

  const reportArtifact = artifactRows.find((a) => a.kind === "report.json");
  const isComplete = job.status === "done" || job.status === "refused" || job.status === "failed";
  const isRunning = job.status === "running" || job.status === "queued";

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4">
        <div className="max-w-4xl mx-auto">
          <Link
            href="/"
            className="text-zinc-500 hover:text-zinc-300 text-sm font-mono inline-flex items-center gap-1 mb-3"
          >
            ← cemetery
          </Link>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold font-mono text-zinc-100">
                {job.pkg}
              </h1>
              <p className="text-zinc-500 font-mono text-sm">
                @{job.version} · {job.packageManager}
              </p>
              {autopsy && (
                <p className="text-zinc-600 text-xs mt-1 font-mono">
                  {/* Show publish date from registry JSON */}
                </p>
              )}
            </div>

            {/* Verdict badge */}
            {job.verdict && (
              <div
                className={`px-4 py-2 rounded-lg border font-mono font-bold text-lg ${verdictStyle(job.verdict)}`}
                role="status"
                aria-label={`Verdict: ${job.verdict}`}
              >
                {job.verdict === "REVIVED" && "🕯️ "}
                {job.verdict}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">
        {/* Live progress (running jobs) */}
        {isRunning && <JobProgress jobId={id} />}

        {/* Error state */}
        {job.status === "failed" && job.error && (
          <section
            className="bg-red-950 border border-red-800 rounded-lg p-4"
            role="alert"
            aria-label="Job failed"
          >
            <h2 className="text-red-400 font-semibold mb-1">Job failed</h2>
            <p className="text-red-300 text-sm font-mono">{job.error}</p>
            <p className="text-zinc-500 text-sm mt-2">
              <Link href="/" className="underline hover:no-underline">
                Return to cemetery
              </Link>{" "}
              and try again, or submit a different version.
            </p>
          </section>
        )}

        {/* Refused state */}
        {job.status === "refused" && (
          <section
            className="bg-orange-950 border border-orange-800 rounded-lg p-4"
            role="status"
            aria-label="Job refused"
          >
            <h2 className="text-orange-400 font-semibold mb-1">Package refused</h2>
            <p className="text-orange-300 text-sm font-mono">{job.error ?? "No reason given"}</p>
            <p className="text-zinc-500 text-sm mt-2">
              <Link href="/" className="underline hover:no-underline">
                Return to cemetery
              </Link>{" "}
              and try a different package.
            </p>
          </section>
        )}

        {/* Decay score */}
        {autopsy && (
          <section aria-label="Autopsy — decay score">
            <h2 className="text-zinc-300 font-semibold mb-3 font-mono">Autopsy</h2>
            <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400 text-sm">Decay score</span>
                <span className="font-mono font-bold text-2xl text-zinc-100">
                  {autopsy.score.total}
                  <span className="text-zinc-500 text-sm font-normal">/100</span>
                </span>
              </div>
              <DecayMeter score={autopsy.score.total} size="lg" showLabel={false} />

              {/* Breakdown */}
              <div className="grid grid-cols-5 gap-3 pt-2">
                {Object.entries(autopsy.score.breakdown).map(([key, val]) => (
                  <div key={key} className="text-center">
                    <DecayMeter score={Math.round((val as number) * 100)} size="sm" showLabel={false} />
                    <p className="text-zinc-500 text-xs mt-1 font-mono">{key}</p>
                  </div>
                ))}
              </div>

              {/* Cause of death */}
              <div className="border-t border-zinc-800 pt-4">
                <span className="text-zinc-500 text-xs font-mono uppercase tracking-wide">
                  Cause of death
                </span>
                <p className="text-zinc-200 font-mono font-semibold mt-1">
                  {autopsy.cause}
                </p>
                {autopsy.evidence.map((e, i) => (
                  <p key={i} className="text-zinc-500 text-xs mt-0.5">
                    {e.kind}: {e.note}
                    {e.url && (
                      <>
                        {" "}
                        <a
                          href={e.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-zinc-400 underline hover:no-underline"
                        >
                          link
                        </a>
                      </>
                    )}
                  </p>
                ))}
              </div>

              {/* Rot delta */}
              {job.rotBefore !== null && job.rotAfter !== null && job.status === "done" && (
                <div className="border-t border-zinc-800 pt-4 flex items-center gap-4">
                  <div>
                    <p className="text-zinc-500 text-xs font-mono">before</p>
                    <p className="text-zinc-300 font-mono font-bold">{job.rotBefore}</p>
                  </div>
                  <span className="text-zinc-600 text-lg">→</span>
                  <div>
                    <p className="text-zinc-500 text-xs font-mono">after</p>
                    <p
                      className={`font-mono font-bold ${job.rotAfter < job.rotBefore ? "text-green-400" : "text-red-400"}`}
                    >
                      {job.rotAfter}
                    </p>
                  </div>
                  <div className="ml-auto">
                    <span
                      className={`font-mono text-sm font-bold ${job.rotAfter < job.rotBefore ? "text-green-400" : "text-zinc-500"}`}
                    >
                      {job.rotAfter < job.rotBefore ? `−${job.rotBefore - job.rotAfter}` : "no change"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Resurrection plan */}
        {plan && (
          <section aria-label="Resurrection plan">
            <h2 className="text-zinc-300 font-semibold mb-3 font-mono">Resurrection Plan</h2>
            <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-5">
              <StepTimeline steps={plan.steps} />
            </div>
          </section>
        )}

        {/* Diff view */}
        {patchContent && (
          <section aria-label="Unified diff of changes">
            <h2 className="text-zinc-300 font-semibold mb-3 font-mono">Changes</h2>
            <DiffView patch={patchContent} />
          </section>
        )}

        {/* Downloads */}
        {artifactRows.length > 0 && (
          <section aria-label="Download artifacts">
            <h2 className="text-zinc-300 font-semibold mb-3 font-mono">Artifacts</h2>
            <div className="flex flex-wrap gap-3">
              {artifactRows.map((artifact) => (
                <a
                  key={artifact.kind}
                  href={`/api/jobs/${id}/artifact?kind=${encodeURIComponent(artifact.kind)}`}
                  download={artifact.kind}
                  className="font-mono text-sm px-4 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-300 hover:border-zinc-400 hover:text-zinc-100 transition-colors"
                  aria-label={`Download ${artifact.kind}`}
                >
                  ↓ {artifact.kind}
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Permalink notice */}
        {isComplete && (
          <div className="text-zinc-600 text-xs font-mono">
            permalink:{" "}
            <code className="text-zinc-500 select-all">/p/{id}</code>
          </div>
        )}
      </div>
    </main>
  );
}
