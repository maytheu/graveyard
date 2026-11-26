"use client";

interface DecayMeterProps {
  score: number; // 0–100
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

function scoreToColor(score: number): string {
  if (score >= 80) return "text-red-600";
  if (score >= 60) return "text-orange-500";
  if (score >= 40) return "text-yellow-500";
  if (score >= 20) return "text-lime-500";
  return "text-green-500";
}

function scoreToBarColor(score: number): string {
  if (score >= 80) return "bg-red-600";
  if (score >= 60) return "bg-orange-500";
  if (score >= 40) return "bg-yellow-500";
  if (score >= 20) return "bg-lime-500";
  return "bg-green-500";
}

export function DecayMeter({ score, size = "md", showLabel = true }: DecayMeterProps) {
  const clampedScore = Math.min(100, Math.max(0, score));
  const colorClass = scoreToColor(clampedScore);
  const barColorClass = scoreToBarColor(clampedScore);

  const heights = { sm: "h-1", md: "h-2", lg: "h-3" };
  const textSizes = { sm: "text-xs", md: "text-sm", lg: "text-base" };

  return (
    <div
      role="meter"
      aria-label={`Decay score: ${clampedScore} out of 100`}
      aria-valuenow={clampedScore}
      aria-valuemin={0}
      aria-valuemax={100}
      className="w-full"
    >
      {showLabel && (
        <div className="flex items-center justify-between mb-1">
          <span className={`font-mono font-bold ${colorClass} ${textSizes[size]}`}>
            {clampedScore}
          </span>
          <span className={`text-zinc-500 ${textSizes[size]}`}>rot</span>
        </div>
      )}
      <div className={`w-full bg-zinc-800 rounded-full ${heights[size]} overflow-hidden`}>
        <div
          className={`${barColorClass} ${heights[size]} rounded-full transition-all duration-300`}
          style={{ width: `${clampedScore}%` }}
        />
      </div>
    </div>
  );
}
