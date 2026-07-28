import {
  AlertIcon,
  CheckIcon,
  DashIcon,
  XIcon,
} from "@/components/icons";
import { Banner } from "@/components/ui";
import { cx, formatEur } from "@/lib/format";
import { RENOVATION_ITEM_COSTS } from "@/lib/research/renovation-norms";
import type {
  ConditionAssessment,
  KeepItem,
  RedFlag,
  RenovationLevel,
} from "@/lib/types";

// ── Badge (same idiom as FinancePanel's FinanceBadge) ────────────────────────

type BadgeTone = "pass" | "fail" | "warn" | "neutral";

const TONE_CLS: Record<BadgeTone, string> = {
  pass: "bg-pass-soft text-pass",
  fail: "bg-fail-soft text-fail",
  warn: "bg-warn-soft text-warn",
  neutral: "bg-surface-2 text-ink-soft",
};

const TONE_ICON: Record<BadgeTone, typeof CheckIcon> = {
  pass: CheckIcon,
  fail: XIcon,
  warn: AlertIcon,
  neutral: DashIcon,
};

function ConditionBadge({
  tone,
  children,
}: {
  tone: BadgeTone;
  children: React.ReactNode;
}) {
  const Icon = TONE_ICON[tone];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        TONE_CLS[tone],
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </span>
  );
}

