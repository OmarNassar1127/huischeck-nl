import { Type, type Schema } from "@google/genai";
import { oneOf, toNumberOrNull, toStringOrNull } from "@/lib/coerce";
import { describeError } from "@/lib/errors";
import { generateGrounded, generateJson } from "@/lib/gemini/client";
import type { StartersleningCheck } from "@/lib/types";

// No sensitive personal data ever enters these prompts — only the
// municipality, the asking price and the buyers' city of residence. Incomes
// and birthdates stay inside the deterministic engine.

const RESEARCH_SYSTEM = `You research Dutch municipal starterslening schemes
(SVn starterslening) for a first-time home-buyer.

Municipal context you must apply: Weesp and Driemond are part of gemeente
Amsterdam since 2022 — for an address in Weesp or Driemond, research the
gemeente Amsterdam scheme. More generally, a place name is not always its own
gemeente: map every place (the property's and each buyer's) to the gemeente it
belongs to before comparing them.

Most municipal starterslening schemes require the buyer to ALREADY LIVE in
that gemeente, often for a minimum number of years ("maatschappelijke
binding" / "economische of maatschappelijke binding"). Some accept working in
the gemeente instead. This residency requirement is the single most common
reason an applicant who finds an open scheme still does not qualify, so always
look for it.

Use Google Search and the URL context tool. Prefer the gemeente's own website
and svn.nl over news articles or mortgage-broker blogs. Schemes open, close
and run out of budget regularly, so check that what you find is CURRENT and
not an archived page about a closed scheme.

Always keep "I could not find current information" distinct from "the
gemeente verifiably does not offer one". Never invent amounts or conditions;
quote only figures you actually found, with where you found them.`;

const EXTRACT_SYSTEM = `You extract structured fields from a write-up about a
gemeente's SVn starterslening.

available means: does the gemeente CURRENTLY offer the scheme?
  "yes" — the write-up confirms a currently open scheme.
  "no" — the write-up confirms the gemeente does not offer one (or it is
         verifiably closed / budget exhausted with no reopening).
  "unknown" — the write-up could not establish it either way.

youLikelyQualify means: does THIS household likely qualify, given the residency
requirement and any obvious price/condition mismatch the write-up describes?
  "yes" — the buyers' situation plausibly meets the conditions (residency etc.).
  "no" — the buyers most likely do NOT qualify (e.g. they live in a different
         gemeente than the scheme requires, or the price is clearly outside it).
  "unknown" — it cannot be judged (no residence given, or the rule is unclear).

qualifyReason: one or two plain-English sentences explaining youLikelyQualify in
terms a non-expert gets instantly, naming the buyers' actual situation. Null
only when youLikelyQualify is "unknown" because there is nothing to explain.

Numbers must come from the write-up; if a figure was not found, return null.
Never invent or estimate amounts.`;

const EXTRACT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    available: {
      type: Type.STRING,
      enum: ["yes", "no", "unknown"],
      description: "Does the gemeente currently offer an SVn starterslening?",
    },
    maxPurchasePrice: {
      type: Type.NUMBER,
      nullable: true,
      description: "The scheme's maximum purchase price in EUR, if stated.",
    },
    maxLoan: {
      type: Type.NUMBER,
      nullable: true,
      description: "The scheme's maximum loan amount in EUR, if stated.",
    },
    conditionsSummary: {
      type: Type.STRING,
      nullable: true,
      description:
        "2-3 sentence summary of the conditions and whether budget is still available.",
    },
    priceFitsConditions: {
      type: Type.BOOLEAN,
      nullable: true,
      description:
        "Whether the asking price fits the scheme's conditions; null if that could not be judged.",
    },
    youLikelyQualify: {
      type: Type.STRING,
      enum: ["yes", "no", "unknown"],
      description:
        "Does this household likely qualify, given the residency requirement and any obvious price/condition mismatch?",
    },
    qualifyReason: {
      type: Type.STRING,
      nullable: true,
      description:
        "One or two plain-English sentences explaining the qualify verdict, naming the buyers' situation. Null when nothing to explain.",
    },
  },
  required: [
    "available",
    "maxPurchasePrice",
    "maxLoan",
    "conditionsSummary",
    "priceFitsConditions",
    "youLikelyQualify",
    "qualifyReason",
  ],
};

interface ExtractShape {
  available: string;
  maxPurchasePrice: number | null;
  maxLoan: number | null;
  conditionsSummary: string | null;
  priceFitsConditions: boolean | null;
  youLikelyQualify: string;
  qualifyReason: string | null;
}

function undetermined(
  error: string | null,
  sources: StartersleningCheck["sources"],
  qualifyReason: string | null = null,
): StartersleningCheck {
  return {
    available: "unknown",
    maxPurchasePrice: null,
    maxLoan: null,
    conditionsSummary: null,
    priceFitsConditions: null,
    youLikelyQualify: "unknown",
    qualifyReason,
    sources,
    error,
  };
}

