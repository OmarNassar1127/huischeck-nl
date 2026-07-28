import { Type, type Schema } from "@google/genai";
import { clampInt, toStringOrNull } from "@/lib/coerce";
import { describeError } from "@/lib/errors";
import { generateGrounded, generateJson } from "@/lib/gemini/client";
import type { NeighbourhoodResearch } from "@/lib/types";

const RESEARCH_SYSTEM = `You research Dutch neighbourhoods (buurten/wijken) for a
home-buyer who needs the BALANCED picture — including what would make them
hesitate, not a marketing summary.

Use Google Search and the URL context tool aggressively. Search both for the
positives AND for recent incidents, overlast, drugs, schietpartijen,
ondermijning, jeugdoverlast and reputational concerns. Search at multiple
grain levels: street, buurt, wijk, AND the broader city/stadsdeel name
(e.g. "Almere Poort" or "Amsterdam-Zuidoost"), because city-level reputation
shapes a buurt's lived safety even when its own statistics look fine.

Anchor your safety read on the LAST 12-18 MONTHS of evidence. Historical
politie.nl / CBS figures lag the on-the-ground situation by 1-3 years — a
neighbourhood that looks OK in older statistics can already have a
deteriorating trend. Specifically check:
- Recent Dutch news for incidents by buurt, wijk and city name (AD, NRC,
  Parool, NOS, RTV regional).
- politie.nl crime figures AND the TREND (rising / stable / falling), not
  just the absolute number.
- Leefbaarometer score AND its recent change.
- Lived-reputation signals (Reddit r/thenetherlands, local forums, Funda Q&A).

If recent news flags rising concerns or specific incidents, say so plainly,
even when older statistics still look fine. Never let an upbeat tone (new
development, modern, family-oriented) override evidence of current safety
issues.

Always keep "I could not find data" distinct from "I found data and it is
genuinely good." Never invent statistics; quote the figures and dates you
actually found.

Assess for the specific buyers you are told about, and when they have or
want children, also weigh child-safety (traffic on surrounding streets,
the area's reputation for families).`;

const EXTRACT_SYSTEM = `You extract structured fields from a neighbourhood
research write-up.

You may be given SEVERAL independent research passes over the same buurt.
Evidence found in ANY pass counts: a pass that found nothing does not veto a
dated finding in another pass — searches miss things, they do not invent
them. Rate on the union of the findings.

safetyRating is an integer 1-5, calibrated like this:
  5 — established, low-crime area; no current concerns or escalation.
  4 — generally good; only minor / normal urban issues.
  3 — mixed picture, OR a previously fine area with concerning recent trends.
  2 — active, documented safety problems (drugs, repeat incidents, ondermijning).
  1 — avoid; serious ongoing issues.

Downgrades must be EVIDENCE-WEIGHED, not reflexive. For each incident or
concern in the write-up, weigh three things:
  - SEVERITY: a shooting, fatal violence, drug house or ondermijning is
    serious; bike theft, occasional jeugdoverlast or one-off minor vandalism
    is normal urban background and on its own does NOT drop a 4.
  - RECENCY: only incidents dated within roughly the last 18 months count as
    current. An incident with NO date in the write-up counts as reputation,
    not as a confirmed recent incident.
  - PROXIMITY: the incident must be in or immediately adjacent to the buurt/
    wijk itself. City-level reputation colours the picture but does not by
    itself cap the rating.
Then apply:
  - A serious incident within ~18 months in or next to the buurt → 3 or lower.
  - Repeat/structural problems or a documented rising trend → 2 or lower.
  - Only undated anecdotes, minor background nuisance, or incidents elsewhere
    in the city → the statistics and trend decide; 4 is allowed.
Upbeat language about housing, schools or modernity does NOT raise the
rating; only evidence about safety itself does. The same evidence must always
produce the same rating — do not swing on tone.

safetyNote MUST name the decisive evidence with its date and place (e.g.
"shooting on the Pianoweg near the station, May 2026") so the buyer can see
exactly why the rating is what it is — never a vague "sporadic incidents".

seriousRecentIncident is a strict boolean: true when ANY pass names a
SERIOUS incident (shooting, stabbing, fatal violence, drug house,
ondermijning) that is dated within roughly the last 18 months AND located in
or immediately adjacent to the buurt/wijk — "near the station", "walking
distance", "in de wijk" and a named street in the wijk all count. The
buurt's own station and its surroundings are part of the buurt for this
purpose. A shooting or stabbing is ALWAYS serious. It stays true even when
the incident was ISOLATED and the area is otherwise quiet — "isolated but
serious" is exactly what this flag expresses; do NOT set it false because
the area is otherwise safe, the incident seems a one-off, or it happened at
the station rather than a residential street. False only for: undated
anecdotes, minor nuisance, or incidents elsewhere in the city.
(The rating cap for this is enforced in code — report the fact honestly.)

livabilityRating is also 1-5 (5 = excellent leefbaarheid).

Write summary, safetyNote and profile in English (the report is in English);
keep Dutch terms like jeugdoverlast or ondermijning where natural.

If the write-up did not establish a rating, return null. Never inflate.`;