/** A short, faint "what this means" line. */
function Meaning({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-ink-faint">{children}</p>;
}

// ── Plain-language level labels ──────────────────────────────────────────────

const LEVEL_LABEL: Record<RenovationLevel, string> = {
  move_in_ready: "move-in ready",
  cosmetic: "a light refresh (paint, floors, finishing)",
  modernise: "modernising (a dated kitchen and/or bathroom, some installations)",
  major: "a major renovation (most rooms and installations)",
  structural: "structural work (foundation / casco)",
};

const SEVERITY_TONE: Record<RedFlag["severity"], BadgeTone> = {
  low: "neutral",
  medium: "warn",
  high: "fail",
};

const DISPOSITION_LABEL: Record<KeepItem["disposition"], string> = {
  stays: "Stays with the home",
  overname: "Overname — you'd pay extra",
  sellerTakes: "The seller takes these",
};

// ── Renovation headline + budget tie-in ──────────────────────────────────────

function RenovationBlock({
  condition,
  price,
  totalBudget,
  energyFinanceable,
}: {
  condition: ConditionAssessment;
  price: number | null;
  totalBudget: number | null;
  energyFinanceable: number | null;
}) {
  const reno = condition.renovation;
  if (!reno) {
    return (
      <p className="text-sm leading-relaxed text-ink-soft">
        We couldn&apos;t read the renovation level for this home, so there&apos;s
        no cost estimate.
      </p>
    );
  }

  const est = reno.estimate;
  const levelText = LEVEL_LABEL[reno.level];

  // The renovation midpoint drives the "asking + reno vs budget" line.
  const renoMid =
    est.determined && est.low !== null && est.high !== null
      ? Math.round((est.low + est.high) / 2)
      : null;

  const headline =
    est.determined && est.low !== null && est.high !== null
      ? est.low === 0 && est.high === 0
        ? "Move-in ready — no renovation budget assumed."
        : `Renovation: roughly ${formatEur(est.low)}–${formatEur(est.high)} to bring it up to scratch.`
      : "Renovation cost couldn't be determined — no reliable estimate for this home.";

  // Asking + estimated renovation vs your total budget.
  const totalCost =
    price !== null && renoMid !== null ? price + renoMid : null;
  const withinBudget =
    totalCost !== null && totalBudget !== null ? totalCost <= totalBudget : null;

  // Verduurzaming split — only when the read flagged insulation AND the finance
  // engine could size the financeable amount. We never invent energy work.
  const insulationFlagged = (reno.items ?? []).includes("insulation");
  const insulation = RENOVATION_ITEM_COSTS.insulation;
  const showEnergySplit = insulationFlagged && energyFinanceable !== null;
  const ownLow =
    energyFinanceable !== null ? Math.max(0, insulation.low - energyFinanceable) : 0;
  const ownHigh =
    energyFinanceable !== null
      ? Math.max(0, insulation.high - energyFinanceable)
      : 0;

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[15px] font-medium leading-relaxed text-ink">
        {headline}
      </p>
      <p className="text-sm leading-relaxed text-ink-soft">
        This reads as {levelText}.
        {reno.drivers.length > 0 && (
          <> What points to that: {reno.drivers.join("; ")}.</>
        )}
      </p>

      {totalCost !== null && (
        <div className="rounded-xl border border-line bg-surface-2 px-3.5 py-3">
          <p className="text-sm leading-relaxed text-ink">
            Asking {formatEur(price)} + renovation ≈ {formatEur(renoMid)} ={" "}
            <span className="font-semibold">{formatEur(totalCost)}</span>
            {totalBudget !== null && (
              <>
                {" — "}
                {withinBudget ? (
                  <span className="font-semibold text-pass">
                    within your budget of {formatEur(totalBudget)}
                  </span>
                ) : (
                  <span className="font-semibold text-fail">
                    over your budget of {formatEur(totalBudget)}
                  </span>
                )}
              </>
            )}
            .
          </p>
          <Meaning>
            The renovation figure is the midpoint of the range above, not a
            quote. {totalBudget === null && "Set your incomes in Settings to compare it against what you can afford."}
          </Meaning>
        </div>
      )}

      {showEnergySplit && energyFinanceable !== null && (
        <div className="rounded-xl border border-line bg-surface-2 px-3.5 py-3">
          <p className="text-sm leading-relaxed text-ink">
            Verduurzaming (energy work): est.{" "}
            <span className="font-semibold">
              {formatEur(insulation.low)}–{formatEur(insulation.high)}
            </span>{" "}
            — up to ~{formatEur(energyFinanceable)} can be financed on top of
            your mortgage (6% of the home&apos;s value), so roughly{" "}
            <span className="font-semibold">
              {formatEur(ownLow)}–{formatEur(ownHigh)}
            </span>{" "}
            would come from your own money.
          </p>
          <Meaning>
            An indication — the energy band and the financeable amount are
            ballparks, not quotes. Confirm the exact extra you can borrow with
            your advisor.
          </Meaning>
        </div>
      )}

      {est.determined && est.basis.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs leading-relaxed text-ink-faint">
          {est.basis.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Keep-list (stays / overname / seller takes) ──────────────────────────────

function KeepGroup({
  title,
  items,
}: {
  title: string;
  items: KeepItem[];
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        {title}
      </p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {items.map((item, i) => (
          <li
            key={i}
            className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs text-ink-soft"
          >
            {item.name}
            {item.leasedSolar && (
              <span className="rounded-full bg-warn-soft px-1.5 py-0.5 text-[10px] font-semibold text-warn">
                leased solar
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function KeepList({ items }: { items: KeepItem[] }) {
  if (items.length === 0) return null;
  const stays = items.filter((i) => i.disposition === "stays");
  const overname = items.filter((i) => i.disposition === "overname");
  const sellerTakes = items.filter((i) => i.disposition === "sellerTakes");

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        What you can keep
      </p>
      <KeepGroup title={DISPOSITION_LABEL.stays} items={stays} />
      <KeepGroup title={DISPOSITION_LABEL.overname} items={overname} />
      <KeepGroup title={DISPOSITION_LABEL.sellerTakes} items={sellerTakes} />
      <Meaning>
        Indicative only — confirm what&apos;s included on the Lijst van zaken.
      </Meaning>
    </div>
  );
}

// ── Red flags ────────────────────────────────────────────────────────────────

function RedFlagRow({ flag }: { flag: RedFlag }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <ConditionBadge tone={SEVERITY_TONE[flag.severity]}>
          {flag.severity}
        </ConditionBadge>
        <span className="text-sm font-medium text-ink">{flag.concern}</span>
      </div>
      <p className="text-sm italic leading-relaxed text-ink-soft">
        &ldquo;{flag.phrase}&rdquo;
      </p>
      {flag.verify && (
        <p className="text-xs leading-relaxed text-ink-faint">
          Verify: {flag.verify}
        </p>
      )}
    </li>
  );
}

function RedFlags({ flags }: { flags: RedFlag[] }) {
  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        Red flags in the description
      </p>
      {flags.length === 0 ? (
        <p className="text-sm leading-relaxed text-ink-soft">
          Nothing flagged in the description.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {flags.map((flag, i) => (
            <RedFlagRow key={i} flag={flag} />
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Panel ────────────────────────────────────────────────────────────────────

/**
 * Condition & renovation panel. Rendered only when the report has a condition
 * block; reports from before this feature simply show nothing. A failed read
 * (`available:false`) shows a re-run banner, mirroring the finance panel.
 */
export function ConditionPanel({
  condition,
  price,
  totalBudget,
  energyFinanceable,
}: {
  condition: ConditionAssessment;
  price: number | null;
  totalBudget: number | null;
  /** ~6% of value the mortgage can add for energy work; null = unknown/no finance. */
  energyFinanceable: number | null;
}) {
  if (!condition.available) {
    return (
      <Banner tone="warn">
        We couldn&apos;t read the condition of this home:{" "}
        {condition.error ?? "unknown error"}. This is a failed read, not a
        finding — re-run the research to retry it.
      </Banner>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <RenovationBlock
        condition={condition}
        price={price}
        totalBudget={totalBudget}
        energyFinanceable={energyFinanceable}
      />
      <KeepList items={condition.keepList} />
      <RedFlags flags={condition.redFlags} />
      <p className="border-t border-line pt-3 text-xs text-ink-faint">
        Photos considered: {condition.photosConsidered}. This read works from the
        listing text and visible photos — it can&apos;t judge the foundation,
        damp, or anything behind the walls, and the renovation figure is a
        ballpark estimate, not a quote.
      </p>
    </div>
  );
}
