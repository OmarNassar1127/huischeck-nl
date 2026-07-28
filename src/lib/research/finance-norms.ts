// Year-stamped constants for the deterministic finance engine. Every value is
// transcribed from an official (or clearly cited) source — never guessed.
// When the 2027 norms land, this file is the only thing that needs updating.

export const FINANCE_NORMS_YEAR = 2026 as const;

// ── NHG (Nationale Hypotheek Garantie) ───────────────────────────────────────
// Source: https://nhg.nl/nhg-actueel/nhg-grens-in-2026-vastgesteld-op-470000/
// (retrieved 2026-06-12): "NHG-grens in 2026 vastgesteld op € 470.000";
// "Met Energie Besparende Voorzieningen wordt de NHG-grens € 498.200";
// "De borgtochtprovisie blijft in 2026 0,4% van het geleende bedrag".
export const NHG_KOSTENGRENS = 470_000;
/** With co-financed energy measures the NHG kostengrens rises to this. */
export const NHG_KOSTENGRENS_WITH_ENERGY_MEASURES = 498_200;
/** One-off borgtochtprovisie, % of the loan. */
export const NHG_PREMIUM_PCT = 0.4;

// ── Financing energy-saving measures (verduurzaming) ─────────────────────────
// Distinct from ENERGY_LABEL_EXTRA_BORROWING below (which raises the max
// mortgage when buying a home with a GOOD label). This is the separate rule
// that lets you borrow extra, earmarked, to PAY FOR energiebesparende
// voorzieningen: up to 106% of the home's value — i.e. 6 percentage points
// above the normal 100% loan-to-value cap.
// Sources (retrieved 2026-06-28, the 106% rule confirmed on each):
//  - Milieu Centraal, "Extra hypotheekruimte voor energiebesparing":
//    https://www.milieucentraal.nl/energie-besparen/energiesubsidies-en-leningen/extra-hypotheekruimte-voor-energiebesparing/
//  - Univé, "Regels voor extra hypotheek en verduurzamen in 2026":
//    https://www.unive.nl/hypotheek/verbouwen-en-verduurzamen/regels-extra-hypotheek-verduurzaming-2026
//  - De Hypotheker, "Energiebesparende maatregelen 2026":
//    https://www.hypotheker.nl/en/glossary/sustainable-living/energy-saving-measures/
// The exact amount the INCOME side allows varies by lender/advisor; the
// 6%-of-value ceiling is the clean rule. Always an INDICATION to confirm.
export const ENERGY_MEASURES_LTV_BONUS_PCT = 6;

// ── Overdrachtsbelasting & startersvrijstelling ──────────────────────────────
// Sources (retrieved 2026-06-12):
// https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/woning/overdrachtsbelasting/startersvrijstelling/startersvrijstelling
// https://www.rijksoverheid.nl/onderwerpen/huis-kopen/vraag-en-antwoord/vrijstelling-overdrachtsbelasting
// 2026 woningwaardegrens €555,000 (up from €525,000 in 2025); the buyer must be
// 18–34 (under 35) at the moment of transfer; otherwise 2% applies to a home
// bought as hoofdverblijf.
export const STARTERS_WONINGWAARDEGRENS = 555_000;
export const TRANSFER_TAX_PCT = 2;
/** A buyer must still be UNDER this age on the transfer date. */
export const STARTERS_MAX_AGE = 35;

// ── Financieringslastpercentages 2026 ────────────────────────────────────────
// Source: Wijzigingsregeling hypothecair krediet 2026, Staatscourant 2025,
// 36471 — https://zoek.officielebekendmakingen.nl/stcrt-2025-36471.html
// (retrieved 2026-06-12), Bijlage 1, "Tabel 1. Financieringslastpercentages
// voor consumenten die de AOW-leeftijd nog niet hebben bereikt". The same
// regeling is consolidated at https://wetten.overheid.nl/BWBR0032503/2026-01-01
// and underpinned by the "F25 Advies hypotheeknormen 2026" (Nibud) at
// https://zoek.officielebekendmakingen.nl/blg-1221422.pdf.
//
// This is a CONDENSED transcription: anchor rows every €5,000 of the official
// per-€1,000 table (€30,000–€125,000 — the full official range; the flat
// 35k–55k plateau is genuinely in the source), and the six toetsrente columns
// 2,501–3,000 / 3,001–3,500 / 3,501–4,000 / 4,001–4,500 / 4,501–5,000 /
// 5,001–5,500 %. Incomes between anchors are linearly interpolated (the
// official table moves in ≤0.1pp steps per €1,000, so the error is ≪0.1pp);
// values outside the transcribed range are clamped and flagged.
export const FLP_RATE_MIN_PCT = 2.501;
/** Inclusive upper bound of each transcribed toetsrente column, in %. */
export const FLP_RATE_COLUMN_MAX_PCT = [3.0, 3.5, 4.0, 4.5, 5.0, 5.5] as const;

type FlpRow = {
  income: number;
  /** One financieringslastpercentage per column in FLP_RATE_COLUMN_MAX_PCT. */
  pct: readonly [number, number, number, number, number, number];
};

