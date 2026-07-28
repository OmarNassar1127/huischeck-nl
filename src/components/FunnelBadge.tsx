import { formatEur } from "@/lib/format";
import type { FunnelStatus } from "@/lib/types";

export const FUNNEL_LABELS: Record<FunnelStatus, string> = {
  none: "Not started",
  interested: "Interested",
  viewing_planned: "Viewing planned",
  viewed: "Viewed",
  bid_placed: "Bid placed",
  won: "Won",
  lost: "Lost",
  withdrawn: "Withdrawn",
};

// Literal class strings (Tailwind scans these), keyed by status.
const TONE: Record<FunnelStatus, string> = {
  none: "bg-surface-2 text-ink-soft",
  interested: "bg-accent-soft text-accent",
  viewing_planned: "bg-accent-soft text-accent",
  viewed: "bg-brand-50 text-brand-700",
  bid_placed: "bg-brand-50 text-brand-700",
  won: "bg-pass-soft text-pass",
  lost: "bg-fail-soft text-fail",
  withdrawn: "bg-surface-2 text-ink-soft",
};

/** Small chip showing where a property sits in the buying funnel. Renders
 *  nothing for the default "none" state. */
export function FunnelBadge({
  status,
  bidAmount,
}: {
  status: FunnelStatus;
  bidAmount?: number | null;
}) {
  if (status === "none") return null;
  const label =
    status === "bid_placed" && bidAmount != null
      ? `Bid ${formatEur(bidAmount)}`
      : FUNNEL_LABELS[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[status]}`}
    >
      {label}
    </span>
  );
}
