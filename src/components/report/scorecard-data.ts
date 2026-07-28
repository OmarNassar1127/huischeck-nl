// Pure derivation of the at-a-glance scorecard tiles from a completed report.
// No JSX here — each tile carries an icon *key* (a string), resolved to a
// component inside the client Scorecard so tiles stay serializable across the
// server→client boundary. Missing data yields a neutral "—", never a fake verdict.

import { formatEur } from "@/lib/format";
import { SAFETY_GATE_MAX_RATING } from "@/lib/research/scoring";
import type { CommuteResult, PropertyDetail, RenovationLevel } from "@/lib/types";

/**
 * Icon KEY, not a component. Tiles are built on the server and passed to the
 * client Scorecard, so they must be serializable — a function (icon component)
 * cannot cross the server→client boundary. Scorecard maps key → component.
 */
export type TileIconKey = "euro" | "car" | "scroll" | "bolt" | "map" | "alert";

export type TileTone = "pass" | "warn" | "fail" | "neutral";

/** The accordion section a tile opens + scrolls to (matches the section `id`). */
export type SectionId =
  | "money"
  | "condition"
  | "commute"
  | "neighbourhood"
  | "erfpacht"
  | "amenities";

/** Every accordion section id — the tile targets plus the untiled sections. */
export type AccordionId = SectionId | "score" | "sources";

export interface ScorecardTile {
  key: string;
  icon: TileIconKey;
  label: string;
  value: string;
  /** Optional small caption under the value (e.g. what a commute range means). */
  hint?: string;
  tone: TileTone;
  sectionId: SectionId;
}

const RENO_SHORT: Record<RenovationLevel, string> = {
  move_in_ready: "Move-in",
  cosmetic: "Refresh",
  modernise: "Modernise",
  major: "Major reno",
  structural: "Structural",
};

/** Energy labels A+++..C read as "good", D/E "okay", F/G "poor" for the tile tone. */
function energyTone(label: string | null): TileTone {
  if (!label) return "neutral";
  const head = label.trim().toUpperCase()[0];
  if (head === "A" || head === "B" || head === "C") return "pass";
  if (head === "D" || head === "E") return "warn";
  if (head === "F" || head === "G") return "fail";
  return "neutral";
}

function affordabilityTile(detail: PropertyDetail): ScorecardTile {
  const fit = detail.report?.finance?.assessment?.fit ?? null;
  const room = fit?.overbidRoom ?? null;
  if (!fit?.determined || room === null) {
    return {
      key: "affordability",
      icon: "euro",
      label: "Affordability",
      value: "—",
      tone: "neutral",
      sectionId: "money",
    };
  }
  return {
    key: "affordability",
    icon: "euro",
    label: "Affordability",
    value: room >= 0 ? `Fits +${formatEur(room)}` : `Over ${formatEur(-room)}`,
    tone: room >= 0 ? "pass" : "fail",
    sectionId: "money",
  };
}

function commuteTile(detail: PropertyDetail): ScorecardTile {
  // The gate is decided on the rush-hour drive, so the headline tracks the worst
  // rush-hour commute across the reference locations. We also surface that same
  // location's off-peak time so the figure isn't mistaken for a live "leave now"
  // check — the two windows are fixed synthetic slots (~08:30 / ~13:00), not now.
  let worst: CommuteResult | null = null;
  for (const c of detail.commutes) {
    if (c.onPeak.minutes === null) continue;
    if (worst === null || c.onPeak.minutes > (worst.onPeak.minutes ?? 0)) {
      worst = c;
    }
  }

  const peak = worst?.onPeak.minutes ?? null;
  const offPeak = worst?.offPeak.minutes ?? null;

  // "25–38 min" when both windows are known, else just the rush-hour figure.
  const range =
    peak !== null && offPeak !== null && offPeak !== peak
      ? `${offPeak}–${peak} min`
      : peak !== null
        ? `${peak} min`
        : null;
  const hint =
    peak !== null && offPeak !== null && offPeak !== peak
      ? "off-peak → rush hour"
      : peak !== null
        ? "at rush hour"
        : undefined;

  const base = {
    key: "commute",
    icon: "car" as const,
    label: "Commute",
    sectionId: "commute" as const,
    hint,
  };

  if (detail.gateStatus === "pass") {
    return { ...base, value: range ? `Pass · ${range}` : "Pass", tone: "pass" };
  }
  if (detail.gateStatus === "fail") {
    return {
      ...base,
      value: range ? `Over · ${range}` : "Over limit",
      tone: "fail",
    };
  }
  return { ...base, value: range ?? "—", tone: "neutral" };
}

