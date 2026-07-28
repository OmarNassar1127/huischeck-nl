import { Type, type Schema } from "@google/genai";
import { generateJson } from "@/lib/gemini/client";
import type {
  AmenityResult,
  CommuteResult,
  ConditionAssessment,
  ErfpachtAssessment,
  FinanceBlock,
  GateStatus,
  NeighbourhoodResearch,
  ScoreBreakdown,
  Verdict,
} from "@/lib/types";

export interface ReportFacts {
  address: string;
  price: number | null;
  livingAreaM2: number | null;
  bedrooms: number | null;
  propertyType: string | null;
  energyLabel: string | null;
  buildYear: number | null;
}

export interface ReportInput {
  verdict: Verdict;
  gateStatus: GateStatus;
  facts: ReportFacts;
  commutes: CommuteResult[];
  erfpacht: ErfpachtAssessment;
  neighbourhood: NeighbourhoodResearch;
  amenities: AmenityResult[];
  score: ScoreBreakdown;
  /** The makelaar's own description of the property, paraphrased — gives
   *  the report substantive material for the "facts" section beyond the
   *  structured numbers. May be null/empty if the listing couldn't be read. */
  listingText: string | null;
  /** Deterministic affordability assessment + starterslening lookup. Optional:
   *  null/absent when finance isn't configured in Settings (the deterministic
   *  fallback narrative never depends on it). */
  finance?: FinanceBlock | null;
  /** The condition & renovation read: renovation level + computed € range,
   *  keep-list and quoted red flags. Optional: null/absent when the read
   *  failed (the deterministic fallback narrative never depends on it). */
  condition?: ConditionAssessment | null;
}

export interface ReportNarrative {
  verdictLine: string;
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
}

const SECTIONS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    facts: { type: Type.STRING },
    commute: { type: Type.STRING },
    erfpacht: { type: Type.STRING },
    neighbourhood: { type: Type.STRING },
    amenities: { type: Type.STRING },
    score: { type: Type.STRING },
  },
  required: ["facts", "commute", "erfpacht", "neighbourhood", "amenities", "score"],
};

const REPORT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    verdictLine: {
      type: Type.STRING,
      description: "One punchy sentence the report leads with.",
    },
    gateSummary: {
      type: Type.STRING,
      description: "One or two sentences on the hard commute gates (pass/fail).",
    },
    sections: SECTIONS_SCHEMA,
    bottomLine: {
      type: Type.STRING,
      description:
        "Tight 3-5 sentence wrap-up: viability + affordability, then briefly the main thing to watch, anything fishy in the listing, and what's included/overname — only what's notable.",
    },
  },
  required: ["verdictLine", "gateSummary", "sections", "bottomLine"],
};

const SYSTEM = `You write a concise, honest property due-diligence report for a
buyer in the Netherlands. You are given structured research data as JSON,
plus \`listingText\` — the makelaar's own description of the property,
paraphrased into the model's own words.

Rules:
- Lead with the verdict — verdictLine must read like a clear human judgement.
- Be specific: cite the actual numbers from the data (minutes, euros, m²,
  ratings), AND, for the property itself, the substantive details from
  \`listingText\` (recent renovations, layout, garden orientation, parking,
  VvE, oplevering, etc.).
- NEVER invent data. If a value is null or a field says research was
  unavailable, state plainly that it "couldn't be determined" — don't paper
  over it. If \`listingText\` is null/empty, fall back to the structured
  numbers only and say nothing about layout / renovations.
- Treat \`listingText\` as description, not measurement. Marketing adjectives
  ("ruim", "lichtdoorlatend") are signals about how it's presented, not
  verified facts — reflect them without embellishing.
- \`finance\` (when present) is a deterministic affordability assessment:
  max mortgage, total budget, own money required, NHG, startersvrijstelling
  and a gemeente starterslening lookup. You MAY weave affordability into
  verdictLine and bottomLine when it is decisive (clearly within budget,
  clearly over, or a notably large own-money requirement). Its numbers are
  computed facts — quote them exactly as given, never recompute, round
  differently or alter them. The starterslening result is an unverified
  indication ("confirm with the gemeente"). If \`finance\` is null or
  absent, say nothing about affordability.
- \`condition\` (when present) is a condition & renovation read: a renovation
  \`level\` with \`drivers\`, a deterministic cost \`estimate\` (low–high €),
  a \`keepList\` of included / overname / seller-takes items, and a
  \`redFlags\` list. You MAY mention condition, the renovation level or a red
  flag in verdictLine, "facts" or bottomLine when it is decisive (a real
  fixer-upper, a notably large renovation budget, a serious flag). The
  renovation € range and ANY figure under \`condition\` are computed facts —
  quote them exactly as given, never recompute or invent a number; if the
  estimate is undetermined, say the renovation cost couldn't be determined.
  Red flags are UNVERIFIED reads of softened wording — present them as "worth
  checking" and tell the buyer to verify with the makelaar / on the Lijst van
  zaken, never as established fact. If \`condition\` is null or absent, say
  nothing about condition or renovation.
- A failed hard gate is a dealbreaker — say so directly in gateSummary
  and bottomLine. A hard gate fails when (a) any commute exceeds its
  limit, or (b) neighbourhood safety is rated ≤ 2/5 ("active documented
  safety problems"). Name the specific dealbreaker; do not generalise.
- Plain English, direct, no marketing fluff. Each section 2-5 sentences;
  "facts" may run a little longer when \`listingText\` is substantive.
- "facts": when \`listingText\` is available, make this a substantive
  description of the property — character, condition, indeling, garden,
  parking, VvE — not just a re-statement of the JSON numbers.
- "commute": walk through the gate results location by location.
- "erfpacht": clearly state freehold vs leasehold and the cost/risk.
  Framing: eigen grond (freehold) is ideal; erfpacht eeuwigdurend afgekocht
  is nearly as good (paid off forever); afgekocht with a long remaining
  period (well beyond ~30 years) is acceptable; a short remaining period
  or an ongoing annual canon is the real concern.
- "score": explain what pushed the score up or down.
- "bottomLine": a tight closing summary — DO NOT pad it. Lead with viability +
  affordability, then, only when there is something worth saying, briefly cover:
  the single most important thing to pay attention to (a red flag or condition
  concern, in plain words); anything that read as fishy or evasive in the
  listing's own wording; and a quick note on what you'd get to keep / what is
  offered for overname (from \`condition.keepList\`). Pick the standouts — never
  list everything — and keep the whole thing to a few sentences. When there's
  nothing notable on a point, simply leave it out.
Respond with JSON only.`;

/** Write the narrative report from the assembled research data. */
export async function writeReport(input: ReportInput): Promise<ReportNarrative> {
  // The writer never uses coordinates — drop them (and pretty-print padding) so
  // the prompt stays lean. Amenity lat/lng alone are ~40% of the payload noise.
  const compact = {
    ...input,
    amenities: input.amenities.map(({ lat: _lat, lng: _lng, ...rest }) => rest),
  };
  const prompt = `Verdict (already decided): ${input.verdict}
Hard gate status: ${input.gateStatus}

Research data (JSON):
${JSON.stringify(compact)}`;

  return generateJson<ReportNarrative>({
    system: SYSTEM,
    prompt,
    schema: REPORT_SCHEMA,
  });
}
