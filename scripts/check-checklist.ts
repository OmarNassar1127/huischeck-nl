// Verification of the viewing-checklist builder. Run with:
//   npx -y tsx scripts/check-checklist.ts
// Exits non-zero if any assertion fails.

import assert from "node:assert/strict";
import { buildChecklist, groupChecklist } from "../src/lib/viewing-checklist";
import type { PropertyReport } from "../src/lib/types";

// Minimal report factory — only the fields the builder reads matter.
function makeReport(over: Partial<PropertyReport>): PropertyReport {
  const base = {
    verdict: "Worth a viewing",
    verdictLine: "",
    gateSummary: "",
    sections: {
      facts: "",
      commute: "",
      erfpacht: "",
      neighbourhood: "",
      amenities: "",
      score: "",
    },
    bottomLine: "",
    scoreBreakdown: { overall: 70, components: [] },
    erfpacht: {
      ownershipType: "freehold",
      status: "not_applicable",
      endDate: null,
      yearsRemaining: null,
      annualCanon: null,
      verdict: "Eigen grond",
      riskFlag: "none",
      amsterdamCrossCheck: null,
      sources: [],
    },
    neighbourhood: {} as PropertyReport["neighbourhood"],
    sources: [],
    generatedAt: "2026-01-01T00:00:00.000Z",
  } as unknown as PropertyReport;
  return { ...base, ...over };
}

const ALWAYS_ON = 5; // vve, lijst-van-zaken, bouwkundige, neighbours, parking

// 1. Clean freehold report → only the always-on items.
{
  const items = buildChecklist(makeReport({}));
  assert.equal(items.length, ALWAYS_ON, "clean report → 5 always-on items");
  assert.ok(
    items.every((i) => i.category !== "Red flags"),
    "no red-flag items on a clean report",
  );
  console.log("  ok    clean report → 5 always-on items");
}

// 2. Red flags become verify items with the phrase quoted.
{
  const report = makeReport({
    condition: {
      available: true,
      keepList: [],
      renovation: null,
      redFlags: [
        {
          severity: "high",
          phrase: "vochtplekken in de kelder",
          concern: "possible damp",
          verify: "Check the cellar for damp and ask about drainage",
        },
        {
          severity: "low",
          phrase: "gedateerde cv-ketel",
          concern: "old boiler",
          verify: "Ask the age of the CV boiler",
        },
      ],
      photosConsidered: 4,
      error: null,
    },
  });
  const items = buildChecklist(report);
  const redFlags = items.filter((i) => i.category === "Red flags");
  assert.equal(redFlags.length, 2, "two red flags → two items");
  assert.ok(
    redFlags[0]?.text.includes("vochtplekken in de kelder"),
    "red-flag item quotes the triggering phrase",
  );
  assert.ok(redFlags[0]?.text.startsWith("🔴"), "high severity → 🔴");
  assert.ok(redFlags[1]?.text.startsWith("🔵"), "low severity → 🔵");
  assert.equal(
    items.length,
    ALWAYS_ON + 2,
    "always-on + two red flags",
  );
  console.log("  ok    red flags → verify items with quoted phrase");
}

// 3. Erfpacht risk + Amsterdam cross-check add erfpacht items.
{
  const report = makeReport({
    erfpacht: {
      ownershipType: "leasehold",
      status: "annual_canon",
      endDate: null,
      yearsRemaining: null,
      annualCanon: 1800,
      verdict: "Lopende canon van €1.800/jaar",
      riskFlag: "warning",
      amsterdamCrossCheck: "Gemeente Amsterdam — erfpacht in transition.",
      sources: [],
    },
  });
  const items = buildChecklist(report);
  const erf = items.filter((i) => i.category === "Erfpacht");
  assert.equal(erf.length, 2, "risk + amsterdam → two erfpacht items");
  assert.ok(
    erf.some((i) => i.text.includes("makelaar and notaris")),
    "a warning risk asks to confirm with makelaar + notaris",
  );
  console.log("  ok    erfpacht risk + Amsterdam cross-check → two items");
}

// 4. Leased solar adds an energy item.
{
  const report = makeReport({
    condition: {
      available: true,
      keepList: [
        { name: "Zonnepanelen", disposition: "stays", leasedSolar: true },
      ],
      renovation: null,
      redFlags: [],
      photosConsidered: 0,
      error: null,
    },
  });
  const items = buildChecklist(report);
  assert.ok(
    items.some((i) => i.id === "solar-lease"),
    "leased solar → a solar-lease item",
  );
  console.log("  ok    leased solar → energy item");
}

// 5. Grouping preserves first-seen category order and covers every item.
{
  const report = makeReport({
    condition: {
      available: true,
      keepList: [],
      renovation: null,
      redFlags: [
        {
          severity: "medium",
          phrase: "x",
          concern: "y",
          verify: "z",
        },
      ],
      photosConsidered: 1,
      error: null,
    },
  });
  const items = buildChecklist(report);
  const grouped = groupChecklist(items);
  assert.equal(grouped[0]?.[0], "Red flags", "red flags group is first");
  const flat = grouped.flatMap(([, list]) => list);
  assert.equal(flat.length, items.length, "grouping loses no items");
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.size, items.length, "item ids are unique");
  console.log("  ok    grouping preserves order + all items, ids unique");
}

console.log("\nAll viewing-checklist checks passed.");