function erfpachtTile(detail: PropertyDetail): ScorecardTile {
  const erf = detail.report?.erfpacht ?? null;
  const base = {
    key: "erfpacht",
    icon: "scroll" as const,
    label: "Erfpacht",
    sectionId: "erfpacht" as const,
  };
  if (!erf) return { ...base, value: "—", tone: "neutral" };

  if (erf.ownershipType === "freehold") {
    return { ...base, value: "Freehold", tone: "pass" };
  }
  if (erf.status === "perpetual_bought_off") {
    return { ...base, value: "Afgekocht", tone: "pass" };
  }
  const toneByFlag: Record<string, TileTone> = {
    none: "pass",
    info: "neutral",
    warning: "warn",
    high: "fail",
  };
  const tone = toneByFlag[erf.riskFlag] ?? "neutral";
  if (erf.status === "unknown") return { ...base, value: "—", tone: "neutral" };
  const value =
    erf.yearsRemaining !== null && erf.status === "bought_off_until"
      ? `${erf.yearsRemaining} yr left`
      : erf.status === "annual_canon"
        ? "Annual canon"
        : tone === "pass"
          ? "Low risk"
          : "Check";
  return { ...base, value, tone };
}

function energyTile(detail: PropertyDetail): ScorecardTile {
  const label = detail.energyLabel ?? null;
  const reno = detail.report?.condition?.renovation ?? null;
  const renoText = reno ? RENO_SHORT[reno.level] : null;

  const value =
    label && renoText
      ? `${label} · ${renoText}`
      : label
        ? label
        : renoText
          ? renoText
          : "—";
  // Tone: poor energy or a heavy renovation pulls it down.
  let tone = energyTone(label);
  if (reno && (reno.level === "major" || reno.level === "structural")) {
    tone = tone === "neutral" ? "warn" : tone === "pass" ? "warn" : tone;
  }
  if (value === "—") tone = "neutral";

  return {
    key: "energy",
    icon: "bolt",
    label: "Energy & reno",
    value,
    tone,
    sectionId: "condition",
  };
}

function neighbourhoodTile(detail: PropertyDetail): ScorecardTile {
  const n = detail.report?.neighbourhood ?? null;
  const rating = n?.available ? n.safetyRating : null;
  const base = {
    key: "neighbourhood",
    icon: "map" as const,
    label: "Neighbourhood",
    sectionId: "neighbourhood" as const,
  };
  if (rating === null || rating === undefined) {
    return { ...base, value: "—", tone: "neutral" };
  }
  const tone: TileTone = rating >= 4 ? "pass" : rating >= 3 ? "warn" : "fail";
  return { ...base, value: `Safety ${rating}/5`, tone };
}

function redFlagsTile(detail: PropertyDetail): ScorecardTile {
  const condition = detail.report?.condition ?? null;
  const base = {
    key: "redflags",
    icon: "alert" as const,
    label: "Red flags",
    sectionId: "condition" as const,
  };
  // A failed read (available:false) is "couldn't determine", not "none".
  if (!condition || !condition.available) {
    return { ...base, value: "—", tone: "neutral" };
  }
  const flags = condition.redFlags;
  const n = flags.length;
  if (n === 0) return { ...base, value: "None", tone: "pass" };
  const hasHigh = flags.some((f) => f.severity === "high");
  return {
    ...base,
    value: `${n} to check`,
    tone: hasHigh ? "fail" : "warn",
  };
}

/** One failed hard gate, for the verdict box's "why it failed" list. */
export interface GateFailure {
  /** Short category — "Commute" or "Safety". */
  label: string;
  /** The specific reason, e.g. "Partner's work 36 min · limit 35". */
  detail: string;
}

/**
 * The specific hard gates that failed. A property is a dealbreaker when a
 * commute breaks its rush-hour limit OR neighbourhood safety is ≤ 2/5 (see
 * `computeGateStatus` in scoring.ts) — this lists exactly those, so "Gate FAIL"
 * isn't the only signal of *why* it failed. Empty when nothing failed.
 */
export function buildGateFailures(detail: PropertyDetail): GateFailure[] {
  const failures: GateFailure[] = [];

  // Safety gate first — it applies even before the commute (mirrors scoring.ts).
  const n = detail.report?.neighbourhood ?? null;
  if (
    n?.available &&
    n.safetyRating !== null &&
    n.safetyRating <= SAFETY_GATE_MAX_RATING
  ) {
    failures.push({
      label: "Safety",
      detail: `neighbourhood rated ${n.safetyRating}/5`,
    });
  }

  // Commute gate — one entry per reference location over its rush-hour limit.
  for (const c of detail.commutes) {
    if (c.gatePass !== false) continue;
    const mins = c.onPeak.minutes;
    failures.push({
      label: "Commute",
      detail:
        mins !== null
          ? `${c.destinationName} ${mins} min (limit ${c.maxMinutes})`
          : `${c.destinationName} over the ${c.maxMinutes}-min limit`,
    });
  }

  return failures;
}

/** Build the ordered tile list for the scorecard. */
export function buildScorecardTiles(detail: PropertyDetail): ScorecardTile[] {
  return [
    affordabilityTile(detail),
    commuteTile(detail),
    erfpachtTile(detail),
    energyTile(detail),
    neighbourhoodTile(detail),
    redFlagsTile(detail),
  ];
}
