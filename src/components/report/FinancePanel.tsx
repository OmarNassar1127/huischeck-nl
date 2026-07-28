import Link from "next/link";
import {
  AlertIcon,
  CheckIcon,
  DashIcon,
  ExternalIcon,
  XIcon,
} from "@/components/icons";
import { Banner, DataPoint } from "@/components/ui";
import { cx, formatEur } from "@/lib/format";
import type {
  FinanceAssessment,
  FinanceBlock,
  FinanceMonthlyCost,
  FinanceNhgCheck,
  FinanceStartersCheck,
  StartersleningCheck,
} from "@/lib/types";

/** Negative amounts read as "−€31.000" instead of "€-31.000". */
function signedEur(n: number): string {
  return n < 0 ? `−${formatEur(-n)}` : formatEur(n);
}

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

function FinanceBadge({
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

/** A short, faint "what this means" line under a number. */
function Meaning({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-ink-faint">{children}</p>;
}

/** Plain-English NHG line for both the possible and the not-possible case. */
function nhgMeaning(nhg: FinanceNhgCheck): string | null {
  if (nhg.eligible === true) {
    return `NHG = national mortgage guarantee: usually a lower interest rate, plus a safety net if you ever can't pay. Available because the price is under ${formatEur(nhg.kostengrens)}.`;
  }
  if (nhg.eligible === false) {
    return `Not available — the price is over the ${formatEur(nhg.kostengrens)} NHG limit.`;
  }
  return null;
}

/** Plain-English startersvrijstelling line, naming the failed condition. */
function startersMeaning(s: FinanceStartersCheck): string | null {
  if (s.eligible === true) {
    return `No 2% transfer tax to pay, because you're both first-time buyers under 35 — saves ${formatEur(s.savingAmount)}.`;
  }
  if (s.eligible === false) {
    if (s.priceWithinLimit === false) {
      return `Not available — the price is over the ${formatEur(s.woningwaardegrens)} limit for this exemption.`;
    }
    if (s.allUnder35 === false) {
      return "Not available — the exemption needs every buyer to be under 35, and one of you isn't.";
    }
    if (s.allUnder35 === null) {
      return "Not available — it needs both buyers' birthdates, and at least one isn't set in Settings.";
    }
    return "Not available with the details set in Settings.";
  }
  return null;
}

/** The gemeente SVn starterslening block — always an unverified indication. */
function StartersleningBlock({ check }: { check: StartersleningCheck }) {
  // Never trust an LLM-provided URL — only http(s) becomes a link.
  const links = check.sources.filter((s) => /^https?:\/\//i.test(s.uri));
  // Old reports predate this field — JSON.parse leaves it undefined → "unknown".
  const qualify = check.youLikelyQualify ?? "unknown";

  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        Gemeente starterslening
      </p>

      {/* The verdict the user reads FIRST: do THESE buyers likely qualify? */}
      <div>
        {qualify === "yes" ? (
          <FinanceBadge tone="pass">
            You likely qualify for the gemeente starterslening
          </FinanceBadge>
        ) : qualify === "no" ? (
          <FinanceBadge tone="warn">You likely don&apos;t qualify</FinanceBadge>
        ) : (
          <FinanceBadge tone="neutral">
            Couldn&apos;t determine if you qualify
          </FinanceBadge>
        )}
      </div>
      {check.qualifyReason && (
        <p className="text-sm font-medium leading-relaxed text-ink">
          {check.qualifyReason}
        </p>
      )}

      {/* The scheme facts themselves sit below the personal verdict. */}
      <div className="flex flex-wrap items-center gap-2">
        {check.available === "yes" ? (
          <FinanceBadge tone="pass">Scheme is currently offered</FinanceBadge>
        ) : check.available === "no" ? (
          <FinanceBadge tone="neutral">No scheme here</FinanceBadge>
        ) : (
          <FinanceBadge tone="neutral">
            Scheme — couldn&apos;t determine
          </FinanceBadge>
        )}
        {check.available === "yes" && check.priceFitsConditions !== null && (
          <FinanceBadge tone={check.priceFitsConditions ? "pass" : "warn"}>
            {check.priceFitsConditions
              ? "This price fits the scheme"
              : "This price is outside the scheme"}
          </FinanceBadge>
        )}
      </div>
      {check.available === "yes" && (
        <Meaning>
          A starterslening is an extra loan from the gemeente that tops up your
          mortgage — but most schemes only let you take it if you already live
          in that gemeente, often for a few years.
        </Meaning>
      )}
      {check.error !== null && (
        <p className="text-sm leading-relaxed text-ink-soft">
          The lookup did not complete: {check.error} This is a failed lookup,
          not a finding — re-run the research to retry it.
        </p>
      )}
      {(check.maxPurchasePrice !== null || check.maxLoan !== null) && (
        <div className="grid grid-cols-2 gap-2.5">
          <DataPoint
            label="Scheme max purchase price"
            value={formatEur(check.maxPurchasePrice)}
          />
          <DataPoint label="Scheme max loan" value={formatEur(check.maxLoan)} />
        </div>
      )}
      {check.conditionsSummary && (
        <p className="text-sm leading-relaxed text-ink-soft">
          {check.conditionsSummary}
        </p>
      )}
      {links.length > 0 && (
        <ul className="flex flex-col gap-1">
          {links.map((s) => (
            <li key={s.uri}>
              <a
                href={s.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 text-sm text-accent hover:underline"
              >
                <ExternalIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="break-words">{s.title}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {check.error === null && (
        <p className="text-xs text-ink-faint">
          Unverified indication — always confirm the scheme and its budget with
          the gemeente.
        </p>
      )}
    </div>
  );
}

/** Rough monthly outlay + the slice hypotheekrenteaftrek gives back. */
function MonthlyCostBlock({ monthly }: { monthly: FinanceMonthlyCost }) {
  if (!monthly.determined || monthly.grossMonthly === null) return null;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface-2 px-3.5 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        Rough monthly cost
      </p>
      <div className="grid grid-cols-3 gap-2.5">
        <DataPoint
          label="Mortgage / month"
          value={formatEur(monthly.grossMonthly)}
        />
        <DataPoint
          label="Tax back / month"
          value={formatEur(monthly.taxBackMonthly)}
        />
        <DataPoint label="Net / month" value={formatEur(monthly.netMonthly)} />
      </div>
      <div className="flex flex-col gap-1">
        <Meaning>
          <span className="font-medium text-ink-soft">Tax back / month</span> —
          the slice the Belastingdienst returns each month through
          hypotheekrenteaftrek. Highest in year one; it shrinks as you repay.
        </Meaning>
        <Meaning>
          <span className="font-medium text-ink-soft">Net / month</span> — what
          the mortgage really costs you after that tax back.
        </Meaning>
      </div>
      <Meaning>{monthly.note}</Meaning>
    </div>
  );
}

function Assessment({ assessment }: { assessment: FinanceAssessment }) {
  const { borrowing, fit, nhg, starters } = assessment;
  // Old reports predate these fields — read them defensively.
  const energy = assessment.energyMeasures ?? null;
  const monthly = assessment.monthlyCost ?? null;

  const headline =
    !fit.determined || fit.overbidRoom === null
      ? "We couldn't fully work out whether you can afford this home."
      : fit.overbidRoom >= 0
        ? `Fits your budget — the asking price is ${formatEur(fit.overbidRoom)} below the most you could pay.`
        : `Over budget by ${formatEur(-fit.overbidRoom)} — the asking price is above the most you could pay.`;

  const nhgLine = nhgMeaning(nhg);
  const startersLine = startersMeaning(starters);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] font-medium leading-relaxed text-ink">
        {headline}
      </p>
      <p className="text-sm leading-relaxed text-ink-soft">{fit.note}</p>

      {monthly && <MonthlyCostBlock monthly={monthly} />}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <DataPoint
          label="Max mortgage"
          value={
            <>
              {formatEur(borrowing.maxMortgage)}
              {borrowing.energyLabelAdjustment !== 0 && (
                <span className="block text-xs font-normal text-ink-soft">
                  includes {signedEur(borrowing.energyLabelAdjustment)} extra
                  because the home has energy label{" "}
                  {borrowing.energyLabelApplied ?? "?"}
                </span>
              )}
            </>
          }
        />
        <DataPoint label="Total budget" value={formatEur(fit.totalBudget)} />
        <DataPoint
          label="Own money needed"
          value={formatEur(fit.ownMoneyRequired)}
        />
        <DataPoint
          label="Room above asking"
          value={fit.overbidRoom === null ? "—" : signedEur(fit.overbidRoom)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Meaning>
          <span className="font-medium text-ink-soft">Total budget</span> — the
          most you can pay: your mortgage plus the savings you&apos;re willing
          to add.
        </Meaning>
        <Meaning>
          <span className="font-medium text-ink-soft">Own money needed</span> —
          cash you must bring yourself, like transfer tax and notary fees, which
          can&apos;t be borrowed.
        </Meaning>
        <Meaning>
          <span className="font-medium text-ink-soft">Room above asking</span> —{" "}
          {fit.overbidRoom !== null && fit.overbidRoom < 0
            ? "how far short of the asking price you are."
            : "how much over the asking price you could still afford."}
        </Meaning>
      </div>

      {energy && energy.financeable !== null && (
        <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface-2 px-3.5 py-3">
          <DataPoint
            label="Verduurzaming financeable"
            value={`up to ${formatEur(energy.financeable)}`}
          />
          <Meaning>
            Energy-saving work (insulation, HR++ glass, a heat pump) can be
            borrowed on top of your mortgage — up to {energy.ltvBonusPct}% of the
            home&apos;s value. With NHG the price limit rises to{" "}
            {formatEur(energy.nhgKostengrensWithMeasures)} when you co-finance
            these measures. An indication — confirm the exact amount with your
            advisor.
          </Meaning>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {nhg.eligible === true ? (
          <FinanceBadge tone="pass">NHG possible</FinanceBadge>
        ) : nhg.eligible === false ? (
          <FinanceBadge tone="neutral">No NHG</FinanceBadge>
        ) : (
          <FinanceBadge tone="neutral">NHG unknown</FinanceBadge>
        )}
        {starters.eligible === true ? (
          <FinanceBadge tone="pass">
            No transfer tax — saves {formatEur(starters.savingAmount)}
          </FinanceBadge>
        ) : starters.eligible === false ? (
          <FinanceBadge tone="neutral">Pay the 2% transfer tax</FinanceBadge>
        ) : (
          <FinanceBadge tone="neutral">Transfer tax unknown</FinanceBadge>
        )}
      </div>

      {nhgLine && <Meaning>{nhgLine}</Meaning>}
      {startersLine && <Meaning>{startersLine}</Meaning>}

      {starters.turns35Warning && (
        <Banner tone="warn">{starters.turns35Warning}</Banner>
      )}
    </div>
  );
}

/**
 * Affordability panel. Rendered only when the report has a finance block;
 * reports from before the finance feature simply show nothing.
 */
export function FinancePanel({ finance }: { finance: FinanceBlock }) {
  if (!finance.configured) {
    return (
      <Banner tone="info">
        Affordability isn&apos;t set up yet. Set your incomes in{" "}
        <Link
          href="/settings"
          className="font-medium text-accent hover:underline"
        >
          Settings
        </Link>{" "}
        and re-run the research to see max mortgage, budget fit and the
        gemeente starterslening here.
      </Banner>
    );
  }

  if (!finance.assessment) {
    return (
      <Banner tone="warn">
        The affordability check failed: {finance.error ?? "unknown error"}.
        This is a failed computation, not a finding — re-run the research to
        retry it.
      </Banner>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Assessment assessment={finance.assessment} />
      {finance.starterslening && (
        <StartersleningBlock check={finance.starterslening} />
      )}
      <p className="border-t border-line pt-3 text-xs text-ink-faint">
        Indication based on the {finance.assessment.normsYear} wettelijke
        leennormen at an assumed {finance.assessment.interestRatePct}% rate —
        change it in Settings. Banks differ slightly; this is not financial
        advice.
      </p>
    </div>
  );
}