const EXTRACT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    buurt: {
      type: Type.STRING,
      nullable: true,
      description: "Name of the buurt/wijk the address sits in.",
    },
    safetyRating: {
      type: Type.INTEGER,
      nullable: true,
      description:
        "1-5 overall safety, calibrated against the system prompt's anchors. Weigh severity, recency (~18 months, dated) and proximity to the buurt: a serious dated incident in/next to the buurt caps at 3, repeat/structural problems at 2; minor background nuisance or undated anecdotes alone do not drop a 4. Never inflate to match upbeat language.",
    },
    livabilityRating: {
      type: Type.INTEGER,
      nullable: true,
      description: "1-5, where 5 = excellent leefbaarheid.",
    },
    seriousRecentIncident: {
      type: Type.BOOLEAN,
      description:
        "true ONLY for a serious incident (shooting, fatal violence, drug house, ondermijning) dated within ~18 months, in or immediately adjacent to the buurt (near the local station counts). Undated anecdotes or minor nuisance → false.",
    },
    summary: { type: Type.STRING, description: "2-3 sentence neighbourhood overview." },
    safetyNote: {
      type: Type.STRING,
      description:
        "1-2 sentences on safety — crime/theft and, where relevant, how safe it is for children.",
    },
    profile: {
      type: Type.STRING,
      description: "1-2 sentences on who lives there and the general profile.",
    },
  },
  required: [
    "buurt",
    "safetyRating",
    "livabilityRating",
    "seriousRecentIncident",
    "summary",
    "safetyNote",
    "profile",
  ],
};

interface ExtractShape {
  buurt: string | null;
  safetyRating: number | null;
  livabilityRating: number | null;
  seriousRecentIncident: boolean;
  summary: string;
  safetyNote: string;
  profile: string;
}

function unavailable(
  error: string,
  sources: NeighbourhoodResearch["sources"],
): NeighbourhoodResearch {
  return {
    available: false,
    buurt: null,
    safetyRating: null,
    livabilityRating: null,
    summary: "",
    safetyNote: "",
    profile: "",
    sources,
    error,
  };
}

