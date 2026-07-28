import {
  AlertIcon,
  BikeIcon,
  CarIcon,
  CheckIcon,
  DashIcon,
  TransitIcon,
  XIcon,
} from "@/components/icons";
import { cx, scoreBand } from "@/lib/format";
import type { GateStatus, RiskFlag, TravelMode, Verdict } from "@/lib/types";

const BAND_COLOR: Record<"high" | "mid" | "low", string> = {
  high: "var(--color-pass)",
  mid: "var(--color-warn)",
  low: "var(--color-fail)",
};

/** Circular 0-100 score ring. */
export function ScoreRing({
  score,
  size = 64,
}: {
  score: number | null;
  size?: number;
}) {
  const stroke = size >= 56 ? 6 : 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score));
  const color = BAND_COLOR[scoreBand(score)];

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (circumference * pct) / 100}
        />
      </svg>
      <span
        className="tnum absolute font-semibold leading-none"
        style={{ fontSize: size * 0.31, color }}
      >
        {score === null ? "—" : score}
      </span>
    </div>
  );
}

const GATE_MAP: Record<
  GateStatus,
  { label: string; cls: string; Icon: typeof CheckIcon }
> = {
  pass: { label: "Gates pass", cls: "bg-pass-soft text-pass", Icon: CheckIcon },
  fail: { label: "Gate FAIL", cls: "bg-fail-soft text-fail", Icon: XIcon },
  unknown: {
    label: "Gates unknown",
    cls: "bg-surface-2 text-ink-soft",
    Icon: DashIcon,
  },
};

/** Hard-gate pass/fail pill. Icon + text so colour is not the only signal. */
export function GateBadge({
  status,
  className,
}: {
  status: GateStatus;
  className?: string;
}) {
  const { label, cls, Icon } = GATE_MAP[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        cls,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

const VERDICT_MAP: Record<Verdict, string> = {
  "Strong fit": "bg-pass-soft text-pass",
  "Worth a viewing": "bg-accent-soft text-accent",
  "Has dealbreakers": "bg-fail-soft text-fail",
};

export function VerdictChip({
  verdict,
  className,
}: {
  verdict: Verdict;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        VERDICT_MAP[verdict],
        className,
      )}
    >
      {verdict}
    </span>
  );
}

const RISK_MAP: Record<RiskFlag, { label: string; cls: string; alert: boolean }> =
  {
    none: { label: "No erfpacht risk", cls: "bg-pass-soft text-pass", alert: false },
    info: { label: "Erfpacht — check", cls: "bg-surface-2 text-ink-soft", alert: false },
    warning: { label: "Erfpacht warning", cls: "bg-warn-soft text-warn", alert: true },
    high: { label: "Erfpacht — high risk", cls: "bg-fail-soft text-fail", alert: true },
  };

export function RiskBadge({
  flag,
  className,
}: {
  flag: RiskFlag;
  className?: string;
}) {
  const { label, cls, alert } = RISK_MAP[flag];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        cls,
        className,
      )}
    >
      {alert ? <AlertIcon className="h-3.5 w-3.5" /> : null}
      {label}
    </span>
  );
}

export function ModeIcon({
  mode,
  className,
}: {
  mode: TravelMode;
  className?: string;
}) {
  if (mode === "DRIVE") return <CarIcon className={className} />;
  if (mode === "TRANSIT") return <TransitIcon className={className} />;
  return <BikeIcon className={className} />;
}
