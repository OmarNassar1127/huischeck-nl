// Shared domain types for huischeck. No `any` anywhere in the codebase.

export type TravelMode = "DRIVE" | "TRANSIT" | "BICYCLE";

export const TRAVEL_MODES: readonly TravelMode[] = ["DRIVE", "TRANSIT", "BICYCLE"];

export type OwnershipType = "freehold" | "leasehold" | "unknown";

/** Erfpacht (leasehold) situation. */
export type ErfpachtStatus =
  | "perpetual_bought_off" // eeuwigdurend afgekocht
  | "bought_off_until" // afgekocht tot een datum
  | "annual_canon" // jaarlijkse canon wordt betaald
  | "not_applicable" // eigen grond (freehold)
  | "unknown";

export type GateStatus = "pass" | "fail" | "unknown";

export type PropertyStatus = "researching" | "complete" | "error";

export type ProgressStep =
  | "queued"
  | "geocode"
  | "research"
  | "scoring"
  | "report"
  | "done";

export type Verdict = "Strong fit" | "Worth a viewing" | "Has dealbreakers";

/** Where you are with a property beyond the research state (the buying funnel). */
export type FunnelStatus =
  | "none"
  | "interested"
  | "viewing_planned"
  | "viewed"
  | "bid_placed"
  | "won"
  | "lost"
  | "withdrawn";

export const FUNNEL_STATUSES: readonly FunnelStatus[] = [
  "none",
  "interested",
  "viewing_planned",
  "viewed",
  "bid_placed",
  "won",
  "lost",
  "withdrawn",
];

export interface SourceRef {
  title: string;
  uri: string;
}

// ── Listing parsing ──────────────────────────────────────────────────────────

export interface ErfpachtParse {
  status: ErfpachtStatus;
  endDate: string | null; // ISO date or bare year, as found
  annualCanon: number | null; // EUR per year
  rawText: string | null; // the Eigendomssituatie snippet, verbatim
}

export interface ParsedListing {
  address: string | null;
  postcode: string | null;
  city: string | null;
  price: number | null;
  livingAreaM2: number | null;
  plotAreaM2: number | null;
  bedrooms: number | null;
  rooms: number | null;
  propertyType: string | null;
  energyLabel: string | null;
  buildYear: number | null;
  ownershipType: OwnershipType;
  erfpacht: ErfpachtParse;
  /** Field labels the model could not determine from the pasted text. */
  missing: string[];
  /** Free-text notes from the parser, e.g. ambiguity it noticed. */
  notes: string | null;
}

/** Fields the research pipeline cannot run without. */
export const REQUIRED_FIELDS = ["address"] as const;

// ── Commute ──────────────────────────────────────────────────────────────────

export interface CommuteWindow {
  minutes: number | null;
  distanceMeters: number | null;
  /** false = the Routes API returned no route for this pair. */
  reachable: boolean;
}

export interface CommuteResult {
  referenceLocationId: number;
  destinationName: string;
  destinationAddress: string;
  maxMinutes: number;
  /** Off-peak (~midday) car drive. */
  offPeak: CommuteWindow;
  /** On-peak (morning rush hour) car drive — the gate is decided on this. */
  onPeak: CommuteWindow;
  /** null = the rush-hour drive could not be determined (don't fake a PASS). */
  gatePass: boolean | null;
}

// ── Erfpacht assessment ──────────────────────────────────────────────────────

export type RiskFlag = "none" | "info" | "warning" | "high";

export interface ErfpachtAssessment {
  ownershipType: OwnershipType;
  status: ErfpachtStatus;
  endDate: string | null;
  yearsRemaining: number | null;
  annualCanon: number | null;
  verdict: string; // plain-language judgement
  riskFlag: RiskFlag;
  amsterdamCrossCheck: string | null;
  sources: SourceRef[];
}

// ── Neighbourhood ────────────────────────────────────────────────────────────

export interface NeighbourhoodResearch {
  /** false = research could not be completed (distinct from "found nothing bad"). */
  available: boolean;
  buurt: string | null;
  safetyRating: number | null; // 1..5, 5 = safest
  livabilityRating: number | null; // 1..5, 5 = best
  summary: string;
  safetyNote: string;
  profile: string;
  sources: SourceRef[];
  error: string | null;
}

// ── Amenities ────────────────────────────────────────────────────────────────

