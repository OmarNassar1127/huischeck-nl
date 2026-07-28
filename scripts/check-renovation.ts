// Verification of the deterministic renovation-cost engine against the
// year-stamped 2026 norms. Run with:  npx -y tsx scripts/check-renovation.ts
// Exits non-zero on the first failed assertion.

import { estimateRenovation } from "../src/lib/research/renovation";
import {
  RENOVATION_ITEM_COSTS,
  RENOVATION_PER_M2,
} from "../src/lib/research/renovation-norms";

let failures = 0;

function check(name: string, cond: boolean, detail = ""): void {
  if (cond) {
    console.log(`  ok    ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures++;
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1. Known m² + level lands in the expected per-m² band ────────────────────
console.log("1. cosmetic, 100 m², no items");
{
  const e = estimateRenovation({ level: "cosmetic", items: [], livingM2: 100 });
  const band = RENOVATION_PER_M2.cosmetic; // 200–400 €/m²
  const expLow = band.low * 100; // 20,000
  const expHigh = band.high * 100; // 40,000
  check("determined", e.determined === true);
  check("low matches band × m²", e.low === expLow, `${e.low} (exp ${expLow})`);
  check("high matches band × m²", e.high === expHigh, `${e.high} (exp ${expHigh})`);
  check("basis has the per-m² line", e.basis.length === 1, `${e.basis.length} line(s)`);
}

// ── 2. Flagged kitchen + bathroom add their item costs ───────────────────────
console.log("2. modernise, 100 m², kitchen + bathroom");
{
  const e = estimateRenovation({
    level: "modernise",
    items: ["kitchen", "bathroom"],
    livingM2: 100,
  });
  const band = RENOVATION_PER_M2.modernise; // 400–700 €/m²
  const k = RENOVATION_ITEM_COSTS.kitchen;
  const b = RENOVATION_ITEM_COSTS.bathroom;
  const expLow = band.low * 100 + k.low + b.low;
  const expHigh = band.high * 100 + k.high + b.high;
  check("low = band + kitchen + bathroom", e.low === expLow, `${e.low} (exp ${expLow})`);
  check("high = band + kitchen + bathroom", e.high === expHigh, `${e.high} (exp ${expHigh})`);
  check("basis lists per-m² + 2 items", e.basis.length === 3, `${e.basis.length} line(s)`);

  // Adding the items must strictly increase the range vs no items.
  const bare = estimateRenovation({ level: "modernise", items: [], livingM2: 100 });
  check(
    "items increase the estimate",
    (e.low ?? 0) > (bare.low ?? 0) && (e.high ?? 0) > (bare.high ?? 0),
  );
}

// ── 2b. major folds kitchen + bathroom into the whole-home band ──────────────
console.log("2b. major, 100 m², kitchen + bathroom fold into the band");
{
  const e = estimateRenovation({
    level: "major",
    items: ["kitchen", "bathroom"],
    livingM2: 100,
  });
  const band = RENOVATION_PER_M2.major; // whole-home: kitchen + bathroom included
  check("low = band only", e.low === band.low * 100, `${e.low}`);
  check("high = band only", e.high === band.high * 100, `${e.high}`);
  check("basis notes both folded items", e.basis.length === 3, `${e.basis.length} line(s)`);

  const withRoof = estimateRenovation({
    level: "major",
    items: ["kitchen", "roof"],
    livingM2: 100,
  });
  check(
    "roof still stacks at major",
    withRoof.high === band.high * 100 + RENOVATION_ITEM_COSTS.roof.high,
  );
}

// ── 3. Duplicate items are not double-counted ────────────────────────────────
console.log("3. duplicate item dedupe");
{
  const once = estimateRenovation({ level: "major", items: ["roof"], livingM2: 120 });
  const twice = estimateRenovation({
    level: "major",
    items: ["roof", "roof"],
    livingM2: 120,
  });
  check("roof counted once", once.low === twice.low && once.high === twice.high);
}

// ── 4. move_in_ready is a determined €0 result ───────────────────────────────
console.log("4. move_in_ready");
{
  const e = estimateRenovation({ level: "move_in_ready", items: [], livingM2: 90 });
  check("determined", e.determined === true);
  check("zero cost", e.low === 0 && e.high === 0);
}

// ── 5. Unknown m² or level → undetermined (no fake number) ───────────────────
console.log("5. undetermined inputs");
{
  const noM2 = estimateRenovation({ level: "major", items: ["kitchen"], livingM2: null });
  check("unknown m² → undetermined", noM2.determined === false);
  check("unknown m² → no number", noM2.low === null && noM2.high === null);

  const noLevel = estimateRenovation({ level: null, items: [], livingM2: 100 });
  check("unknown level → undetermined", noLevel.determined === false);
  check("unknown level → no number", noLevel.low === null && noLevel.high === null);

  const zeroM2 = estimateRenovation({ level: "cosmetic", items: [], livingM2: 0 });
  check("zero m² → undetermined", zeroM2.determined === false);
}

// ── 6. Band ordering sanity (cosmetic < modernise < major < structural) ──────
console.log("6. level ordering");
{
  const m2 = 100;
  const cosmetic = estimateRenovation({ level: "cosmetic", items: [], livingM2: m2 });
  const modernise = estimateRenovation({ level: "modernise", items: [], livingM2: m2 });
  const major = estimateRenovation({ level: "major", items: [], livingM2: m2 });
  const structural = estimateRenovation({ level: "structural", items: [], livingM2: m2 });
  check(
    "cosmetic < modernise < major < structural (high end)",
    (cosmetic.high ?? 0) < (modernise.high ?? 0) &&
      (modernise.high ?? 0) < (major.high ?? 0) &&
      (major.high ?? 0) <= (structural.high ?? 0),
  );
}

if (failures > 0) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nAll renovation checks passed.");
