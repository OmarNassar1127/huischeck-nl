// Year-stamped constants for the deterministic renovation-cost engine. Every
// value is either transcribed from a clearly cited 2026 Dutch source or marked
// PERSONAL — the buyers' own stated budget for work they do themselves or buy
// at the budget end (never a silent guess). They produce an INDICATION, not a
// quote. When 2027 figures land, this file is the only thing that needs editing.

import type { RenovationItem, RenovationLevel } from "@/lib/types";

export const RENOVATION_NORMS_YEAR = 2026 as const;

// ── Per-m² renovation bands by intensity level ───────────────────────────────
// Sources (retrieved 2026-06-28), corroborated across two of them:
//  - Homedeal, "Wat kost een Verbouwing? 2026 Prijzenoverzicht":
//    https://www.homedeal.nl/verbouwing/verbouwing-kosten/
//  - Calcify renovation-cost calculator (NL, 2026):
//    https://calcify.cc/nl/construction/renovation-costs/renovation-cost-calculator
//  - HAMI Studio verbouwkosten statistics 2026:
//    https://hamistudio.nl/statistieken/verbouwkosten.html
// Both sources give the same intensity bands (€/m², incl. materials):
//   opfrisbeurt (cosmetic)      200–400
//   gedeeltelijk (modernise)    400–700
//   compleet/volledig (major)   700–1.100
//   design (luxury, not used)   1.000–1.800
//
// PERSONAL override (2026-07-12): the market cosmetic/modernise bands price
// CONTRACTOR labour, but the buyers do the painting and flooring themselves —
// ~€5k max in materials for a whole house, and no vloerverwarming. So those
// two bands are the buyers' own DIY-finishes figures, per-m² so they scale
// with the home (≈ €2.8k–5.1k / €5.7k–10.2k at 113 m²); modernise sits higher
// for the non-DIY extras a dated house springs (stucwerk, small installation
// jobs). The market bands above are kept here for reference. major/structural
// stay at MARKET rates — whole-home rebuilds are contractor territory, DIY
// savings don't apply.
//
// `move_in_ready` = €0 by definition (no work). `structural` extends the
// "major" band upward to reflect fundering/casco work (no single per-m² source
// — the source range for a complete renovation tops out ~€1.100/m², and
// foundation work is reported to push a full renovation toward €1.500/m²+;
// we use 1.100–1.800 as a deliberately wide, flagged ceiling band).
// NOTE: the major/structural bands are whole-home figures that already include
// kitchen + bathroom renewal — estimateRenovation() therefore does NOT stack
// those two item costs on top at those levels (it would double-count).
export const RENOVATION_PER_M2: Record<
  RenovationLevel,
  { low: number; high: number }
> = {
  move_in_ready: { low: 0, high: 0 },
  cosmetic: { low: 25, high: 45 }, // PERSONAL: DIY paint + floors, materials only
  modernise: { low: 50, high: 90 }, // PERSONAL: DIY finishes + non-DIY extras
  major: { low: 700, high: 1_100 },
  structural: { low: 1_100, high: 1_800 },
};

// ── Discrete item costs (added on top when the read flags them) ──────────────
// Each is a typical 2026 all-in (supply + install) RANGE for a standard home.
//
// kitchen — "nieuwe keuken".
//   Market reference (retrieved 2026-06-28): Homedeal basic €5.000 → luxe
//   €17.000 (https://www.homedeal.nl/verbouwing/verbouwing-kosten/), Veldkamp
//   instap ~€7.500 (https://www.veldkampkeukens.nl/blogs/kosten-keuken).
//   The default range assumes a budget kitchen with professional montage.
//   Override it in RENOVATION_ITEM_COSTS if you are doing the fitting
//   yourself or buying at the luxe end — this figure moves the total more
//   than any other single item.
//
// bathroom — "nieuwe badkamer" incl. montage.
//   Market reference (retrieved 2026-06-28): Sanidirect gemiddeld €5.000–€10.000
//   (https://www.sanidirect.nl/wat-kost-een-badkamer), Homedeal
//   https://www.homedeal.nl/badkamerspecialist/badkamer-renoveren-kosten/
//   (complete professional install often from ~€11.000).
//
// insulation — full verduurzaming / energielabel upgrade (roof + cavity wall +
//   floor insulation, HR++ glas, often a (hybrid) heat pump). NOT the roof
//   COVERING (that is the separate `roof` item).
//   Sources (retrieved 2026-06-28):
//   "Wat kost het om een huis volledig te verduurzamen?" (Label-up) and
//     enerwise.nl "Van energielabel D/E/F/G naar A of B" — a full label D→A
//     upgrade ≈ €20.000–€40.000, poorly insulated homes €30.000+.
//   https://enerwise.nl/blog-post/woning-verduurzamen-laag-naar-hoog-energielabel/
//   We use €15.000–€40.000 (€15k captures a partial label step, the high end a
//   full deep retrofit).
//
// roof — "nieuw dak" / dakvervanging (covering + dakisolatie) for a typical
//   terraced/semi roof. Per-m² it is €60–€180; whole-roof totals for an
//   average rijtjeswoning ≈ €8.000–€12.000, a larger free-standing home up to
//   ~€22.000.
//   Source (retrieved 2026-06-28): eigenhuis-dakdekker.nl "Dak vervangen 2026"
//   https://eigenhuis-dakdekker.nl/werkzaamheden/dak-vervangen/.
//   We use €8.000–€22.000.
//
// electrics — "elektra vernieuwen" for a whole home (new groepenkast + rewire).
//   New full install ≈ €3.700–€5.000; a full renewal of an existing home's
//   wiring is reported at €8.000–€10.000.
//   Source (retrieved 2026-06-28): Homedeal "Wat kost elektriciteit aanleggen?"
//   https://www.homedeal.nl/elektricien/elektriciteit-aanleggen-kosten/.
//   We use €4.000–€10.000.
export const RENOVATION_ITEM_COSTS: Record<
  RenovationItem,
  { label: string; low: number; high: number }
> = {
  kitchen: { label: "Nieuwe keuken", low: 8_000, high: 9_000 }, // PERSONAL
  bathroom: { label: "Nieuwe badkamer", low: 8_000, high: 9_000 }, // PERSONAL
  insulation: {
    label: "Isolatie / verduurzaming (energielabel)",
    low: 15_000,
    high: 40_000,
  },
  roof: { label: "Dakvervanging (incl. isolatie)", low: 8_000, high: 22_000 },
  electrics: { label: "Elektra vernieuwen", low: 4_000, high: 10_000 },
};
