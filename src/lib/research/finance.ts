// Deterministic affordability engine — wettelijke leennormen maths only.
// All numbers come from code + the year-stamped constants in finance-norms.ts;
// no LLM is involved anywhere in this file. The output is an indication based
// on the national lending norms, not financial advice — banks differ slightly.

import type {
  FinanceAssessment,
  FinanceBorrowing,
  FinanceCostItem,
  FinanceEnergyMeasures,
  FinanceFit,
  FinanceMonthlyCost,
  FinanceNhgCheck,
  FinanceStartersCheck,
} from "@/lib/types";
import {
  ANNUITY_MONTHS,
  BUYER_COST_ESTIMATE_ADVICE,
  BUYER_COST_ESTIMATE_NOTARY,
  BUYER_COST_ESTIMATE_VALUATION,
  EIGENWONINGFORFAIT_PCT,
  ENERGY_LABEL_EXTRA_BORROWING,
  ENERGY_MEASURES_LTV_BONUS_PCT,
  FLP_RATE_COLUMN_MAX_PCT,
  FLP_RATE_MIN_PCT,
  FLP_TABLE,
  MORTGAGE_INTEREST_DEDUCTION_MAX_PCT,
  NHG_KOSTENGRENS,
  NHG_KOSTENGRENS_WITH_ENERGY_MEASURES,
  NHG_PREMIUM_PCT,
  STARTERS_MAX_AGE,
  STARTERS_WONINGWAARDEGRENS,
  TRANSFER_TAX_PCT,
} from "@/lib/research/finance-norms";

export interface FinanceInput {
  income1: number | null; // gross EUR/yr
  income2: number | null; // gross EUR/yr
  birthdate1: string | null; // ISO YYYY-MM-DD
  birthdate2: string | null; // ISO YYYY-MM-DD
  /** Max own money the household is WILLING to contribute (€), null = no ceiling. */
  savings: number | null;
  /** Assumed mortgage rate (%) used as toetsrente (10+ year fixed assumed). */
  interestRatePct: number;
  price: number | null; // asking price, EUR
  energyLabel: string | null;
  /** Injectable for tests; defaults to now. */
  scanDate?: Date;
}

function euro(amount: number): string {
  return `€${Math.round(amount).toLocaleString("nl-NL")}`;
}

// ── Financieringslastpercentage lookup ───────────────────────────────────────

/**
 * The transcribed table's flp for a toetsinkomen × toetsrente, with linear
 * interpolation on income between anchor rows. Clamps (and flags) an income
 * or rate outside the transcribed range rather than extrapolating.
 */
function lookupFlp(
  toetsinkomen: number,
  ratePct: number,
): { flpPct: number; clamped: boolean } {
  let clamped = false;

  // Column: first toetsrente bracket whose inclusive upper bound covers the rate.
  let col = FLP_RATE_COLUMN_MAX_PCT.findIndex((max) => ratePct <= max);
  if (ratePct < FLP_RATE_MIN_PCT) clamped = true; // below the first bracket
  if (col === -1) {
    col = FLP_RATE_COLUMN_MAX_PCT.length - 1; // above the last bracket
    clamped = true;
  }

  const first = FLP_TABLE[0];
  const last = FLP_TABLE[FLP_TABLE.length - 1];
  if (!first || !last) throw new Error("FLP table is empty");

  if (toetsinkomen <= first.income) {
    // Below €30k special vangnet rules apply that this table doesn't model.
    if (toetsinkomen < first.income) clamped = true;
    return { flpPct: first.pct[col] ?? 0, clamped };
  }
  if (toetsinkomen >= last.income) {
    // The official table tops out here; the top row covers higher incomes,
    // but flag it so the report can say the table edge was reached.
    if (toetsinkomen > last.income) clamped = true;
    return { flpPct: last.pct[col] ?? 0, clamped };
  }

  for (let i = 0; i < FLP_TABLE.length - 1; i++) {
    const lo = FLP_TABLE[i];
    const hi = FLP_TABLE[i + 1];
    if (!lo || !hi) continue;
    if (toetsinkomen >= lo.income && toetsinkomen <= hi.income) {
      const t = (toetsinkomen - lo.income) / (hi.income - lo.income);
      const loPct = lo.pct[col] ?? 0;
      const hiPct = hi.pct[col] ?? 0;
      return { flpPct: loPct + t * (hiPct - loPct), clamped };
    }
  }
  // Unreachable given the bounds checks above.
  return { flpPct: last.pct[col] ?? 0, clamped: true };
}

