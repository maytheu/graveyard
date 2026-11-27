import { listCemeteryJobs } from "@/lib/db/repository";
import { GraveStone } from "@/components/grave-stone";
import { SubmitForm } from "@/components/submit-form";
import type { Job } from "@/lib/types";

export const dynamic = "force-dynamic";

type SortKey = "score" | "recency";

export default async function CemeteryPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string }>;
}) {
  const { sort } = await searchParams;
  const sortKey: SortKey = sort === "score" ? "score" : "recency";

  let jobs: Job[] = [];
  try {
    jobs = await listCemeteryJobs(50);
  } catch {
    // DB may not be initialized yet
  }

  const sorted = [...jobs].sort((a, b) => {
    if (sortKey === "score") {
      return (b.rotBefore ?? 0) - (a.rotBefore ?? 0);
    }
    return b.createdAt - a.createdAt;
  });

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold font-mono text-zinc-100">
              🪦 Graveyard
            </h1>
            <p className="text-zinc-500 text-sm mt-0.5">
              Resurrect abandoned npm packages
            </p>
          </div>
          <a
            href="/api/health"
            className="text-xs text-zinc-600 hover:text-zinc-400 font-mono"
            aria-label="Health status"
          >
            health
          </a>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Submit form */}
        <section aria-label="Submit a package for resurrection" className="mb-10">
          <SubmitForm />
        </section>

        {/* Sort controls */}
        {jobs.length > 0 && (
          <div className="flex items-center gap-4 mb-6">
            <span className="text-zinc-500 text-sm">Sort by:</span>
            <div role="group" aria-label="Sort order" className="flex gap-2">
              <a
                href="?sort=recency"
                className={`text-sm font-mono px-3 py-1 rounded border transition-colors ${
                  sortKey === "recency"
                    ? "border-zinc-400 text-zinc-100 bg-zinc-800"
                    : "border-zinc-700 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                recency
              </a>
              <a
                href="?sort=score"
                className={`text-sm font-mono px-3 py-1 rounded border transition-colors ${
                  sortKey === "score"
                    ? "border-zinc-400 text-zinc-100 bg-zinc-800"
                    : "border-zinc-700 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                decay score
              </a>
            </div>
          </div>
        )}

        {/* Cemetery grid */}
        {sorted.length === 0 ? (
          <div className="text-center py-24" role="status">
            <p className="text-6xl mb-4">🏚️</p>
            <p className="text-zinc-400 text-lg">The cemetery is empty.</p>
            <p className="text-zinc-600 text-sm mt-2">
              Submit a package name above to begin.
            </p>
          </div>
        ) : (
          <section
            aria-label="Cemetery — package list"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
          >
            {sorted.map((job) => (
              <GraveStone key={job.id} job={job} />
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