export type AmenityCategory =
  | "supermarket"
  | "transit_station"
  | "school"
  | "daycare";

/** Transit sub-type — only set for `transit_station` amenities. */
export type AmenityKind = "train" | "metro" | "tram" | "bus";

export interface AmenityResult {
  category: AmenityCategory;
  /** Transit sub-type; null for supermarkets and pre-migration rows. */
  kind: AmenityKind | null;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  distanceMeters: number | null;
  walkMinutes: number | null;
  bikeMinutes: number | null;
  rank: number; // 0 = nearest
}

// ── Scoring ──────────────────────────────────────────────────────────────────

export interface ScoreComponent {
  key: keyof ScoringWeights;
  label: string;
  score: number; // 0..100 sub-score
  weight: number; // weight applied
  weighted: number; // contribution to the overall score
  note: string; // short plain explanation
  determined: boolean; // false = scored as neutral because data was missing
}

export interface ScoreBreakdown {
  overall: number; // 0..100
  components: ScoreComponent[];
}

// ── Finance ──────────────────────────────────────────────────────────────────

/** One itemised buyer-cost line, e.g. "Overdrachtsbelasting (2%)" → 11 000. */
export interface FinanceCostItem {
  label: string;
  amount: number; // EUR, estimate
}

/** Income-based borrowing capacity per the wettelijke leennormen. */
export interface FinanceBorrowing {
  /** Combined gross annual income the table was entered with. */
  toetsinkomen: number;
  /** true = only one of the two incomes was set. */
  singleEarner: boolean;
  /** Financieringslastpercentage applied (e.g. 26.0 = 26.0%). */
  flpPct: number;
  /** Income or rate fell outside the transcribed table and was clamped. */
  clampedToTable: boolean;
  /** 30-year annuity max before any energy-label adjustment, EUR. */
  baseMaxMortgage: number;
  /** Extra borrowing for the energy label, EUR (0 when none applies). */
  energyLabelAdjustment: number;
  /** Label the adjustment was based on; null = unknown → no adjustment. */
  energyLabelApplied: string | null;
  maxMortgage: number; // base + adjustment, EUR
}

/** Affordability at the asking price. Undetermined when the price is unknown. */
export interface FinanceFit {
  determined: boolean;
  buyerCosts: FinanceCostItem[]; // itemised ESTIMATE — never financeable
  buyerCostsTotal: number | null;
  /** buyer costs + max(0, price − max mortgage). The honest minimum cash need. */
  ownMoneyRequired: number | null;
  /** null = no willing-to-contribute ceiling set in Settings. */
  withinSavingsCeiling: boolean | null;
  /** max mortgage + savings − buyer costs, EUR. */
  totalBudget: number | null;
  /** totalBudget − asking price; negative = over budget. */
  overbidRoom: number | null;
  note: string;
}

export interface FinanceNhgCheck {
  determined: boolean;
  eligible: boolean | null; // asking price ≤ kostengrens
  kostengrens: number;
  premiumPct: number; // one-off borgtochtprovisie, % of the loan
  premiumAmount: number | null; // EUR, when eligible
  note: string;
}

export interface FinanceStartersCheck {
  determined: boolean;
  eligible: boolean | null;
  priceWithinLimit: boolean | null;
  /** Every stored birthdate is under 35 on the scan date; null = none stored. */
  allUnder35: boolean | null;
  woningwaardegrens: number;
  /** Transfer tax saved when eligible: 2% × price. */
  savingAmount: number | null;
  /** Warning when a buyer turns 35 within 6 months of the scan date. */
  turns35Warning: string | null;
  note: string;
}

/**
 * Extra borrowing capacity to PAY FOR energy-saving work (verduurzaming) on
 * top of the normal mortgage — distinct from the energy-LABEL adjustment in
 * FinanceBorrowing. You may borrow up to 106% of the home's value for
 * energiebesparende voorzieningen (an extra 6 percentage points). Always an
 * indication to confirm with the advisor.
 */
export interface FinanceEnergyMeasures {
  /** ~6% of the asking price (proxy for value); null when the price is unknown. */
  financeable: number | null;
  /** The extra loan-to-value points allowed for energy measures (6). */
  ltvBonusPct: number;
  /** NHG kostengrens when co-financing energy measures (€498.200). */
  nhgKostengrensWithMeasures: number;
  /** Plain-language note, always flagged as an indication. */
  note: string;
}

