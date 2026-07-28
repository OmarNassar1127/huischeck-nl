import { generateGrounded } from "@/lib/gemini/client";
import type {
  ErfpachtAssessment,
  ErfpachtParse,
  ErfpachtStatus,
  OwnershipType,
  RiskFlag,
} from "@/lib/types";

function extractYear(endDate: string | null): number | null {
  if (!endDate) return null;
  const m = /(\d{4})/.exec(endDate);
  if (!m?.[1]) return null;
  const y = Number(m[1]);
  return y >= 1900 && y <= 2300 ? y : null;
}

function euro(amount: number): string {
  return `€${Math.round(amount).toLocaleString("nl-NL")}`;
}

/** Reconcile ownership type with the parsed erfpacht status. */
function resolveOwnership(
  declared: OwnershipType,
  status: ErfpachtStatus,
): OwnershipType {
  if (status === "not_applicable") return "freehold";
  if (
    status === "perpetual_bought_off" ||
    status === "bought_off_until" ||
    status === "annual_canon"
  ) {
    return "leasehold";
  }
  return declared; // status unknown — keep what the listing implied
}

function riskFor(
  status: ErfpachtStatus,
  yearsRemaining: number | null,
  warnYears: number,
): RiskFlag {
  switch (status) {
    case "not_applicable":
    case "perpetual_bought_off":
      return "none";
    case "annual_canon":
      return "warning";
    case "bought_off_until":
      if (yearsRemaining === null) return "info";
      if (yearsRemaining <= 5) return "high";
      if (yearsRemaining <= warnYears) return "warning";
      if (yearsRemaining <= warnYears + 20) return "info";
      return "none";
    case "unknown":
    default:
      return "info";
  }
}

function buildVerdict(
  status: ErfpachtStatus,
  endYear: number | null,
  yearsRemaining: number | null,
  annualCanon: number | null,
  warnYears: number,
): string {
  switch (status) {
    case "not_applicable":
      return "Eigen grond (freehold) — no erfpacht, no leasehold cost or risk. The ideal case.";
    case "perpetual_bought_off":
      return "Erfpacht, but the canon is eeuwigdurend afgekocht (bought off in perpetuity) — no ongoing leasehold cost, effectively as good as freehold.";
    case "bought_off_until":
      if (endYear === null) {
        return "Erfpacht, afgekocht — but the end date could not be determined from the listing. Confirm 'until when' with the agent before bidding.";
      }
      if (yearsRemaining !== null && yearsRemaining < 0) {
        return `Erfpacht: the afgekocht period appears to have ended (${endYear}). A new canon likely applies already — confirm the current cost with the agent.`;
      }
      if (yearsRemaining !== null && yearsRemaining <= 5) {
        return `Erfpacht, afgekocht only until ${endYear} (~${yearsRemaining} years away). The canon resets very soon and can rise sharply — treat this as a near-term cost.`;
      }
      if (yearsRemaining !== null && yearsRemaining > warnYears) {
        return `Erfpacht, afgekocht until ${endYear} (~${yearsRemaining} years away) — a long runway. A future cost to keep in mind, but not a near-term concern.`;
      }
      return `Erfpacht, afgekocht until ${endYear}${
        yearsRemaining !== null ? ` (~${yearsRemaining} years away)` : ""
      } — after that the canon resets and can rise sharply; factor it into your budget.`;
    case "annual_canon":
      return annualCanon !== null
        ? `Erfpacht with an annual canon of about ${euro(annualCanon)}/year — an ongoing cost that is typically indexed upward over time.`
        : "Erfpacht with an annual canon being paid — the amount could not be determined from the listing; ask the agent.";
    default:
      return "The eigendomssituatie could not be determined. Paste the 'Eigendomssituatie' / 'Overdracht' section so it can be assessed — do not assume eigen grond.";
  }
}

async function amsterdamCrossCheck(
  address: string,
): Promise<{ text: string | null; sources: ErfpachtAssessment["sources"] }> {
  try {
    const grounded = await generateGrounded({
      system:
        "You verify erfpacht (leasehold) facts for Amsterdam addresses against the gemeente Amsterdam erfpacht information. Be precise and cite sources. If you cannot find address-specific data, say so plainly — never guess.",
      prompt: `Cross-check the erfpacht situation for this Amsterdam address: ${address}.
State, if findable: whether the canon is eeuwigdurend afgekocht, the current
tijdvak end date, and which erfpacht era applies (e.g. AB 1915 / 1994 / 2000 or
the eeuwigdurend system). If no address-specific data is available, say so.`,
    });
    const text = grounded.text.trim();
    return { text: text || null, sources: grounded.sources };
  } catch {
    // Couldn't reach the source — do not fabricate a cross-check.
    return { text: null, sources: [] };
  }
}

/**
 * Assess the erfpacht situation: deterministic verdict + risk flag, plus an
 * optional gemeente cross-check for Amsterdam addresses.
 */
export async function assessErfpacht(input: {
  ownershipType: OwnershipType;
  parse: ErfpachtParse;
  address: string;
  city: string | null;
  warnYears: number;
}): Promise<ErfpachtAssessment> {
  const status = input.parse.status;
  const ownershipType = resolveOwnership(input.ownershipType, status);
  const endYear = extractYear(input.parse.endDate);
  // Computed per call, not at module load: the service runs 24/7, so a
  // module-level constant would go a year stale after New Year until a restart.
  const currentYear = new Date().getFullYear();
  const yearsRemaining = endYear === null ? null : endYear - currentYear;
  const annualCanon = input.parse.annualCanon;
  const riskFlag = riskFor(status, yearsRemaining, input.warnYears);
  const verdict = buildVerdict(
    status,
    endYear,
    yearsRemaining,
    annualCanon,
    input.warnYears,
  );

  const haystack = `${input.address} ${input.city ?? ""}`.toLowerCase();
  const isAmsterdam = /amsterdam/.test(haystack) && ownershipType === "leasehold";

  let crossCheck: string | null = null;
  let sources: ErfpachtAssessment["sources"] = [];
  if (isAmsterdam) {
    const result = await amsterdamCrossCheck(input.address);
    crossCheck = result.text;
    sources = result.sources;
  }

  return {
    ownershipType,
    status,
    endDate: input.parse.endDate,
    yearsRemaining,
    annualCanon,
    verdict,
    riskFlag,
    amsterdamCrossCheck: crossCheck,
    sources,
  };
}
