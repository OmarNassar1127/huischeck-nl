// Condition & renovation read. A NON-GROUNDED structured (multimodal) Gemini
// call over the stored listing text + parsed facts and, when available, the
// harvested gallery photos as inline image parts. The model picks the
// renovation LEVEL and which item costs apply, quotes any red-flag phrases, and
// lists indicative keep-items — but never produces euros: the € range is
// attached in code by estimateRenovation(). Non-fatal, mirroring
// neighbourhood.ts: a failed read returns { available:false }, never throws.

import { Type, type Schema } from "@google/genai";
import { BROWSER_USER_AGENT } from "@/lib/constants";
import { oneOf, toStringOrNull } from "@/lib/coerce";
import { describeError } from "@/lib/errors";
import { generateJsonMultimodal, type InlineImage } from "@/lib/gemini/client";
import type { ListingImage } from "@/lib/funda/og-image";
import { estimateRenovation } from "@/lib/research/renovation";
import {
  RENOVATION_ITEMS,
  RENOVATION_LEVELS,
  type ConditionAssessment,
  type KeepDisposition,
  type KeepItem,
  type RedFlag,
  type RenovationItem,
  type RenovationLevel,
} from "@/lib/types";

/** Cap on images fed to the model — matches the harvester's ceiling.
 *  flash-lite vision tokens are cheap enough at ~40 photos to be worth the
 *  extra signal for the renovation estimate. */
const MAX_VISION_IMAGES = 50;
/** Per-image fetch budget (bytes). A width=1080 Funda jpg is ~150–400 KB. */
const MAX_IMAGE_BYTES = 3_000_000;

