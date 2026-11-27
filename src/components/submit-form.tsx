"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function SubmitForm() {
  const router = useRouter();
  const [packageName, setPackageName] = useState("");
  const [version, setVersion] = useState("");
  const [packageManager, setPackageManager] = useState<"npm" | "yarn" | "pnpm">("npm");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packageName.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: packageName.trim(),
          version: version.trim() || undefined,
          packageManager,
        }),
      });

      const data = await res.json() as { jobId?: string; error?: string; code?: string };

      if (!res.ok) {
        setError(data.error ?? "Failed to submit package");
        return;
      }

      if (data.jobId) {
        router.push(`/p/${data.jobId}`);
      }
    } catch {
      setError("Network error — could not submit package");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-xl">
      <div className="flex-1">
        <label htmlFor="package-name" className="sr-only">
          Package name
        </label>
        <input
          id="package-name"
          type="text"
          value={packageName}
          onChange={(e) => setPackageName(e.target.value)}
          placeholder="e.g. left-pad"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2.5 text-zinc-100 placeholder:text-zinc-600 font-mono text-sm focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400"
          aria-label="npm package name"
          required
          disabled={loading}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div>
        <label htmlFor="package-version" className="sr-only">
          Version (optional)
        </label>
        <input
          id="package-version"
          type="text"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          placeholder="version (optional)"
          className="w-full sm:w-36 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2.5 text-zinc-100 placeholder:text-zinc-600 font-mono text-sm focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400"
          aria-label="Package version (optional)"
          disabled={loading}
          autoComplete="off"
        />
      </div>
      <div>
        <label htmlFor="package-manager" className="sr-only">
          Package manager
        </label>
        <select
          id="package-manager"
          value={packageManager}
          onChange={(e) => setPackageManager(e.target.value as "npm" | "yarn" | "pnpm")}
          className="w-full sm:w-28 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 font-mono text-sm focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400"
          aria-label="Package manager"
          disabled={loading}
        >
          <option value="npm">npm</option>
          <option value="yarn">yarn</option>
          <option value="pnpm">pnpm</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={loading || !packageName.trim()}
        className="bg-zinc-100 text-zinc-900 font-semibold font-mono text-sm px-5 py-2.5 rounded-lg hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-400"
      >
        {loading ? "Submitting…" : "Resurrect"}
      </button>

      {error && (
        <p role="alert" className="text-red-400 text-sm mt-2 w-full">
          {error}
          {" — "}
          <button
            type="button"
            onClick={() => setError(null)}
            className="underline hover:no-underline"
          >
            dismiss
          </button>
        </p>
      )}
    </form>
  );
}
