"use client";

interface DiffViewProps {
  patch: string;
}

export function DiffView({ patch }: DiffViewProps) {
  if (!patch || patch.trim() === "") {
    return <p className="text-zinc-500 text-sm">No diff available.</p>;
  }

  const lines = patch.split("\n");

  return (
    <div
      className="font-mono text-xs overflow-x-auto rounded-lg bg-zinc-950 border border-zinc-800 p-3"
      role="region"
      aria-label="Unified diff"
    >
      {lines.map((line, i) => {
        let className = "text-zinc-400";
        if (line.startsWith("+++") || line.startsWith("---")) {
          className = "text-zinc-300 font-semibold";
        } else if (line.startsWith("+")) {
          className = "text-green-400 bg-green-950/30";
        } else if (line.startsWith("-")) {
          className = "text-red-400 bg-red-950/30";
        } else if (line.startsWith("@@")) {
          className = "text-blue-400";
        }
        return (
          <div key={i} className={`${className} leading-5 whitespace-pre`}>
            {line || " "}
          </div>
        );
      })}
    </div>
  );
}