/** Standard 30-year annuity: max principal for a given monthly load. */
function annuityMaxMortgage(monthlyLoad: number, ratePct: number): number {
  const i = ratePct / 100 / 12;
  if (i <= 0) return monthlyLoad * ANNUITY_MONTHS;
  return (monthlyLoad * (1 - Math.pow(1 + i, -ANNUITY_MONTHS))) / i;
}

// ── Under-35 check (date maths at day granularity, UTC) ──────────────────────

function utcDay(year: number, monthIndex: number, day: number): number {
  return Date.UTC(year, monthIndex, day);
}

/** ISO date → UTC-midnight timestamp of the 35th birthday, or null if malformed. */
function turns35On(birthdate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthdate);
  if (!m || !m[1] || !m[2] || !m[3]) return null;
  return utcDay(Number(m[1]) + STARTERS_MAX_AGE, Number(m[2]) - 1, Number(m[3]));
}

function checkStarters(
  price: number | null,
  birthdates: string[],
  scanDate: Date,
): FinanceStartersCheck {
  const scanDay = utcDay(
    scanDate.getUTCFullYear(),
    scanDate.getUTCMonth(),
    scanDate.getUTCDate(),
  );
  const sixMonthsOut = utcDay(
    scanDate.getUTCFullYear(),
    scanDate.getUTCMonth() + 6,
    scanDate.getUTCDate(),
  );

  const birthdayTimestamps = birthdates
    .map(turns35On)
    .filter((t): t is number => t !== null);

  // Under 35 ON the scan date: the 35th birthday must still be in the future.
  const allUnder35 =
    birthdayTimestamps.length === 0
      ? null
      : birthdayTimestamps.every((t) => t > scanDay);

  let turns35Warning: string | null = null;
  if (allUnder35 === true) {
    const soonest = Math.min(...birthdayTimestamps);
    if (soonest <= sixMonthsOut) {
      const when = new Date(soonest).toISOString().slice(0, 10);
      turns35Warning =
        `A buyer turns ${STARTERS_MAX_AGE} on ${when} — within 6 months of the scan. ` +
        "The exemption needs every buyer under 35 on the TRANSFER date at the notary, which will be later than today.";
    }
  }

  const priceWithinLimit =
    price === null ? null : price <= STARTERS_WONINGWAARDEGRENS;
  const eligible =
    priceWithinLimit === null || allUnder35 === null
      ? null
      : priceWithinLimit && allUnder35;
  const savingAmount =
    eligible === true && price !== null
      ? Math.round((price * TRANSFER_TAX_PCT) / 100)
      : null;

  let note: string;
  if (price === null) {
    note = "Asking price unknown — the startersvrijstelling could not be checked.";
  } else if (allUnder35 === null) {
    note =
      "No birthdates set in Settings — the under-35 condition could not be checked.";
  } else if (eligible) {
    note = `Eligible: price within the ${euro(STARTERS_WONINGWAARDEGRENS)} limit and every buyer under ${STARTERS_MAX_AGE} — saves the ${TRANSFER_TAX_PCT}% transfer tax (${euro(savingAmount ?? 0)}).`;
  } else if (!priceWithinLimit) {
    note = `Not eligible: the asking price is above the ${euro(STARTERS_WONINGWAARDEGRENS)} woningwaardegrens, so ${TRANSFER_TAX_PCT}% transfer tax applies.`;
  } else {
    note = `Not eligible: not every buyer is under ${STARTERS_MAX_AGE}, so ${TRANSFER_TAX_PCT}% transfer tax applies.`;
  }

  return {
    determined: price !== null && allUnder35 !== null,
    eligible,
    priceWithinLimit,
    allUnder35,
    woningwaardegrens: STARTERS_WONINGWAARDEGRENS,
    savingAmount,
    turns35Warning,
    note,
  };
}