const SYSTEM = `You assess the CONDITION of a Dutch home for a buyer, from its
listing text and (when given) its photos. You are cautious and evidence-based.

Dutch makelaars sometimes slip digitally staged or AI-generated "impression"
renders into the gallery — a furnished or modernised version of a room, at times
placed right next to the real photo of that same empty or dated room. Judge the
home's CURRENT condition only from photos that show its actual state. When a
photo looks like a staged render (too-perfect lighting, showroom styling, a
polished twin of an otherwise empty or dated room), do NOT count its kitchen,
bathroom or finishes as already existing — if anything, an empty or dated twin
of a rendered room is evidence the work is NOT yet done.

Produce three things:

1. renovationLevel — one of:
   move_in_ready (instapklaar, recently renovated, nothing needed),
   cosmetic (opfrisbeurt: paint, floors, minor finishing only),
   modernise (gedeeltelijk: dated kitchen and/or bathroom, some installations),
   major (volledig: most rooms + installations need doing),
   structural (fundering / casco / serious structural work implicated).
   Base it on real signals: a dated kitchen/bathroom visible in photos, energy
   label E/F/G, single glazing, build year, words like "opknapper",
   "instapklaar", "gerenoveerd in <year>", "fundering", "casco". List those
   signals in "drivers". Do NOT invent signals you cannot see.
   Calibration — pick the LOWEST level the evidence supports:
   - major needs INSTALLATION-level evidence (old elektra, leidingen,
     verwarming, poor energy label) or most rooms needing rebuilding, not just
     missing finishes. A recent energy label (A/B) is counter-evidence: the
     installations are then likely fine.
   - Empty, unfurnished or stripped rooms (bare floors, walls needing
     plaster/paint, removed floor coverings) are normal for a Dutch sale and
     point to cosmetic or modernise, not major.
   - Consistency: if the only renovationItems you flag are kitchen and/or
     bathroom, the level is at most modernise — "kluswoning" wording alone
     does not make it major.
   - IGNORE the garden/tuin (overgrown, dated bestrating, old schutting —
     taste and maintenance, not renovation): it never affects renovationLevel
     or renovationItems. Only mention the garden when the plot boundary is
     genuinely broken/open and must be enclosed.
   - The buyers do NOT want vloerverwarming (underfloor heating): never treat
     its absence as work needed, a driver, or a reason to raise the level.

2. renovationItems — which of these discrete works the home plausibly needs,
   as a subset of: kitchen, bathroom, insulation, roof, electrics. Only include
   an item when the text or a photo gives a real reason (dated/absent kitchen,
   old bathroom, poor energy label / single glazing → insulation, visibly old
   roof, knob-and-tube / clearly old elektra). Empty list is fine.

3. redFlags — things in the DESCRIPTION worth pausing on. You MUST quote the
   exact triggering phrase from the listing text in "phrase" — never paraphrase
   or invent it; if you cannot quote it, do not raise the flag. Catch:
   euphemisms (opknapper, beleggers opgelet, knus, gezellig compact),
   disclaimer clauses (ouderdomsclausule, asbestclausule,
   niet-zelfbewoningsclausule), "verkoop in huidige staat" / as-is,
   no-viewing / loting / inschrijving, damp/vocht or foundation/fundering hints,
   an erfpacht canon, an inactive/absent VvE, and LEASED solar panels
   (zonnepanelen via huur/lease). severity: low | medium | high. A genuinely
   clean description → an EMPTY redFlags list (not a failure).

4. keepList — items the description says STAY / are included (kitchen, white
   goods, floor covering, curtains/blinds, lamps, shed, solar panels), items
   offered for OVERNAME ("in overleg", "tegen overname"), and items the SELLER
   TAKES. disposition: stays | overname | sellerTakes. Mark leasedSolar true on
   any solar-panel item that appears LEASED rather than owned. This is
   indicative only — the Lijst van zaken is authoritative. Keep it short.

NEVER output money — costs are computed elsewhere. NEVER claim a structural
defect from a photo you cannot actually see. Quote, don't guess.`;

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    renovationLevel: {
      type: Type.STRING,
      description:
        "One of move_in_ready | cosmetic | modernise | major | structural.",
    },
    renovationDrivers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "The concrete signals behind the level. May be empty.",
    },
    renovationItems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Subset of kitchen | bathroom | insulation | roof | electrics. May be empty.",
    },
    redFlags: {
      type: Type.ARRAY,
      description: "Empty when the description is genuinely clean.",
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING, description: "low | medium | high" },
          phrase: {
            type: Type.STRING,
            description: "The EXACT quoted wording from the listing.",
          },
          concern: { type: Type.STRING, description: "Why it matters, plainly." },
          verify: { type: Type.STRING, description: "What to check or ask." },
        },
        required: ["severity", "phrase", "concern", "verify"],
      },
    },
    keepList: {
      type: Type.ARRAY,
      description: "Indicative included / overname / seller-takes items.",
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          disposition: {
            type: Type.STRING,
            description: "stays | overname | sellerTakes",
          },
          leasedSolar: {
            type: Type.BOOLEAN,
            nullable: true,
            description: "true = solar panels that appear LEASED, not owned.",
          },
        },
        required: ["name", "disposition"],
      },
    },
  },
  required: [
    "renovationLevel",
    "renovationDrivers",
    "renovationItems",
    "redFlags",
    "keepList",
  ],
};

interface ConditionShape {
  renovationLevel: string;
  renovationDrivers: string[];
  renovationItems: string[];
  redFlags: {
    severity: string;
    phrase: string;
    concern: string;
    verify: string;
  }[];
  keepList: { name: string; disposition: string; leasedSolar?: boolean }[];
}

export interface ConditionInput {
  listingText: string | null;
  buildYear: number | null;
  energyLabel: string | null;
  livingM2: number | null;
  price: number | null;
  images: ListingImage[];
}

function unavailable(error: string, photosConsidered = 0): ConditionAssessment {
  return {
    available: false,
    keepList: [],
    renovation: null,
    redFlags: [],
    photosConsidered,
    error,
  };
}

/**
 * Rewrite a Funda gallery URL to the ~1080px variant to keep image tokens sane.
 * Falls back to the URL as-is if it doesn't match the known pattern.
 */
function to1080(url: string): string {
  const m = /^(https:\/\/cloud\.funda\.nl\/valentina_media\/\d+\/\d+\/\d+)/.exec(
    url,
  );
  return m && m[1] ? `${m[1]}.jpg?options=width=1080` : url;
}

/** Fetch one image and base64-encode it; null on any failure (never throws). */
async function fetchInline(url: string): Promise<InlineImage | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
        Referer: "https://www.funda.nl/",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const mimeType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!mimeType.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) return null;
    return { data: Buffer.from(buf).toString("base64"), mimeType };
  } catch {
    return null;
  }
}