export const FLP_TABLE: readonly FlpRow[] = [
  { income: 30_000, pct: [18.4, 19.3, 20.1, 20.9, 21.6, 22.2] },
  { income: 35_000, pct: [20.6, 21.6, 22.6, 23.6, 24.6, 25.5] },
  { income: 40_000, pct: [20.6, 21.6, 22.6, 23.6, 24.6, 25.5] },
  { income: 45_000, pct: [20.6, 21.6, 22.6, 23.6, 24.6, 25.5] },
  { income: 50_000, pct: [20.6, 21.6, 22.6, 23.6, 24.6, 25.5] },
  { income: 55_000, pct: [20.6, 21.6, 22.6, 23.6, 24.6, 25.5] },
  { income: 60_000, pct: [20.7, 21.6, 22.6, 23.6, 24.6, 25.5] },
  { income: 65_000, pct: [21.0, 22.0, 22.9, 23.8, 24.7, 25.5] },
  { income: 70_000, pct: [21.7, 22.7, 23.6, 24.5, 25.3, 26.2] },
  { income: 75_000, pct: [22.6, 23.7, 24.6, 25.6, 26.4, 27.3] },
  { income: 80_000, pct: [23.2, 24.3, 25.3, 26.3, 27.2, 28.1] },
  { income: 85_000, pct: [23.5, 24.5, 25.5, 26.5, 27.4, 28.3] },
  { income: 90_000, pct: [23.7, 24.7, 25.7, 26.7, 27.6, 28.5] },
  { income: 95_000, pct: [23.9, 25.0, 25.9, 26.9, 27.8, 28.7] },
  { income: 100_000, pct: [24.2, 25.2, 26.1, 27.1, 28.0, 28.9] },
  { income: 105_000, pct: [24.5, 25.5, 26.5, 27.3, 28.2, 29.1] },
  { income: 110_000, pct: [24.8, 25.8, 26.7, 27.7, 28.5, 29.3] },
  { income: 115_000, pct: [25.0, 26.0, 26.9, 27.9, 28.7, 29.5] },
  { income: 120_000, pct: [25.2, 26.2, 27.2, 28.1, 28.9, 29.8] },
  { income: 125_000, pct: [25.5, 26.5, 27.4, 28.3, 29.2, 30.0] },
];

/** Mortgage term assumed by the regeling's annuity formula: 30 years. */
export const ANNUITY_MONTHS = 360;

// ── Energy-label borrowing adjustment 2026 ───────────────────────────────────
// Source: https://www.volkshuisvestingnederland.nl/onderwerpen/huren-en-wonen/tijdelijke-regeling-hypothecair-krediet/maximale-hypotheek-op-basis-van-energielabel
// (retrieved 2026-06-12) — extra borrowing for the PURCHASE of a home with the
// given label, per 1 January 2026: E/F/G €0 · C/D €5,000 · A/B €10,000 ·
// A+/A++ €20,000 · A+++ €25,000 · A++++ €30,000 (€40,000 only with a ≥10-year
// energieprestatiegarantie, which a listing can't establish — so the plain
// A++++ amount is used). The same page lists separate amounts for financing
// energy-saving measures; those are not modelled here.
export const ENERGY_LABEL_EXTRA_BORROWING: Record<string, number> = {
  "A++++": 30_000,
  "A+++": 25_000,
  "A++": 20_000,
  "A+": 20_000,
  A: 10_000,
  B: 10_000,
  C: 5_000,
  D: 5_000,
  E: 0,
  F: 0,
  G: 0,
};

// ── Buyer one-off costs (ESTIMATE) ───────────────────────────────────────────
// These are conservative itemised ESTIMATES of typical 2026 kosten koper, not
// regulated amounts — actual quotes vary. Bands per the kosten-koper guides at
// https://www.hypotheker.nl/en/glossary/buying-a-house/cost-of-buying-a-house-in-the-netherlands/
// and https://www.nn.nl/Inspiratie/Berekenen-kosten-koper.htm (retrieved
// 2026-06-12): notary (leverings- + hypotheekakte) ~€800–1,500, taxatie
// ~€400–900, hypotheekadvies/bemiddeling ~€2,000–3,000.
export const BUYER_COST_ESTIMATE_NOTARY = 1_500;
export const BUYER_COST_ESTIMATE_VALUATION = 650;
export const BUYER_COST_ESTIMATE_ADVICE = 2_500;

// ── Eigen woning box-1 tax: hypotheekrenteaftrek & eigenwoningforfait ─────────
// Used ONLY by the rough monthly-cost estimate (research/finance.ts →
// computeMonthlyCost). Not part of the borrowing-capacity maths above.
//
// Maximaal aftrektarief eigen woning (tariefsaanpassing): the top rate at which
// mortgage interest and other deductible eigen-woning costs may be deducted.
// Source: Belastingdienst, "Minder aftrek voor uw eigen woning als u een hoog
// inkomen hebt" — https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/tariefsaanpassing-eigen-woning
// (retrieved 2026-07-01): 2026 = 37,56% (2025 was 37,48%). The cap only bites in
// the top box-1 bracket; incomes in the lower brackets deduct at their own
// (similar) marginal rate — so applying this rate is a close upper-bound
// approximation for a rough estimate.
export const MORTGAGE_INTEREST_DEDUCTION_MAX_PCT = 37.56;

// Eigenwoningforfait: a percentage of the WOZ value added to box-1 income,
// which nets OFF the deductible interest. For a home with a WOZ value between
// €75.000 and €1.340.000 it is 0,35% in 2026 (unchanged from 2025).
// Source: Fiscaal Rendement, "Percentage eigenwoningforfait blijft 0,35% in
// 2026" — https://www.rendement.nl/hypotheek-en-eigen-woning/nieuws/percentage-eigenwoningforfait-blijft-035-in-2026.html
// (retrieved 2026-07-01); band confirmed on belastingdienst.nl. The estimate
// uses the asking price as a proxy for the WOZ value (an indication).
export const EIGENWONINGFORFAIT_PCT = 0.35;