// ── NHG ──────────────────────────────────────────────────────────────────────

function checkNhg(price: number | null, maxMortgage: number): FinanceNhgCheck {
  if (price === null) {
    return {
      determined: false,
      eligible: null,
      kostengrens: NHG_KOSTENGRENS,
      premiumPct: NHG_PREMIUM_PCT,
      premiumAmount: null,
      note: "Asking price unknown — NHG eligibility could not be checked.",
    };
  }
  const eligible = price <= NHG_KOSTENGRENS;
  // Premium is charged over the loan; at the asking price you'd borrow at most
  // the property value and never more than your maximum.
  const loan = Math.min(price, maxMortgage);
  const premiumAmount = eligible
    ? Math.round((loan * NHG_PREMIUM_PCT) / 100)
    : null;
  return {
    determined: true,
    eligible,
    kostengrens: NHG_KOSTENGRENS,
    premiumPct: NHG_PREMIUM_PCT,
    premiumAmount,
    note: eligible
      ? `Within the ${euro(NHG_KOSTENGRENS)} kostengrens — NHG gives a lower rate and a safety net for a one-off ${NHG_PREMIUM_PCT}% premium (≈${euro(premiumAmount ?? 0)}).`
      : `Above the ${euro(NHG_KOSTENGRENS)} kostengrens (${euro(NHG_KOSTENGRENS_WITH_ENERGY_MEASURES)} applies only with financed energy-saving measures).`,
  };
}

// ── Financing energy-saving work (verduurzaming) ─────────────────────────────

/**
 * Extra borrowing earmarked to PAY FOR energy-saving measures, on top of the
 * normal mortgage — up to 6% of the home's value (asking price as a proxy).
 * Distinct from the energy-LABEL borrowing adjustment. Always an indication.
 */
function checkEnergyMeasures(price: number | null): FinanceEnergyMeasures {
  const financeable =
    price === null
      ? null
      : Math.round((price * ENERGY_MEASURES_LTV_BONUS_PCT) / 100);
  const note =
    financeable === null
      ? "Asking price unknown — couldn't estimate how much energy-saving work could be financed on top of the mortgage."
      : `Up to ~${euro(financeable)} of energy-saving work can be added on top of your mortgage (${ENERGY_MEASURES_LTV_BONUS_PCT}% of the home's value); with NHG the price limit rises to ${euro(NHG_KOSTENGRENS_WITH_ENERGY_MEASURES)}. Confirm the exact amount with your advisor.`;
  return {
    financeable,
    ltvBonusPct: ENERGY_MEASURES_LTV_BONUS_PCT,
    nhgKostengrensWithMeasures: NHG_KOSTENGRENS_WITH_ENERGY_MEASURES,
    note,
  };
}

// ── Rough monthly cost + hypotheekrenteaftrek ────────────────────────────────

/** Standard 30-year annuity: fixed monthly payment for a given principal. */
function annuityMonthlyPayment(loan: number, ratePct: number): number {
  const i = ratePct / 100 / 12;
  if (i <= 0) return loan / ANNUITY_MONTHS;
  return (loan * i) / (1 - Math.pow(1 + i, -ANNUITY_MONTHS));
}

/**
 * Average monthly interest paid across the first year of the annuity. Interest
 * is highest at the start and declines as the loan is repaid, so year one is
 * the biggest-deduction period — a fair, slightly generous rough basis.
 */
function firstYearAvgMonthlyInterest(
  loan: number,
  ratePct: number,
  monthlyPayment: number,
): number {
  const i = ratePct / 100 / 12;
  if (i <= 0) return 0;
  const months = Math.min(12, ANNUITY_MONTHS);
  let balance = loan;
  let interestSum = 0;
  for (let m = 0; m < months; m++) {
    const interest = balance * i;
    interestSum += interest;
    balance -= monthlyPayment - interest; // principal portion of the payment
  }
  return interestSum / months;
}