function mapKeepList(
  raw: ConditionShape["keepList"],
): KeepItem[] {
  const out: KeepItem[] = [];
  for (const item of raw) {
    const name = toStringOrNull(item.name);
    if (!name) continue;
    const disposition = oneOf<KeepDisposition>(
      item.disposition,
      ["stays", "overname", "sellerTakes"],
      "stays",
    );
    const keep: KeepItem = { name, disposition };
    if (item.leasedSolar === true) keep.leasedSolar = true;
    out.push(keep);
  }
  return out;
}

function mapRedFlags(raw: ConditionShape["redFlags"]): RedFlag[] {
  const out: RedFlag[] = [];
  for (const f of raw) {
    // A red flag without a quoted phrase is dropped — the phrase is the proof.
    const phrase = toStringOrNull(f.phrase);
    const concern = toStringOrNull(f.concern);
    if (!phrase || !concern) continue;
    out.push({
      severity: oneOf(f.severity, ["low", "medium", "high"] as const, "low"),
      phrase,
      concern,
      verify: toStringOrNull(f.verify) ?? "",
    });
  }
  return out;
}

/**
 * Read a property's condition: renovation level + cost range, keep-list and
 * red flags. Uses the listing text + facts and, when present, the photos.
 * Never throws — a failed read returns { available:false } so the caller's
 * Promise.all keeps the rest of the report.
 */
export async function assessCondition(
  input: ConditionInput,
): Promise<ConditionAssessment> {
  const hasText = Boolean(input.listingText && input.listingText.trim());
  if (!hasText && input.images.length === 0) {
    return unavailable(
      "No listing text or photos available to read the condition.",
    );
  }

  // Fetch the (already-validated) gallery photos as inline parts, width=1080,
  // in small concurrent batches (was one-at-a-time, serial on top of the
  // gallery resolve).
  const urls = input.images
    .slice(0, MAX_VISION_IMAGES)
    .map((img) => img.url)
    .filter((u): u is string => Boolean(u));
  const inlineImages: InlineImage[] = [];
  const CONCURRENCY = 6;
  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map((u) => fetchInline(to1080(u))));
    for (const inline of settled) if (inline) inlineImages.push(inline);
  }
  const photosConsidered = inlineImages.length;
  const basedOn: "text" | "text+photos" =
    photosConsidered > 0 ? "text+photos" : "text";

  const facts = [
    input.buildYear !== null ? `Build year: ${input.buildYear}.` : null,
    input.energyLabel ? `Energy label: ${input.energyLabel}.` : null,
    input.livingM2 !== null ? `Living area: ${input.livingM2} m².` : null,
    input.price !== null ? `Asking price: €${input.price}.` : null,
  ]
    .filter((x): x is string => x !== null)
    .join(" ");

  const prompt = `Parsed facts: ${facts || "(none available)"}

Listing description (paraphrased — quote red-flag phrases from THIS text only):
"""
${(input.listingText ?? "(no description text available)").slice(0, 12000)}
"""

${photosConsidered > 0 ? `${photosConsidered} listing photo(s) are attached — use them to judge the condition of the kitchen, bathroom, finishing and (visible) installations.` : "No photos are available — assess from the text only."}`;

  let parsed: ConditionShape;
  try {
    parsed = await generateJsonMultimodal<ConditionShape>({
      system: SYSTEM,
      prompt,
      images: inlineImages,
      schema: SCHEMA,
    });
  } catch (err) {
    // Failed read stays "couldn't read" — distinct from a clean empty result.
    return unavailable(describeError(err), photosConsidered);
  }

  const level = oneOf<RenovationLevel>(
    parsed.renovationLevel,
    RENOVATION_LEVELS,
    "modernise",
  );
  const items: RenovationItem[] = (parsed.renovationItems ?? []).filter(
    (i): i is RenovationItem => RENOVATION_ITEMS.includes(i as RenovationItem),
  );
  const drivers = (parsed.renovationDrivers ?? [])
    .map((d) => toStringOrNull(d))
    .filter((d): d is string => d !== null);

  // The € range comes from CODE, never the model.
  const estimate = estimateRenovation({
    level,
    items,
    livingM2: input.livingM2,
  });

  return {
    available: true,
    keepList: mapKeepList(parsed.keepList ?? []),
    renovation: { level, drivers, items, basedOn, estimate },
    redFlags: mapRedFlags(parsed.redFlags ?? []),
    photosConsidered,
    error: null,
  };
}