/** Look up whether the property's gemeente currently offers an SVn starterslening. */
export async function checkStarterslening(input: {
  city: string;
  price: number | null;
  /** Where buyer 1 lives now + how long — for the residency check. Low-sensitivity. */
  residence1: string | null;
  /** Where buyer 2 lives now + how long. */
  residence2: string | null;
}): Promise<StartersleningCheck> {
  const priceLine =
    input.price !== null
      ? `The asking price of the property is €${Math.round(input.price).toLocaleString("nl-NL")}.`
      : "The asking price of the property is unknown.";

  const residences = [input.residence1, input.residence2]
    .map((r) => r?.trim())
    .filter((r): r is string => !!r);
  const hasResidence = residences.length > 0;
  const residenceLine = hasResidence
    ? `Where the buyers currently live (city + how long):
${residences.map((r) => `- ${r}`).join("\n")}`
    : "The buyers did not state where they currently live.";

  let grounded;
  try {
    grounded = await generateGrounded({
      system: RESEARCH_SYSTEM,
      prompt: `The property is in: ${input.city} (the Netherlands).
First determine which gemeente this place belongs to — remember that Weesp
and Driemond are part of gemeente Amsterdam since 2022.

${priceLine}

${residenceLine}

Research and answer, citing what you actually found:

1. Does this gemeente CURRENTLY (as of ${new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}) offer an SVn starterslening?
2. The conditions: maximum purchase price, maximum loan amount, whether budget
   is still available, AND the residency / "maatschappelijke binding"
   requirement (must the buyer already live — or work — in the gemeente, and
   for how many years?).
3. The official gemeente or SVn page for the scheme (URL).
4. Given the asking price above, does the property fit the scheme's
   conditions? If the price or a condition is unknown, say you cannot judge.
5. Map each buyer's place of residence above to its gemeente and compare it to
   the property's gemeente. Given the residency requirement, do these specific
   buyers likely qualify? If no residence was stated, say the residency rule
   could not be checked.

Be explicit about what is current versus outdated, and about what you could
not determine. Never invent amounts.`,
    });
  } catch (err) {
    return undetermined(describeError(err), []);
  }

  if (!grounded.text.trim()) {
    return undetermined(
      "Starterslening research returned no text.",
      grounded.sources,
    );
  }

  // When no residence is given the residency rule can't be checked, so the
  // qualify verdict must stay "unknown" with a plain reason — never invented.
  const noResidenceReason =
    "Residency rules couldn't be checked because you haven't set where you live in Settings.";

  let extracted: ExtractShape;
  try {
    extracted = await generateJson<ExtractShape>({
      system: EXTRACT_SYSTEM,
      prompt: `Starterslening research write-up:\n"""\n${grounded.text.slice(0, 12000)}\n"""`,
      schema: EXTRACT_SCHEMA,
    });
  } catch {
    // The research itself succeeded — keep its prose even if extraction failed.
    return {
      ...undetermined(
        null,
        grounded.sources,
        hasResidence ? null : noResidenceReason,
      ),
      conditionsSummary: grounded.text.slice(0, 500),
    };
  }

  const available = oneOf(
    extracted.available,
    ["yes", "no", "unknown"] as const,
    "unknown",
  );
  const maxPurchasePrice = toNumberOrNull(extracted.maxPurchasePrice);

  // Deterministic where possible: when the scheme's price cap and the asking
  // price are both known, the fit is a plain comparison — code decides, not
  // the model. The model's judgement only covers the fuzzier cases.
  let priceFitsConditions =
    typeof extracted.priceFitsConditions === "boolean"
      ? extracted.priceFitsConditions
      : null;
  if (available === "yes" && input.price !== null && maxPurchasePrice !== null) {
    priceFitsConditions = input.price <= maxPurchasePrice;
  }

  // Residency verdict comes from the model's judgement, but is forced to
  // "unknown" when no residence was set — we never assert a qualify verdict
  // we couldn't ground in the buyers' actual situation.
  const youLikelyQualify = hasResidence
    ? oneOf(extracted.youLikelyQualify, ["yes", "no", "unknown"] as const, "unknown")
    : "unknown";
  const qualifyReason = hasResidence
    ? toStringOrNull(extracted.qualifyReason)
    : noResidenceReason;

  return {
    available,
    maxPurchasePrice,
    maxLoan: toNumberOrNull(extracted.maxLoan),
    conditionsSummary: toStringOrNull(extracted.conditionsSummary),
    priceFitsConditions: available === "yes" ? priceFitsConditions : null,
    youLikelyQualify,
    qualifyReason,
    sources: grounded.sources,
    error: null,
  };
}
