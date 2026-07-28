import { GateBadge } from "@/components/badges";
import { CarIcon } from "@/components/icons";
import { cx, formatDistance, formatMinutes } from "@/lib/format";
import type { CommuteResult, CommuteWindow, GateStatus } from "@/lib/types";

function gateStatusFor(pass: boolean | null): GateStatus {
  if (pass === null) return "unknown";
  return pass ? "pass" : "fail";
}

function WindowTile({
  label,
  window,
  highlight,
}: {
  label: string;
  window: CommuteWindow;
  highlight: boolean;
}) {
  return (
    <div
      className={cx(
        "rounded-lg border px-2 py-2 text-center",
        highlight
          ? "border-brand-200 bg-brand-50"
          : "border-line bg-surface",
      )}
    >
      <div className="flex items-center justify-center gap-1 text-ink-soft">
        <CarIcon className="h-3.5 w-3.5" />
        <span className="text-[11px] font-medium">{label}</span>
      </div>
      <p className="tnum mt-1 text-sm font-semibold">
        {window.reachable ? formatMinutes(window.minutes) : "—"}
      </p>
      <p className="tnum text-[11px] text-ink-faint">
        {window.reachable ? formatDistance(window.distanceMeters) : "no route"}
      </p>
    </div>
  );
}

export function CommuteTable({ commutes }: { commutes: CommuteResult[] }) {
  if (commutes.length === 0) {
    return (
      <p className="text-sm leading-relaxed text-ink-soft">
        No commute data — the Routes API lookup did not complete. Re-run the
        research to retry it.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {commutes.map((c) => {
        const status = gateStatusFor(c.gatePass);
        return (
          <div
            key={`${c.referenceLocationId}-${c.destinationName}`}
            className={cx(
              "rounded-xl border p-3",
              status === "fail"
                ? "border-fail/30 bg-fail-soft/50"
                : "border-line bg-surface-2",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">
                  {c.destinationName}
                </p>
                <p className="text-xs text-ink-soft">
                  Gate: ≤ {c.maxMinutes} min by car, at rush hour
                </p>
              </div>
              <GateBadge status={status} />
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <WindowTile
                label="Off-peak ~13:00"
                window={c.offPeak}
                highlight={false}
              />
              <WindowTile label="Rush hour ~08:30" window={c.onPeak} highlight />
            </div>
          </div>
        );
      })}
    </div>
  );
}