/** Research the buurt: safety, livability and general profile. */
export async function researchNeighbourhood(input: {
  address: string;
  postcode: string | null;
  city: string | null;
  householdContext: string;
}): Promise<NeighbourhoodResearch> {
  const locationLine = [input.address, input.postcode, input.city]
    .filter((x): x is string => Boolean(x && x.trim()))
    .join(", ");
  const buyers = input.householdContext.trim() || "A general home-buyer.";

  const researchPrompt = `Research the neighbourhood for this address: ${locationLine}.

The buyers: ${buyers}

Cover, with concrete evidence (figures + recent dates):

1. Which buurt/wijk this address is in.

2. SAFETY — anchored on the most recent 12-18 months of evidence.
   Required, in this order:
   a. RECENT INCIDENTS — search news by buurt, wijk AND city name, plus
      obvious landmarks (the local station, shopping centre). Note any
      shootings, drug houses, ondermijning, jeugdoverlast, repeat overlast,
      or rising-crime reporting. EVERY incident you mention must carry its
      month + year and location — an incident you cannot date is reputation,
      not a confirmed incident, and must be labelled as such.
   b. politie.nl figures with their TREND (rising / stable / falling), not
      just the latest number.
   c. The buurt's lived reputation (recent news, local forums, Reddit).
   d. When the buyers have or want children: traffic safety on surrounding
      streets, and the area's reputation for families.
   Then, in a clearly labelled paragraph "Concerns:", list every safety
   concern you actually found. If you genuinely found none, write
   "Concerns: none found in the last 12-18 months." Do NOT paper over real
   issues with "modern, family-oriented" framing.

3. Family suitability — playgrounds, green space, schools and daycare
   nearby; settled family area or more transient.

4. Leefbaarheid — Leefbaarometer score AND its recent change.

5. General profile — who lives there, housing stock, amenities, the vibe.

End with:
- One line on safety that REFLECTS the recent trend, not just the historical
  baseline. If you found recent concerns, the line must say so.
- One line on livability.

Be explicit about what you found versus what you could not determine. Never
invent statistics.`;

  // Grounded search retrieval is stochastic — a single pass can miss a recent
  // incident entirely (observed live: 1 of 3 runs missed a station shooting
  // and asserted "no incidents documented"). Three parallel passes make a
  // miss require three independent search failures; the extractor rates on
  // the union of the findings.
  const RESEARCH_PASSES = 3;
  const settled = await Promise.allSettled(
    Array.from({ length: RESEARCH_PASSES }, () =>
      generateGrounded({ system: RESEARCH_SYSTEM, prompt: researchPrompt }),
    ),
  );
  const passes = settled
    .filter(
      (s): s is PromiseFulfilledResult<Awaited<ReturnType<typeof generateGrounded>>> =>
        s.status === "fulfilled",
    )
    .map((s) => s.value)
    .filter((g) => g.text.trim());
  if (passes.length === 0) {
    const rejected = settled.find(
      (s): s is PromiseRejectedResult => s.status === "rejected",
    );
    return unavailable(
      rejected
        ? describeError(rejected.reason)
        : "Neighbourhood research returned no text.",
      [],
    );
  }

  const combinedText = passes
    .map((g, i) => `--- RESEARCH PASS ${i + 1} of ${passes.length} ---\n${g.text.slice(0, 8000)}`)
    .join("\n\n");
  // Merge the passes' sources, deduped by uri/title.
  const seenSource = new Set<string>();
  const sources: NeighbourhoodResearch["sources"] = [];
  for (const g of passes) {
    for (const s of g.sources) {
      const key = s.uri || s.title;
      if (key && seenSource.has(key)) continue;
      if (key) seenSource.add(key);
      sources.push(s);
    }
  }

  let extracted: ExtractShape;
  try {
    extracted = await generateJson<ExtractShape>({
      system: EXTRACT_SYSTEM,
      prompt: `Neighbourhood research write-ups (${passes.length} independent passes):\n"""\n${combinedText}\n"""`,
      schema: EXTRACT_SCHEMA,
    });
  } catch {
    // The research itself succeeded — keep its prose even if extraction failed.
    return {
      available: true,
      buurt: null,
      safetyRating: null,
      livabilityRating: null,
      summary: passes[0]?.text.slice(0, 700) ?? "",
      safetyNote: "",
      profile: "",
      sources,
      error: null,
    };
  }

  // The ≤3 cap for a serious, dated, nearby incident is enforced HERE, not by
  // the extraction model — the live calibration runs showed the model finding
  // a shooting near the station and still returning a 4 on some runs. The
  // model only judges the FACT (seriousRecentIncident); code applies the rule.
  let safetyRating = clampInt(extracted.safetyRating, 1, 5);
  if (extracted.seriousRecentIncident === true && safetyRating !== null) {
    safetyRating = Math.min(safetyRating, 3);
  }

  return {
    available: true,
    buurt: toStringOrNull(extracted.buurt),
    safetyRating,
    livabilityRating: clampInt(extracted.livabilityRating, 1, 5),
    summary: extracted.summary?.trim() ?? "",
    safetyNote: extracted.safetyNote?.trim() ?? "",
    profile: extracted.profile?.trim() ?? "",
    sources,
    error: null,
  };
}
