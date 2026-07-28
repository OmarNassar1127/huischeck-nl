// Deterministic renovation-cost engine — euros come from code + the year-stamped
// constants in renovation-norms.ts, never from the LLM. The LLM picks the level
// and which items apply; this turns that into a low–high range. The output is an
// INDICATION based on typical 2026 market ranges, not a contractor's quote.

import type { RenovationEstimate, RenovationItem, RenovationLevel } from "@/lib/types";
import {
  RENOVATION_ITEM_COSTS,
  RENOVATION_PER_M2,
} from "@/lib/research/renovation-norms";

export interface RenovationInput {
  level: RenovationLevel | null;
  /** Discrete items the read flagged (kitchen, bathroom, …). */
  items: RenovationItem[];
  /** Living area in m²; null/unknown → an undetermined estimate. */
  livingM2: number | null;
}

function euro(amount: number): string {
  return `€${Math.round(amount).toLocaleString("nl-NL")}`;
}

function undetermined(
  level: RenovationLevel | null,
  livingM2: number | null,
  note: string,
): RenovationEstimate {
  return {
    determined: false,
    level,
    livingM2,
    low: null,
    high: null,
    basis: [],
    note,
  };
}

/**
 * Estimate the renovation cost as a low–high range. Unknown level or living m²
 * yields an undetermined result (no fake number). `move_in_ready` is a
 * determined €0–€0 result. Item costs are added on top of the per-m² band.
 */
export function estimateRenovation(input: RenovationInput): RenovationEstimate {
  const { level, items, livingM2 } = input;

  if (level === null) {
    return undetermined(
      null,
      livingM2,
      "Renovation level could not be determined, so no cost range was estimated.",
    );
  }
  if (level === "move_in_ready") {
    return {
      determined: true,
      level,
      livingM2,
      low: 0,
      high: 0,
      basis: ["Move-in ready — no renovation budget assumed."],
      note: "Listed as move-in ready, so no renovation cost was estimated.",
    };
  }
  if (livingM2 === null || !Number.isFinite(livingM2) || livingM2 <= 0) {
    return undetermined(
      level,
      livingM2,
      "Living area is unknown, so a per-m² renovation range could not be estimated.",
    );
  }

  const band = RENOVATION_PER_M2[level];
  const basis: string[] = [];
  let low = Math.round(band.low * livingM2);
  let high = Math.round(band.high * livingM2);
  // The cosmetic/modernise bands are the buyers' own DIY-finishes figures
  // (see renovation-norms.ts) — say so, or €50/m² reads like a typo.
  const bandLabel =
    level === "cosmetic" || level === "modernise"
      ? `${level} (DIY paint + floors)`
      : `${level} renovation`;
  basis.push(
    `${bandLabel}: ${euro(band.low)}–${euro(band.high)}/m² × ${livingM2} m² = ${euro(low)}–${euro(high)}`,
  );

  // The major/structural bands are WHOLE-home ("volledig") figures that per
  // the cited sources already include a new kitchen and bathroom — stacking
  // those two item costs on top would double-count them. The cosmetic and
  // modernise bands are finishes/partial-work bands, so there the items add.
  const foldedIntoBand: readonly RenovationItem[] =
    level === "major" || level === "structural" ? ["kitchen", "bathroom"] : [];

  // Dedupe items, keep a stable order, add each flagged item's cost.
  const seen = new Set<RenovationItem>();
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    const cost = RENOVATION_ITEM_COSTS[item];
    if (foldedIntoBand.includes(item)) {
      basis.push(`${cost.label}: included in the ${level} per-m² band`);
      continue;
    }
    low += cost.low;
    high += cost.high;
    basis.push(`${cost.label}: ${euro(cost.low)}–${euro(cost.high)}`);
  }

  return {
    determined: true,
    level,
    livingM2,
    low,
    high,
    basis,
    note: `Rough 2026 range of ${euro(low)}–${euro(high)} — an indication based on your renovation norms (DIY finishes, budget kitchen/bathroom), not a contractor's quote.`,
  };
}
