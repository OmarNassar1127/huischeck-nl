import Link from "next/link";
import { GateBadge, ScoreRing, VerdictChip } from "@/components/badges";
import { FunnelBadge } from "@/components/FunnelBadge";
import { AlertIcon, ImageIcon, SpinnerIcon } from "@/components/icons";
import { cx, formatAge, formatEur, formatPricePerM2 } from "@/lib/format";
import type { PropertySummary } from "@/lib/types";

export function PropertyCard({ property }: { property: PropertySummary }) {
  const researching = property.status === "researching";
  const failed = property.status === "error";
  const meta = [
    property.city,
    formatEur(property.price),
    formatPricePerM2(property.price, property.livingAreaM2),
  ]
    .filter((x) => x && x !== "—")
    .join(" · ");
  const age =
    property.status === "complete" ? formatAge(property.updatedAt) : null;

  return (
    <Link
      href={`/property/${property.id}`}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
    >
      <div className="relative aspect-[16/10] bg-surface-2">
        {property.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={property.imagePath}
            alt={property.address}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-faint">
            <ImageIcon className="h-9 w-9" />
          </div>
        )}
        {researching && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-surface/75 backdrop-blur-[1px]">
            <SpinnerIcon className="h-7 w-7 animate-spin text-brand-500" />
            <span className="text-xs font-medium text-ink-soft">
              Researching…
            </span>
          </div>
        )}
        {failed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-fail-soft/85">
            <AlertIcon className="h-7 w-7 text-fail" />
            <span className="text-xs font-medium text-fail">
              Research failed
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold leading-tight">
              {property.address}
            </h3>
            {meta && (
              <p className="tnum mt-1 truncate text-xs text-ink-soft">{meta}</p>
            )}
            {age && (
              <p className="mt-0.5 truncate text-[11px] text-ink-faint">
                researched {age}
              </p>
            )}
          </div>
          {!researching && !failed && (
            <ScoreRing score={property.overallScore} size={52} />
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-1.5">
          <FunnelBadge status={property.funnelStatus} />
          {researching ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
              <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />
              Researching
            </span>
          ) : failed ? (
            <span
              className={cx(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1",
                "bg-fail-soft text-xs font-semibold text-fail",
              )}
            >
              <AlertIcon className="h-3.5 w-3.5" />
              Research failed — open to retry
            </span>
          ) : (
            <>
              <GateBadge status={property.gateStatus} />
              {property.verdict && <VerdictChip verdict={property.verdict} />}
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
