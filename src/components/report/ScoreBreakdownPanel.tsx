import { ScoreRing } from "@/components/badges";
import { bandColorVar } from "@/lib/format";
import type { ScoreBreakdown } from "@/lib/types";

export function ScoreBreakdownPanel({
  breakdown,
}: {
  breakdown: ScoreBreakdown;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <ScoreRing score={breakdown.overall} size={72} />
        <div>
          <p className="text-sm text-ink-soft">Overall score</p>
          <p className="text-sm leading-relaxed text-ink-soft">
            A weighted blend of the six factors below — each shown with the
            weight applied.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3.5">
        {breakdown.components.map((c) => (
          <div key={c.key}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{c.label}</span>
              <span className="tnum shrink-0 text-ink-soft">
                {c.score}/100 · weight {c.weight}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(0, Math.min(100, c.score))}%`,
                  backgroundColor: bandColorVar(c.score),
                }}
              />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              {c.note}
              {!c.determined && (
                <span className="text-ink-faint">
                  {" "}
                  — scored neutral, data unavailable
                </span>
              )}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