/**
 * Rough monthly outlay for THIS home: the gross annuity payment and the slice
 * hypotheekrenteaftrek gives back each month. Assumes the full asking price is
 * financed (100% LTV — the Dutch norm; own money covers the kosten koper) as a
 * 30-year annuity at the assumed rate. The deductible interest is netted
 * against the eigenwoningforfait before the max aftrektarief is applied. A
 * first-year indication — the benefit shrinks as the loan is paid down.
 */
function computeMonthlyCost(
  price: number | null,
  ratePct: number,
): FinanceMonthlyCost {
  if (price === null) {
    return {
      determined: false,
      loan: null,
      grossMonthly: null,
      firstYearInterestMonthly: null,
      eigenwoningforfaitMonthly: null,
      deductionRatePct: MORTGAGE_INTEREST_DEDUCTION_MAX_PCT,
      eigenwoningforfaitPct: EIGENWONINGFORFAIT_PCT,
      taxBackMonthly: null,
      netMonthly: null,
      note: "Asking price unknown — the monthly mortgage cost couldn't be estimated.",
    };
  }

  const loan = price;
  const grossMonthly = annuityMonthlyPayment(loan, ratePct);
  const interestMonthly = firstYearAvgMonthlyInterest(loan, ratePct, grossMonthly);
  const forfaitMonthly = (loan * (EIGENWONINGFORFAIT_PCT / 100)) / 12;
  // The forfait is added to taxable income, so it cancels part of the interest
  // before the deduction. Never negative for a normal mortgage.
  const deductibleMonthly = Math.max(0, interestMonthly - forfaitMonthly);
  const taxBackMonthly =
    (deductibleMonthly * MORTGAGE_INTEREST_DEDUCTION_MAX_PCT) / 100;

  // Round the tax back from the accurate unrounded chain, but derive the net
  // from the rounded gross and tax back so the three displayed figures add up
  // (gross − tax back = net exactly, no €1 drift on screen).
  const grossRounded = Math.round(grossMonthly);
  const taxBackRounded = Math.round(taxBackMonthly);

  return {
    determined: true,
    loan: Math.round(loan),
    grossMonthly: grossRounded,
    firstYearInterestMonthly: Math.round(interestMonthly),
    eigenwoningforfaitMonthly: Math.round(forfaitMonthly),
    deductionRatePct: MORTGAGE_INTEREST_DEDUCTION_MAX_PCT,
    eigenwoningforfaitPct: EIGENWONINGFORFAIT_PCT,
    taxBackMonthly: taxBackRounded,
    netMonthly: grossRounded - taxBackRounded,
    note: `Assumes you finance the full ${euro(loan)} as a 30-year annuity at ${ratePct}%. About ${euro(taxBackRounded)}/mo comes back through hypotheekrenteaftrek in year one (interest netted against the eigenwoningforfait, deducted at the ${MORTGAGE_INTEREST_DEDUCTION_MAX_PCT}% max rate); the benefit shrinks as you pay the loan down. An indication, not advice.`,
  };
}

// ── The assessment ───────────────────────────────────────────────────────────

/**
 * Run the full deterministic affordability assessment. Returns null when
 * neither income is set (the finance task is skipped entirely). One income
 * alone is a valid single-earner calculation.
 */
