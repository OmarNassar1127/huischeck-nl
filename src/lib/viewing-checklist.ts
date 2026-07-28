// Pure builder for the per-property viewing checklist: it folds the condition
// read's red-flag `verify` items and the erfpacht confirm items into a single
// phone-friendly list, then appends the always-on due-diligence questions.
// No React here so it can be unit-tested (scripts/check-checklist.ts).

import type { PropertyReport } from "@/lib/types";

export interface ChecklistItem {
  id: string;
  category: string;
  text: string;
}

export function buildChecklist(report: PropertyReport): ChecklistItem[] {
  const items: ChecklistItem[] = [];

  // Red-flag verify items from the condition read.
  const flags = report.condition?.redFlags ?? [];
  for (let i = 0; i < flags.length; i++) {
    const f = flags[i];
    if (!f) continue;
    const marker =
      f.severity === "high" ? "🔴" : f.severity === "medium" ? "🟡" : "🔵";
    items.push({
      id: `redflag-${i}`,
      category: "Red flags",
      text: `${marker} ${f.verify} — triggers: "${f.phrase}"`,
    });
  }

  // Erfpacht — a verify item for any non-trivial risk, plus the Amsterdam check.
  const erf = report.erfpacht;
  if (erf.riskFlag !== "none") {
    items.push({
      id: "erfpacht-risk",
      category: "Erfpacht",
      text:
        erf.riskFlag === "high" || erf.riskFlag === "warning"
          ? `Confirm erfpacht terms with the makelaar and notaris — ${erf.verdict}`
          : `Double-check eigendomssituatie — ${erf.verdict}`,
    });
  }
  if (erf.amsterdamCrossCheck) {
    items.push({
      id: "erfpacht-ams",
      category: "Erfpacht",
      text: "Verify the Amsterdam erfpacht cross-check with the makelaar (canon revision / voortdurend→eeuwigdurend conversion).",
    });
  }

  // Leased solar flag.
  const keepList = report.condition?.keepList ?? [];
  if (keepList.some((k) => k.leasedSolar)) {
    items.push({
      id: "solar-lease",
      category: "Energy",
      text: "Confirm solar-panel lease terms — provider, buyout cost, remaining contract period.",
    });
  }

  // Always-on due-diligence questions.
  items.push(
    {
      id: "vve",
      category: "VvE",
      text: "Ask for the VvE minutes, maintenance plan and reserve-fund balance.",
    },
    {
      id: "lijst-van-zaken",
      category: "Lijst van zaken",
      text: "Review the Lijst van zaken — confirm what stays (roerend vs onroerend).",
    },
    {
      id: "bouwkundige",
      category: "Inspection",
      text: "Schedule a bouwkundige keuring before making a bid.",
    },
    {
      id: "neighbours",
      category: "Environment",
      text: "Walk the street at different times; check the neighbours and direct surroundings.",
    },
    {
      id: "parking",
      category: "Environment",
      text: "Check parking availability and any permit-zone requirements.",
    },
  );

  return items;
}

/** Group checklist items by their category, preserving first-seen order. */
export function groupChecklist(
  items: ChecklistItem[],
): [string, ChecklistItem[]][] {
  const order: string[] = [];
  const map = new Map<string, ChecklistItem[]>();
  for (const item of items) {
    let bucket = map.get(item.category);
    if (!bucket) {
      bucket = [];
      map.set(item.category, bucket);
      order.push(item.category);
    }
    bucket.push(item);
  }
  return order.map((cat) => [cat, map.get(cat) ?? []]);
}