/**
 * Rough monthly-cost estimate: the gross monthly mortgage payment and the slice
 * the Belastingdienst gives back each month through hypotheekrenteaftrek.
 * Undetermined when the asking price is unknown. A FIRST-YEAR estimate — the
 * tax benefit shrinks as the loan is paid down. Assumes the full asking price
 * is financed as a 30-year annuity at the assumed rate. An indication, not
 * advice.
 */
export interface FinanceMonthlyCost {
  determined: boolean;
  /** Loan assumed for the estimate: the full asking price (100% financing), EUR. */
  loan: number | null;
  /** Gross monthly annuity payment — interest + repayment, EUR. */
  grossMonthly: number | null;
  /** Average monthly mortgage interest across the FIRST year, EUR. */
  firstYearInterestMonthly: number | null;
  /** Monthly eigenwoningforfait netted off the interest before deduction, EUR. */
  eigenwoningforfaitMonthly: number | null;
  /** Deduction rate applied — maximaal aftrektarief eigen woning, %. */
  deductionRatePct: number;
  /** Eigenwoningforfait rate applied, %. */
  eigenwoningforfaitPct: number;
  /** Tax back per month via hypotheekrenteaftrek in year one (net of forfait), EUR. */
  taxBackMonthly: number | null;
  /** grossMonthly − taxBackMonthly: what it really costs per month in year one, EUR. */
  netMonthly: number | null;
  note: string;
}

/** Deterministic affordability assessment — wettelijke leennormen, not advice. */
export interface FinanceAssessment {
  normsYear: 2026;
  /** Assumed mortgage rate (%) the assessment used as toetsrente. */
  interestRatePct: number;
  borrowing: FinanceBorrowing;
  fit: FinanceFit;
  nhg: FinanceNhgCheck;
  starters: FinanceStartersCheck;
  /**
   * Extra capacity to finance energy-saving work on top of the mortgage.
   * Absent on reports generated before this feature — read it as undefined.
   */
  energyMeasures: FinanceEnergyMeasures;
  /**
   * Rough monthly cost + monthly hypotheekrenteaftrek. Absent on reports
   * generated before this feature — read it defensively as undefined.
   */
  monthlyCost: FinanceMonthlyCost;
}

/**
 * Grounded Gemini lookup of the gemeente's SVn starterslening. Always an
 * indication to confirm with the gemeente — never asserted as fact.
 */
export interface StartersleningCheck {
  /** Does the gemeente currently offer an SVn starterslening? */
  available: "yes" | "no" | "unknown";
  /** Scheme's max purchase price (€), when the scheme states one. */
  maxPurchasePrice: number | null;
  /** Scheme's max loan amount (€), when the scheme states one. */
  maxLoan: number | null;
  conditionsSummary: string | null;
  /** Asking price vs the scheme's conditions; null = couldn't compare. */
  priceFitsConditions: boolean | null;
  /**
   * Does THIS household likely qualify, accounting for the residency
   * requirement (and any obvious price/condition mismatch)? "unknown" when no
   * residence is set. Old reports lack this field — read it as "unknown".
   */
  youLikelyQualify: "yes" | "no" | "unknown";
  /** One or two plain-English sentences explaining the qualify verdict. */
  qualifyReason: string | null;
  sources: SourceRef[];
  /** Set when the lookup FAILED — distinct from a clean "unknown" finding. */
  error: string | null;
}

/**
 * The finance block stored on a report: the deterministic assessment plus
 * the municipality-dependent starterslening lookup.
 */
export interface FinanceBlock {
  /** false = no income set in Settings — nothing was computed or looked up. */
  configured: boolean;
  /** Deterministic wettelijke-leennormen assessment; null when not configured. */
  assessment: FinanceAssessment | null;
  /** SVn starterslening lookup; null when not configured. */
  starterslening: StartersleningCheck | null;
  /** Set when the finance task itself failed (the property still completes). */
  error: string | null;
}

// ── Condition & renovation ───────────────────────────────────────────────────

/** Renovation intensity the read settles on. Drives the cost band in code. */
export type RenovationLevel =
  | "move_in_ready" // instapklaar — no work needed
  | "cosmetic" // opfrisbeurt — paint, floors, minor finishing
  | "modernise" // gedeeltelijk — dated kitchen/bath, some installations
  | "major" // volledig — full renovation, most rooms + installations
  | "structural"; // fundering/casco — structural work implicated