export function assessFinance(input: FinanceInput): FinanceAssessment | null {
  if (input.income1 === null && input.income2 === null) return null;
  const scanDate = input.scanDate ?? new Date();

  // 1-4. Toetsinkomen (second income counts 100% since 2023; no debts modelled)
  //      → financieringslastpercentage → 30-year annuity.
  const toetsinkomen = (input.income1 ?? 0) + (input.income2 ?? 0);
  const singleEarner = input.income1 === null || input.income2 === null;
  const { flpPct, clamped } = lookupFlp(toetsinkomen, input.interestRatePct);
  const monthlyLoad = (toetsinkomen * (flpPct / 100)) / 12;
  const baseMaxMortgage = Math.floor(
    annuityMaxMortgage(monthlyLoad, input.interestRatePct),
  );

  // 5. Energy-label adjustment — label unknown/unrecognised → no adjustment.
  const labelKey = input.energyLabel
    ? input.energyLabel.toUpperCase().replace(/\s+/g, "")
    : null;
  const labelExtra =
    labelKey !== null ? ENERGY_LABEL_EXTRA_BORROWING[labelKey] : undefined;
  const energyLabelApplied = labelExtra !== undefined ? labelKey : null;
  const energyLabelAdjustment = labelExtra ?? 0;
  const maxMortgage = baseMaxMortgage + energyLabelAdjustment;

  const borrowing: FinanceBorrowing = {
    toetsinkomen,
    singleEarner,
    flpPct: Math.round(flpPct * 1000) / 1000,
    clampedToTable: clamped,
    baseMaxMortgage,
    energyLabelAdjustment,
    energyLabelApplied,
    maxMortgage,
  };

  // Per-property checks. Starters first — it decides the transfer-tax line.
  const birthdates = [input.birthdate1, input.birthdate2].filter(
    (b): b is string => b !== null,
  );
  const starters = checkStarters(input.price, birthdates, scanDate);
  const nhg = checkNhg(input.price, maxMortgage);
  const energyMeasures = checkEnergyMeasures(input.price);
  const monthlyCost = computeMonthlyCost(input.price, input.interestRatePct);

  // 6-7. Itemised buyer-cost estimate, own money required and total budget.
  let fit: FinanceFit;
  if (input.price === null) {
    fit = {
      determined: false,
      buyerCosts: [],
      buyerCostsTotal: null,
      ownMoneyRequired: null,
      withinSavingsCeiling: null,
      totalBudget: null,
      overbidRoom: null,
      note: "Asking price unknown — affordability could not be determined.",
    };
  } else {
    const buyerCosts: FinanceCostItem[] = [];
    // Transfer tax applies unless the vrijstelling is ESTABLISHED — an
    // undetermined exemption is costed conservatively.
    if (starters.eligible !== true) {
      buyerCosts.push({
        label: `Overdrachtsbelasting (${TRANSFER_TAX_PCT}%)`,
        amount: Math.round((input.price * TRANSFER_TAX_PCT) / 100),
      });
    }
    buyerCosts.push(
      { label: "Notary (estimate)", amount: BUYER_COST_ESTIMATE_NOTARY },
      { label: "Valuation (estimate)", amount: BUYER_COST_ESTIMATE_VALUATION },
      { label: "Mortgage advice (estimate)", amount: BUYER_COST_ESTIMATE_ADVICE },
    );
    if (nhg.eligible === true && nhg.premiumAmount !== null) {
      buyerCosts.push({
        label: `NHG premium (${NHG_PREMIUM_PCT}%)`,
        amount: nhg.premiumAmount,
      });
    }
    const buyerCostsTotal = buyerCosts.reduce((sum, c) => sum + c.amount, 0);

    // Buyer costs are never financeable, and the mortgage covers at most 100%
    // of the property value — so this is the honest minimum cash need.
    const ownMoneyRequired =
      buyerCostsTotal + Math.max(0, input.price - maxMortgage);
    const withinSavingsCeiling =
      input.savings === null ? null : ownMoneyRequired <= input.savings;
    const totalBudget = maxMortgage + (input.savings ?? 0) - buyerCostsTotal;
    const overbidRoom = totalBudget - input.price;

    const ceilingPart =
      input.savings === null
        ? "no own-money ceiling set in Settings"
        : withinSavingsCeiling
          ? `within your ${euro(input.savings)} ceiling`
          : `OVER your ${euro(input.savings)} ceiling`;
    fit = {
      determined: true,
      buyerCosts,
      buyerCostsTotal,
      ownMoneyRequired,
      withinSavingsCeiling,
      totalBudget,
      overbidRoom,
      note: `Needs ${euro(ownMoneyRequired)} own money at the asking price (buyer costs are always cash) — ${ceilingPart}.`,
    };
  }

  return {
    normsYear: 2026,
    interestRatePct: input.interestRatePct,
    borrowing,
    fit,
    nhg,
    starters,
    energyMeasures,
    monthlyCost,
  };
}
