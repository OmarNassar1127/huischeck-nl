// Deterministic scoring. Hard gates and all score arithmetic live here in code —
// only narrative judgement is left to the LLM.

import type {
  AmenityResult,
  CommuteResult,
  ErfpachtAssessment,
  GateStatus,
  NeighbourhoodResearch,
  ScoreBreakdown,
  ScoreComponent,
  ScoringWeights,
  Verdict,
} from "@/lib/types";

const ENERGY_SCORES: Record<string, number> = {
  "A++++": 100,
  "A+++": 100,
  "A++": 97,
  "A+": 94,
  A: 90,
  B: 78,
  C: 64,
  D: 50,
  E: 36,
  F: 22,
  G: 8,
};

const COMPONENT_KEYS: readonly (keyof ScoringWeights)[] = [
  "commute",
  "safety",
  "amenity",
  "energy",
  "erfpacht",
  "price",
];

const COMPONENT_LABELS: Record<keyof ScoringWeights, string> = {
  commute: "Commute",
  safety: "Neighbourhood safety",
  amenity: "Amenity proximity",
  energy: "Energy label",
  erfpacht: "Erfpacht",
  price: "Price vs budget",
};

// Hard-gate thresholds — a property fails on EITHER axis, not just one.
// A neighbourhood safety rating ≤ 2/5 ("active documented safety problems")
// is a dealbreaker, just like a commute over its limit. A weighted average
// would otherwise let a single catastrophic dimension hide behind strong
// components — making safety a gate matches the buyer's mental model:
// you don't average around a place you wouldn't raise kids in.
export const SAFETY_GATE_MAX_RATING = 2;
// Even when safety doesn't fail the gate, a rating ≤ 3 ("mixed picture or
// rising concerns") prevents the headline "Strong fit" verdict.
const SAFETY_CAP_VERDICT_RATING = 3;
// When a hard gate fails, cap the overall score so the headline number
// can't soften the dealbreaker. The per-component breakdown stays honest;
// only the overall is capped.
const FAILED_GATE_OVERALL_CAP = 50;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** 100 at `bestAt` or below, 0 at `worstAt` or above, linear in between. */
function lowerBetter(value: number, bestAt: number, worstAt: number): number {
  return clamp(((worstAt - value) / (worstAt - bestAt)) * 100, 0, 100);
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

interface SubScore {
  score: number;
  note: string;
  determined: boolean;
}

/**
 * Hard gate: FAIL when any commute breaks its limit OR when neighbourhood
 * safety is rated ≤ 2/5. Either dimension is a dealbreaker on its own —
 * a failed gate forces "Has dealbreakers" and caps the headline score
 * regardless of how strong the rest of the property is.
 *
 * "Safety couldn't be determined" is NOT a fail — only an established low
 * rating triggers the gate.
 */
export function computeGateStatus(
  commutes: CommuteResult[],
  neighbourhood: NeighbourhoodResearch,
): GateStatus {
  // Safety dealbreaker — applies even before we look at the commute.
  if (
    neighbourhood.available &&
    neighbourhood.safetyRating !== null &&
    neighbourhood.safetyRating <= SAFETY_GATE_MAX_RATING
  ) {
    return "fail";
  }
  if (commutes.length === 0) return "unknown";
  let anyFail = false;
  let anyUnknown = false;
  for (const c of commutes) {
    if (c.gatePass === false) anyFail = true;
    else if (c.gatePass === null) anyUnknown = true;
  }
  if (anyFail) return "fail";
  if (anyUnknown) return "unknown";
  return "pass";
}

/**
 * A single rush-hour drive → 0-100. A commute WITHIN its limit always scores
 * well — 100 at a ≤10-min hop, 60 right at the limit — because being inside
 * the gate is a pass and should never read as a near-zero score. Only an
 * OVER-limit drive falls below 60, reaching 0 at twice the limit.
 */
function commuteScore(minutes: number, limit: number): number {
  if (minutes <= limit) {
    // Linear 100 (at ≤10 min) → 60 (at the limit).
    const t = clamp((minutes - 10) / Math.max(limit - 10, 1), 0, 1);
    return Math.round(100 - t * 40);
  }
  // Over the limit: linear 60 (at the limit) → 0 (at twice the limit).
  const over = clamp((minutes - limit) / Math.max(limit, 1), 0, 1);
  return Math.round(60 * (1 - over));
}

function scoreCommute(commutes: CommuteResult[]): SubScore {
  const scores: number[] = [];
  for (const c of commutes) {
    if (c.onPeak.minutes !== null) {
      scores.push(commuteScore(c.onPeak.minutes, c.maxMinutes));
    }
  }
  if (scores.length === 0) {
    return {
      score: 50,
      note: "Rush-hour commute times could not be determined.",
      determined: false,
    };
  }
  return {
    score: Math.round(mean(scores)),
    note: `Average rush-hour commute score across ${scores.length} location(s) — within the limit scores 60-100, over it drops toward 0.`,
    determined: scores.length === commutes.length,
  };
}

function scoreSafety(n: NeighbourhoodResearch): SubScore {
  if (!n.available || n.safetyRating === null) {
    return {
      score: 50,
      note: "Neighbourhood safety could not be determined.",
      determined: false,
    };
  }
  const base = `Safety rated ${n.safetyRating}/5 from neighbourhood research.`;
  const note =
    n.safetyRating <= SAFETY_GATE_MAX_RATING
      ? `${base} A rating of ${SAFETY_GATE_MAX_RATING}/5 or below is a hard dealbreaker for this household.`
      : n.safetyRating <= SAFETY_CAP_VERDICT_RATING
        ? `${base} A mixed safety picture caps the verdict at "Worth a viewing" — no "Strong fit" here.`
        : base;
  return {
    score: Math.round(((n.safetyRating - 1) / 4) * 100),
    note,
    determined: true,
  };
}

function nearest(
  amenities: AmenityResult[],
  category: AmenityResult["category"],
): AmenityResult | undefined {
  return amenities
    .filter((a) => a.category === category)
    .sort((a, b) => a.rank - b.rank)[0];
}

function scoreAmenity(amenities: AmenityResult[]): SubScore {
  const supermarket = nearest(amenities, "supermarket");
  if (!supermarket || supermarket.walkMinutes == null) {
    return {
      score: 50,
      note: "Amenity proximity could not be determined.",
      determined: false,
    };
  }

  // The walk to the nearest supermarket is the main factor — a short walk to
  // groceries is what amenity proximity means for a mostly-car household.
  // 100 at a ≤5-min walk, ~78 at 11 min, 0 at 32 min.
  const base = lowerBetter(supermarket.walkMinutes, 5, 32);

  // A nearby station is a small plus, never a penalty — transit is secondary
  // when you drive everywhere. Take the genuinely-closest station of any kind.
  const transitMinutes = amenities
    .filter((a) => a.category === "transit_station")
    .map((a) => a.walkMinutes ?? a.bikeMinutes)
    .filter((m): m is number => m != null);
  const closestStation =
    transitMinutes.length > 0 ? Math.min(...transitMinutes) : null;
  const stationBonus =
    closestStation !== null
      ? Math.round(lowerBetter(closestStation, 5, 30) * 0.1)
      : 0;

  const score = clamp(Math.round(base) + stationBonus, 0, 100);
  const note =
    closestStation !== null
      ? `Mostly the ${supermarket.walkMinutes}-min walk to a supermarket; nearest station ${closestStation} min adds a small bonus.`
      : `Based on the ${supermarket.walkMinutes}-min walk to a supermarket.`;

  return { score, note, determined: true };
}

function scoreEnergy(label: string | null): SubScore {
  if (!label) {
    return { score: 50, note: "No energy label given.", determined: false };
  }
  const key = label.toUpperCase().replace(/\s+/g, "");
  const value = ENERGY_SCORES[key];
  if (value === undefined) {
    return {
      score: 50,
      note: `Energy label "${label}" was not recognised.`,
      determined: false,
    };
  }
  return { score: value, note: `Energy label ${key}.`, determined: true };
}

function scoreErfpacht(e: ErfpachtAssessment): SubScore {
  switch (e.status) {
    case "not_applicable":
      return {
        score: 100,
        note: "Eigen grond (freehold) — the ideal case.",
        determined: true,
      };
    case "perpetual_bought_off":
      return {
        score: 95,
        note: "Erfpacht, but eeuwigdurend afgekocht — paid off forever, effectively as good as freehold.",
        determined: true,
      };
    case "bought_off_until": {
      if (e.yearsRemaining === null) {
        return {
          score: 58,
          note: "Afgekocht, but the end date is unknown.",
          determined: false,
        };
      }
      // Long remaining runway is good; a short one resets the canon soon.
      const score = Math.round(clamp(40 + e.yearsRemaining * 1.15, 32, 90));
      const note =
        e.yearsRemaining >= 30
          ? `Afgekocht for ~${e.yearsRemaining} more years — a long runway, low concern.`
          : e.yearsRemaining > 0
            ? `Afgekocht for only ~${e.yearsRemaining} more years — the canon resets after that.`
            : "The afgekocht period has already ended.";
      return { score, note, determined: true };
    }
    case "annual_canon": {
      const high = e.annualCanon !== null && e.annualCanon > 2500;
      return {
        score: high ? 44 : 54,
        note: high
          ? "Annual canon being paid, on the high side — an ongoing cost."
          : "Annual canon being paid — an ongoing cost.",
        determined: true,
      };
    }
    default:
      return {
        score: 50,
        note: "Eigendomssituatie could not be determined.",
        determined: false,
      };
  }
}

function scorePrice(price: number | null, budgetMax: number | null): SubScore {
  if (budgetMax === null) {
    return {
      score: 50,
      note: "No budget set in Settings — price scored neutral.",
      determined: false,
    };
  }
  if (price === null) {
    return {
      score: 50,
      note: "Asking price could not be determined.",
      determined: false,
    };
  }
  const ratio = price / budgetMax;
  return {
    score: Math.round(clamp(((1.3 - ratio) / 0.6) * 100, 0, 100)),
    note: `Asking price is ${Math.round(ratio * 100)}% of your budget.`,
    determined: true,
  };
}

export interface ScoreInput {
  energyLabel: string | null;
  price: number | null;
  commutes: CommuteResult[];
  erfpacht: ErfpachtAssessment;
  neighbourhood: NeighbourhoodResearch;
  amenities: AmenityResult[];
  weights: ScoringWeights;
  budgetMax: number | null;
}

export interface ScoreResult {
  gateStatus: GateStatus;
  breakdown: ScoreBreakdown;
  verdict: Verdict;
}

/** Apply the hard gates and compute the weighted 0-100 overall score. */
export function scoreProperty(input: ScoreInput): ScoreResult {
  const gateStatus = computeGateStatus(input.commutes, input.neighbourhood);

  const subs: Record<keyof ScoringWeights, SubScore> = {
    commute: scoreCommute(input.commutes),
    safety: scoreSafety(input.neighbourhood),
    amenity: scoreAmenity(input.amenities),
    energy: scoreEnergy(input.energyLabel),
    erfpacht: scoreErfpacht(input.erfpacht),
    price: scorePrice(input.price, input.budgetMax),
  };

  const totalWeight =
    COMPONENT_KEYS.reduce((sum, k) => sum + Math.max(0, input.weights[k]), 0) ||
    1;

  const components: ScoreComponent[] = COMPONENT_KEYS.map((key) => {
    const weight = Math.max(0, input.weights[key]);
    const sub = subs[key];
    return {
      key,
      label: COMPONENT_LABELS[key],
      score: sub.score,
      weight,
      weighted: Math.round(((sub.score * weight) / totalWeight) * 10) / 10,
      note: sub.note,
      determined: sub.determined,
    };
  });

  const weightedOverall = Math.round(
    components.reduce((sum, c) => sum + (c.score * c.weight) / totalWeight, 0),
  );
  // A failed hard gate caps the overall. The per-component breakdown stays
  // honest — only the headline number is pulled down so it can't soften a
  // dealbreaker. (A weighted average otherwise lets one catastrophic axis
  // hide behind strong components — that defeats the purpose of a gate.)
  const overall =
    gateStatus === "fail"
      ? Math.min(weightedOverall, FAILED_GATE_OVERALL_CAP)
      : weightedOverall;

  // A mid-tier safety rating (3/5 = "mixed picture or rising concerns")
  // prevents the "Strong fit" headline even when the weighted score clears
  // 75, because the buyer should still pause on the safety read.
  const safetyRating = input.neighbourhood.available
    ? input.neighbourhood.safetyRating
    : null;
  const safetyCapsHeadline =
    safetyRating !== null &&
    safetyRating > SAFETY_GATE_MAX_RATING &&
    safetyRating <= SAFETY_CAP_VERDICT_RATING;

  const verdict: Verdict =
    gateStatus === "fail"
      ? "Has dealbreakers"
      : overall >= 75 && !safetyCapsHeadline
        ? "Strong fit"
        : "Worth a viewing";

  return { gateStatus, breakdown: { overall, components }, verdict };
}
