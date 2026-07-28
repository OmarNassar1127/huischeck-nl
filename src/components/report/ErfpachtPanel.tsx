import { RiskBadge } from "@/components/badges";
import { Markdown } from "@/components/Markdown";
import { DataPoint } from "@/components/ui";
import { formatEur } from "@/lib/format";
import type {
  ErfpachtAssessment,
  ErfpachtStatus,
  OwnershipType,
} from "@/lib/types";

const OWNERSHIP_LABEL: Record<OwnershipType, string> = {
  freehold: "Eigen grond (freehold)",
  leasehold: "Erfpacht (leasehold)",
  unknown: "Unknown",
};

const STATUS_LABEL: Record<ErfpachtStatus, string> = {
  not_applicable: "Not applicable",
  perpetual_bought_off: "Eeuwigdurend afgekocht",
  bought_off_until: "Afgekocht until a date",
  annual_canon: "Annual canon being paid",
  unknown: "Could not be determined",
};

export function ErfpachtPanel({ erfpacht }: { erfpacht: ErfpachtAssessment }) {
  const yearsLabel =
    erfpacht.yearsRemaining === null
      ? "—"
      : erfpacht.yearsRemaining < 0
        ? `ended ${Math.abs(erfpacht.yearsRemaining)} yr ago`
        : `${erfpacht.yearsRemaining} years`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <RiskBadge flag={erfpacht.riskFlag} />
      </div>

      <p className="text-[15px] font-medium leading-relaxed text-ink">
        {erfpacht.verdict}
      </p>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <DataPoint
          label="Ownership"
          value={OWNERSHIP_LABEL[erfpacht.ownershipType]}
        />
        <DataPoint label="Situation" value={STATUS_LABEL[erfpacht.status]} />
        <DataPoint label="End date" value={erfpacht.endDate ?? "—"} />
        <DataPoint label="Time remaining" value={yearsLabel} />
      </div>

      {erfpacht.annualCanon !== null && (
        <DataPoint
          label="Annual canon"
          value={`${formatEur(erfpacht.annualCanon)} / year`}
        />
      )}

      {erfpacht.amsterdamCrossCheck && (
        <details className="group rounded-xl border border-line bg-surface-2">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3 [&::-webkit-details-marker]:hidden">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              Gemeente Amsterdam cross-check
            </span>
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 text-ink-soft transition-transform duration-200 group-open:rotate-180"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <div className="border-t border-line px-3 pb-3 pt-2.5">
            <Markdown
              text={erfpacht.amsterdamCrossCheck}
              className="text-sm text-ink"
            />
          </div>
        </details>
      )}
    </div>
  );
}
