"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GateBadge, ScoreRing, VerdictChip } from "@/components/badges";
import { CompareIcon, ImageIcon, SpinnerIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui";
import { cx, formatEur, formatM2, formatPricePerM2 } from "@/lib/format";
import type {
  OwnershipType,
  PropertyDetail,
  PropertySummary,
  RenovationLevel,
} from "@/lib/types";

const OWNERSHIP_SHORT: Record<OwnershipType, string> = {
  freehold: "Eigen grond",
  leasehold: "Erfpacht",
  unknown: "Unknown",
};

const RENOVATION_LABEL: Record<RenovationLevel, string> = {
  move_in_ready: "Move-in ready",
  cosmetic: "Cosmetic",
  modernise: "Modernise",
  major: "Major",
  structural: "Structural",
};

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-1.5 text-sm">
      <span className="shrink-0 text-ink-soft">{label}</span>
      <span className="tnum text-right font-medium">{value}</span>
    </div>
  );
}

/** Horizontal bar representing one score component (0–100). */
function ScoreBar({ label, score }: { label: string; score: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-[11px] text-ink-soft">{label}</span>
      <div className="flex-1 overflow-hidden rounded-full bg-surface-2">
        <div
          className={cx(
            "h-1.5 rounded-full",
            score >= 70
              ? "bg-pass"
              : score >= 40
                ? "bg-brand-400"
                : "bg-fail",
          )}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="w-7 text-right text-[11px] font-medium tabular-nums text-ink-soft">
        {score}
      </span>
    </div>
  );
}

function CompareColumn({ detail }: { detail: PropertyDetail }) {
  const gatesPassed = detail.commutes.filter((c) => c.gatePass === true).length;
  const gatesTotal = detail.commutes.length;
  const report = detail.report;
  const monthlyCost = report?.finance?.assessment?.monthlyCost;
  const renovationLevel = report?.condition?.renovation?.level ?? null;
  const scoreComponents = report?.scoreBreakdown.components ?? [];

  return (
    <div className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-sm">
      <div className="aspect-[16/9] bg-surface-2">
        {detail.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={detail.imagePath}
            alt={detail.address}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-faint">
            <ImageIcon className="h-8 w-8" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3.5">
        <div className="flex items-start gap-3">
          <ScoreRing score={detail.overallScore} size={56} />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{detail.address}</h3>
            <p className="truncate text-xs text-ink-soft">
              {detail.city ?? ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <GateBadge status={detail.gateStatus} />
          {detail.verdict && <VerdictChip verdict={detail.verdict} />}
        </div>

        {/* Basics */}
        <div className="flex flex-col">
          <Metric label="Asking price" value={formatEur(detail.price)} />
          <Metric
            label="€/m²"
            value={formatPricePerM2(detail.price, detail.livingAreaM2)}
          />
          <Metric label="Living area" value={formatM2(detail.livingAreaM2)} />
          <Metric label="Energy label" value={detail.energyLabel ?? "—"} />
          <Metric
            label="Ownership"
            value={OWNERSHIP_SHORT[detail.ownershipType]}
          />
          <Metric
            label="Gates passed"
            value={gatesTotal > 0 ? `${gatesPassed} / ${gatesTotal}` : "—"}
          />
          {monthlyCost?.determined && monthlyCost.netMonthly !== null && (
            <Metric
              label="Net monthly"
              value={`${formatEur(monthlyCost.netMonthly)}/mo`}
            />
          )}
          {renovationLevel !== null && (
            <Metric
              label="Renovation"
              value={RENOVATION_LABEL[renovationLevel]}
            />
          )}
        </div>

        {/* Commute per location */}
        {detail.commutes.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
              Commute (rush hr)
            </p>
            <div className="flex flex-col gap-0.5">
              {detail.commutes.map((c) => (
                <div
                  key={c.referenceLocationId}
                  className="flex justify-between gap-2 text-xs"
                >
                  <span className="truncate text-ink-soft">
                    {c.destinationName}
                  </span>
                  <span
                    className={cx(
                      "shrink-0 font-medium tabular-nums",
                      c.gatePass === false ? "text-fail" : "text-ink",
                    )}
                  >
                    {c.onPeak.reachable && c.onPeak.minutes !== null
                      ? `${c.onPeak.minutes} min`
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Score components */}
        {scoreComponents.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
              Score breakdown
            </p>
            <div className="flex flex-col gap-1.5">
              {scoreComponents.map((comp) => (
                <ScoreBar
                  key={comp.key}
                  label={comp.label}
                  score={comp.score}
                />
              ))}
            </div>
          </div>
        )}

        <Link
          href={`/property/${detail.id}`}
          className="mt-auto inline-flex min-h-[40px] items-center justify-center rounded-xl bg-surface-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
        >
          Open full report
        </Link>
      </div>
    </div>
  );
}

export function CompareView({ summaries }: { summaries: PropertySummary[] }) {
  const comparable = summaries.filter((s) => s.status === "complete");
  const [selected, setSelected] = useState<number[]>(() =>
    comparable.slice(0, 2).map((s) => s.id),
  );
  const [details, setDetails] = useState<Record<number, PropertyDetail>>({});
  const [loadingIds, setLoadingIds] = useState<number[]>([]);

  const loadDetail = useCallback(async (id: number) => {
    setLoadingIds((l) => (l.includes(id) ? l : [...l, id]));
    try {
      const res = await fetch(`/api/properties/${id}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { property?: PropertyDetail };
        const property = data.property;
        if (property) {
          setDetails((d) => ({ ...d, [id]: property }));
        }
      }
    } catch {
      // leave it unloaded — the column shows a retry-able empty slot
    } finally {
      setLoadingIds((l) => l.filter((x) => x !== id));
    }
  }, []);

  useEffect(() => {
    for (const id of selected) {
      if (!details[id] && !loadingIds.includes(id)) {
        void loadDetail(id);
      }
    }
  }, [selected, details, loadingIds, loadDetail]);

  function toggle(id: number) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  }

  if (comparable.length < 2) {
    return (
      <EmptyState
        icon={<CompareIcon className="h-10 w-10" />}
        title="Not enough properties to compare"
        message="Research at least two properties and they will be available here for a side-by-side comparison."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-sm">
        <p className="mb-2.5 text-sm font-medium">
          Pick 2–3 properties to compare
        </p>
        <div className="flex flex-wrap gap-2">
          {comparable.map((s) => {
            const active = selected.includes(s.id);
            const full = !active && selected.length >= 3;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggle(s.id)}
                disabled={full}
                className={cx(
                  "min-h-[44px] cursor-pointer rounded-xl border px-3 text-sm font-medium transition-colors",
                  active
                    ? "border-brand-500 bg-brand-50 text-brand-700"
                    : "border-line-strong bg-surface text-ink-soft hover:bg-surface-2",
                  full && "cursor-not-allowed opacity-50",
                )}
              >
                {s.address}
              </button>
            );
          })}
        </div>
      </div>

      {selected.length === 0 ? (
        <EmptyState
          icon={<CompareIcon className="h-10 w-10" />}
          title="Nothing selected"
          message="Choose properties above to line them up side by side."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {selected.map((id) => {
            const detail = details[id];
            if (detail) return <CompareColumn key={id} detail={detail} />;
            return (
              <div
                key={id}
                className="flex h-64 items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface text-ink-faint"
              >
                <SpinnerIcon className="h-6 w-6 animate-spin" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