/** Discrete renovation items the read can flag; each maps to a cost line in code. */
export type RenovationItem =
  | "kitchen" // nieuwe keuken
  | "bathroom" // nieuwe badkamer
  | "insulation" // isolatie / verduurzaming (energielabel upgrade)
  | "roof" // dakvervanging
  | "electrics"; // elektra vernieuwen

export const RENOVATION_LEVELS: readonly RenovationLevel[] = [
  "move_in_ready",
  "cosmetic",
  "modernise",
  "major",
  "structural",
];

export const RENOVATION_ITEMS: readonly RenovationItem[] = [
  "kitchen",
  "bathroom",
  "insulation",
  "roof",
  "electrics",
];

/**
 * Deterministic renovation cost estimate (euros from code, never the LLM).
 * Undetermined when the level or living m² is unknown — no fake number then.
 */
export interface RenovationEstimate {
  determined: boolean;
  level: RenovationLevel | null;
  /** Living m² the per-m² band was applied to; null = unknown. */
  livingM2: number | null;
  /** Low end of the estimate, EUR; null when undetermined. */
  low: number | null;
  /** High end of the estimate, EUR; null when undetermined. */
  high: number | null;
  /** Human-readable cost lines that make up the range (per-m² band + items). */
  basis: string[];
  note: string;
}

/** Whether a kept item stays, is offered for overname, or the seller takes it. */
export type KeepDisposition = "stays" | "overname" | "sellerTakes";

/** One indicative line from the listing about what is / isn't included. */
export interface KeepItem {
  name: string;
  disposition: KeepDisposition;
  /** true = solar panels that appear to be LEASED, not owned — a money flag. */
  leasedSolar?: boolean;
}

/** One thing in the description worth pausing on. The phrase is QUOTED, never invented. */
export interface RedFlag {
  severity: "low" | "medium" | "high";
  /** The exact wording from the listing that triggered the flag. */
  phrase: string;
  /** Plain-language explanation of why it matters. */
  concern: string;
  /** What the buyer should check / ask to clear or confirm it. */
  verify: string;
}

/** The renovation read: level + signals + which item costs apply + the € range. */
export interface ConditionRenovation {
  level: RenovationLevel;
  /** The signals behind the level (dated kitchen seen in photos, label F, etc.). */
  drivers: string[];
  /**
   * Discrete works the read flagged (kitchen, insulation, …). Surfaced so the
   * panel can spot insulation/verduurzaming. Absent on reports from before
   * this field — read it as an empty list.
   */
  items: RenovationItem[];
  /** Inputs the read actually used. */
  basedOn: "text" | "text+photos";
  /** Deterministic cost range, attached in code from estimateRenovation(). */
  estimate: RenovationEstimate;
}

/**
 * Per-property condition read: what you can keep, a renovation-cost estimate and
 * a red-flag list. Informational only — never feeds the score. `available:false`
 * is a FAILED read ("couldn't determine"), distinct from a clean result that
 * simply has an empty redFlags list.
 */
export interface ConditionAssessment {
  /** false = the read failed; the panel shows "couldn't read condition, re-run". */
  available: boolean;
  /**
   * Indicative list of included / overname / seller-takes items. The
   * authoritative source is the Lijst van zaken, which we don't have.
   */
  keepList: KeepItem[];
  renovation: ConditionRenovation | null;
  /** Empty list = nothing flagged (a clean read), not a failure. */
  redFlags: RedFlag[];
  /** Photos actually fed to the model. 0 = text-only read. */
  photosConsidered: number;
  /** Set when the read FAILED — distinct from a clean empty result. */
  error: string | null;
}

// ── Listing meta / Populariteit ───────────────────────────────────────────────

/**
 * Funda's "Populariteit" block — when the listing went live and how much
 * attention it has drawn. Convenience/context only, read deterministically from
 * the whitelisted preview-crawler page: NOT grounded listing facts, and never
 * scored (informational, like the condition/finance blocks).
 */
