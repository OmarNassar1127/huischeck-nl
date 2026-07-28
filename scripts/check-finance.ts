// Verification of the deterministic finance engine against the transcribed
// 2026 norms. Run with:  npx -y tsx scripts/check-finance.ts
// Exits non-zero on the first failed assertion.

import { assessFinance } from "../src/lib/research/finance";
import {
  ANNUITY_MONTHS,
  EIGENWONINGFORFAIT_PCT,
  ENERGY_MEASURES_LTV_BONUS_PCT,
  FLP_TABLE,
  MORTGAGE_INTEREST_DEDUCTION_MAX_PCT,
  NHG_KOSTENGRENS,
  NHG_KOSTENGRENS_WITH_ENERGY_MEASURES,
  STARTERS_WONINGWAARDEGRENS,
} from "../src/lib/research/finance-norms";

let failures = 0;

function check(name: string, cond: boolean, detail = ""): void {
  if (cond) {
    console.log(`  ok    ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures++;
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const SCAN_DATE = new Date("2026-06-12T10:00:00Z");

const baseInput = {
  income1: 60_000,
  income2: 40_000,
  birthdate1: "1998-10-16",
  birthdate2: "2002-04-17",
  savings: 30_000,
  interestRatePct: 4.0,
  price: null as number | null,
  energyLabel: null as string | null,
  scanDate: SCAN_DATE,
};

// ── 1. Base max mortgage: plausible band + independent recomputation ─────────
console.log("1. base max mortgage (€60,000 + €40,000 @ 4.0%, no label)");
{
  const a = assessFinance(baseInput);
  if (!a) throw new Error("assessFinance returned null with incomes set");
  const toetsinkomen = 60_000 + 40_000; // 100,000
  check(
    "toetsinkomen",
    a.borrowing.toetsinkomen === toetsinkomen,
    `${a.borrowing.toetsinkomen}`,
  );
  check("normsYear", a.normsYear === 2026);
  check("assumed rate echoed", a.interestRatePct === 4.0);
  check("no label adjustment", a.borrowing.energyLabelAdjustment === 0);
  check("not clamped", a.borrowing.clampedToTable === false);

  const ratio = a.borrowing.maxMortgage / toetsinkomen;
  check(
    "max mortgage in 4.0–4.7× toetsinkomen band",
    ratio >= 4.0 && ratio <= 4.7,
    `${a.borrowing.maxMortgage} (${ratio.toFixed(3)}×)`,
  );

  // Independent hand recomputation straight from the transcribed table:
  // 4.0% falls in the 3,501–4,000% column (index 2); interpolate the flp
  // between the €95,000 and €100,000 anchor rows, then apply the 30-year
  // annuity formula.
  const lo = FLP_TABLE.find((r) => r.income === 95_000);
  const hi = FLP_TABLE.find((r) => r.income === 100_000);
  if (!lo || !hi) throw new Error("expected anchor rows missing from FLP_TABLE");
  const t = (toetsinkomen - 95_000) / 5_000;
  const flp = lo.pct[2] + t * (hi.pct[2] - lo.pct[2]); // 25.9 → 26.1
  const monthly = (toetsinkomen * (flp / 100)) / 12;
  const i = 0.04 / 12;
  const expected = Math.floor(
    (monthly * (1 - Math.pow(1 + i, -ANNUITY_MONTHS))) / i,
  );
  check(
    "engine matches hand-computed annuity",
    a.borrowing.baseMaxMortgage === expected,
    `engine ${a.borrowing.baseMaxMortgage} vs hand ${expected} (flp ${flp.toFixed(4)}%)`,
  );
}

// ── 2. NHG boundary ──────────────────────────────────────────────────────────
console.log("2. NHG kostengrens boundary");
{
  const at = assessFinance({ ...baseInput, price: NHG_KOSTENGRENS });
  const over = assessFinance({ ...baseInput, price: NHG_KOSTENGRENS + 1 });
  check("€470,000 → eligible", at?.nhg.eligible === true);
  check("€470,001 → not eligible", over?.nhg.eligible === false);
  check("determined with a price", at?.nhg.determined === true);
}

// ── 3. Startersvrijstelling price boundary ───────────────────────────────────
console.log("3. startersvrijstelling woningwaardegrens boundary");
{
  const at = assessFinance({ ...baseInput, price: STARTERS_WONINGWAARDEGRENS });
  const over = assessFinance({
    ...baseInput,
    price: STARTERS_WONINGWAARDEGRENS + 1,
  });
  check("€555,000 → within limit", at?.starters.priceWithinLimit === true);
  check(
    "€555,000 → eligible (both under 35)",
    at?.starters.eligible === true,
  );
  check(
    "saving = 2% of price",
    at?.starters.savingAmount === Math.round(STARTERS_WONINGWAARDEGRENS * 0.02),
  );
  check("€555,001 → not eligible", over?.starters.eligible === false);
}

// ── 4. Under-35 at scan date + turns-35-within-6-months warning ──────────────
console.log("4. under-35 check (scan date 2026-06-12)");
{
  // 35th birthday exactly on the scan date → 35 today → fails.
  const exactly35 = assessFinance({
    ...baseInput,
    price: 400_000,
    birthdate1: "1991-06-12",
    birthdate2: null,
  });
  check("exactly 35 on scan date → fails", exactly35?.starters.eligible === false);

  // One day under 35 → passes (and turns 35 tomorrow → warning fires).
  const oneDayUnder = assessFinance({
    ...baseInput,
    price: 400_000,
    birthdate1: "1991-06-13",
    birthdate2: null,
  });
  check("one day under 35 → passes", oneDayUnder?.starters.eligible === true);
  check(
    "turns 35 within 6 months → warning fires",
    typeof oneDayUnder?.starters.turns35Warning === "string",
    oneDayUnder?.starters.turns35Warning ?? "(no warning)",
  );

  // 35th birthday more than 6 months out → no warning.
  const farOut = assessFinance({ ...baseInput, price: 400_000 });
  check(
    "young buyers → no warning",
    farOut?.starters.turns35Warning === null,
  );
}

// ── 5. Neither income set → null ─────────────────────────────────────────────
console.log("5. no incomes");
{
  const none = assessFinance({ ...baseInput, income1: null, income2: null });
  check("neither income set → null", none === null);
  const single = assessFinance({ ...baseInput, income2: null, price: 400_000 });
  check(
    "single earner still assessed",
    single !== null && single.borrowing.singleEarner === true,
  );
}

// ── 6. Verduurzaming financeable: 6% of price, null when price unknown ───────
console.log("6. energy-measures financeable (6% of value)");
{
  const price = 450_000;
  const at = assessFinance({ ...baseInput, price });
  const expected = Math.round((price * ENERGY_MEASURES_LTV_BONUS_PCT) / 100);
  check(
    "financeable = round(6% × price)",
    at?.energyMeasures.financeable === expected,
    `${at?.energyMeasures.financeable} (exp ${expected})`,
  );
  check("ltvBonusPct echoed", at?.energyMeasures.ltvBonusPct === ENERGY_MEASURES_LTV_BONUS_PCT);
  check(
    "NHG-with-measures kostengrens echoed",
    at?.energyMeasures.nhgKostengrensWithMeasures ===
      NHG_KOSTENGRENS_WITH_ENERGY_MEASURES,
  );

  const noPrice = assessFinance({ ...baseInput, price: null });
  check(
    "null price → financeable null",
    noPrice?.energyMeasures.financeable === null,
  );
}

// ── 7. Rough monthly cost + hypotheekrenteaftrek ─────────────────────────────
console.log("7. monthly cost + tax back (€450,000 @ 4.0%)");
{
  const price = 450_000;
  const a = assessFinance({ ...baseInput, price });
  const m = a?.monthlyCost;
  if (!m) throw new Error("monthlyCost missing from the assessment");

  check("determined", m.determined === true);
  check("loan = full asking price", m.loan === price, `${m.loan}`);

  // Independent recomputation of the 30-year annuity payment.
  const i = 4.0 / 100 / 12;
  const expectedGross = Math.round(
    (price * i) / (1 - Math.pow(1 + i, -ANNUITY_MONTHS)),
  );
  check(
    "gross monthly = annuity payment",
    m.grossMonthly === expectedGross,
    `${m.grossMonthly} (exp ${expectedGross})`,
  );

  // Year-1 average interest sits just under the first-month interest (loan×i).
  const firstMonthInterest = price * i; // 1500
  check(
    "first-year interest ≈ just under month-1 interest",
    m.firstYearInterestMonthly !== null &&
      m.firstYearInterestMonthly <= Math.round(firstMonthInterest) &&
      m.firstYearInterestMonthly >= Math.round(firstMonthInterest * 0.985),
    `${m.firstYearInterestMonthly} (month-1 ${Math.round(firstMonthInterest)})`,
  );

  const expectedForfait = Math.round(
    (price * (EIGENWONINGFORFAIT_PCT / 100)) / 12,
  );
  check(
    "eigenwoningforfait = round(0.35%/12 × price)",
    m.eigenwoningforfaitMonthly === expectedForfait,
    `${m.eigenwoningforfaitMonthly} (exp ${expectedForfait})`,
  );

  check(
    "deduction rate echoed",
    m.deductionRatePct === MORTGAGE_INTEREST_DEDUCTION_MAX_PCT,
  );
  check(
    "forfait rate echoed",
    m.eigenwoningforfaitPct === EIGENWONINGFORFAIT_PCT,
  );

  // Tax back = (interest − forfait) × max aftrektarief; self-consistent chain.
  const expectedTaxBack = Math.round(
    (Math.max(0, (m.firstYearInterestMonthly ?? 0) - (m.eigenwoningforfaitMonthly ?? 0)) *
      MORTGAGE_INTEREST_DEDUCTION_MAX_PCT) /
      100,
  );
  check(
    "tax back = round((interest − forfait) × rate)",
    m.taxBackMonthly !== null &&
      Math.abs(m.taxBackMonthly - expectedTaxBack) <= 1,
    `${m.taxBackMonthly} (exp ~${expectedTaxBack})`,
  );
  check(
    "net = gross − tax back",
    m.netMonthly === (m.grossMonthly ?? 0) - (m.taxBackMonthly ?? 0),
    `${m.netMonthly}`,
  );
  check(
    "net is below gross (a deduction happened)",
    m.netMonthly !== null &&
      m.grossMonthly !== null &&
      m.netMonthly < m.grossMonthly,
  );

  const noPrice = assessFinance({ ...baseInput, price: null });
  check(
    "null price → monthlyCost undetermined",
    noPrice?.monthlyCost.determined === false &&
      noPrice?.monthlyCost.grossMonthly === null,
  );
}

if (failures > 0) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nAll finance checks passed.");