export interface ListingMeta {
  /** ISO YYYY-MM-DD the listing was placed on Funda ("Aangeboden sinds"), or null. */
  listedDate: string | null;
  /** Funda "Bekeken" count at research time (a snapshot), or null. */
  views: number | null;
  /** Funda "Bewaard" count at research time (a snapshot), or null. */
  saved: number | null;
}

// ── Report ───────────────────────────────────────────────────────────────────

export interface PropertyReport {
  verdict: Verdict;
  verdictLine: string; // the one-liner the report leads with
  gateSummary: string;
  sections: {
    facts: string;
    commute: string;
    erfpacht: string;
    neighbourhood: string;
    amenities: string;
    score: string;
  };
  bottomLine: string;
  scoreBreakdown: ScoreBreakdown;
  erfpacht: ErfpachtAssessment;
  neighbourhood: NeighbourhoodResearch;
  /** Affordability — absent on reports generated before the finance feature. */
  finance?: FinanceBlock;
  /** Condition & renovation read — absent on reports from before this feature. */
  condition?: ConditionAssessment;
  /**
   * Validated Funda gallery photo URLs for the hero carousel. Absent on reports
   * generated before this feature — the hero then falls back to `imagePath`.
   */
  gallery?: string[];
  /**
   * Funda "Populariteit" — listed date + views + saved, read at research time.
   * Informational only (never scored). Absent on reports generated before this
   * feature — read it defensively as undefined.
   */
  listingMeta?: ListingMeta;
  sources: SourceRef[];
  generatedAt: string; // ISO timestamp
}

// ── Settings ─────────────────────────────────────────────────────────────────

export interface ScoringWeights {
  commute: number;
  safety: number;
  amenity: number;
  energy: number;
  erfpacht: number;
  price: number;
}

export interface AppSettings {
  gateDefaultMinutes: number;
  erfpachtWarnYears: number;
  budgetMax: number | null; // EUR; null = price scored neutral
  weights: ScoringWeights;
  /** Free-text buyer profile — feeds the neighbourhood safety research. */
  householdContext: string;
  financeIncome1: number | null; // gross EUR/yr; null = not set
  financeIncome2: number | null; // gross EUR/yr; null = not set
  financeBirthdate1: string | null; // ISO YYYY-MM-DD; for the under-35 check
  financeBirthdate2: string | null; // ISO YYYY-MM-DD
  /** Where buyer 1 lives now + how long — for the starterslening residency check. */
  financeResidence1: string | null;
  /** Where buyer 2 lives now + how long — for the starterslening residency check. */
  financeResidence2: string | null;
  /** Max own money they are WILLING to contribute (€) — a ceiling, not a target. */
  financeSavings: number | null;
  /** Assumed mortgage rate (%) used as toetsrente. */
  financeInterestRate: number;
}

export interface ReferenceLocation {
  id: number;
  slug: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  maxMinutes: number;
  preferredMode: TravelMode;
  sortOrder: number;
}

// ── Property records ─────────────────────────────────────────────────────────

export interface PropertyRecord {
  id: number;
  fundaUrl: string;
  listingText: string;
  address: string;
  postcode: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  price: number | null;
  livingAreaM2: number | null;
  plotAreaM2: number | null;
  bedrooms: number | null;
  rooms: number | null;
  propertyType: string | null;
  energyLabel: string | null;
  buildYear: number | null;
  ownershipType: OwnershipType;
  erfpachtStatus: ErfpachtStatus;
  erfpachtEndDate: string | null;
  erfpachtAnnualCanon: number | null;
  erfpachtRawText: string | null;
  imagePath: string | null;
  overallScore: number | null;
  gateStatus: GateStatus;
  verdict: Verdict | null;
  report: PropertyReport | null;
  status: PropertyStatus;
  progressStep: ProgressStep;
  errorMessage: string | null;
  funnelStatus: FunnelStatus;
  bidAmount: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyDetail extends PropertyRecord {
  commutes: CommuteResult[];
  amenities: AmenityResult[];
}

/** Compact shape used by the dashboard card grid. */
export interface PropertySummary {
  id: number;
  address: string;
  city: string | null;
  price: number | null;
  livingAreaM2: number | null;
  imagePath: string | null;
  overallScore: number | null;
  gateStatus: GateStatus;
  verdict: Verdict | null;
  status: PropertyStatus;
  progressStep: ProgressStep;
  funnelStatus: FunnelStatus;
  createdAt: string;
  updatedAt: string;
}
