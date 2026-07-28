import { ConfigError } from "@/lib/errors";
import { generateGrounded } from "@/lib/gemini/client";
import type { SourceRef } from "@/lib/types";

export interface UrlFetchResult {
  /** false = the listing genuinely could not be retrieved from the URL. */
  retrieved: boolean;
  /** An own-words factual extraction of the listing, fed to the parser. */
  text: string;
  sources: SourceRef[];
}

const SYSTEM = `You retrieve Dutch property listings from Funda using Google Search
and the URL context tool. You report only facts you actually retrieved — never
invented — and you describe them in your own words, never copying the listing
text verbatim.`;

const NOT_RETRIEVED = "COULD_NOT_RETRIEVE";

/**
 * Fetch a Funda listing from its URL via Gemini grounding and report its facts
 * as plain text in the model's own words. Plain text (not structured JSON, not
 * verbatim) is deliberate: it avoids both the recitation block on verbatim
 * reproduction and the truncation bug when grounding meets responseSchema.
 *
 * The preview photo is NOT sought here — the model only ever guesses image
 * URLs. `resolveListingImage` (funda/og-image.ts) reads Funda's real og:image.
 */
export async function fetchListingFromUrl(url: string): Promise<UrlFetchResult> {
  const prompt = `Open this property listing and report ALL of its substantive
content (not just facts):
${url}

Use the URL context tool to open the page, with Google Search as backup.

Rewrite the listing in your OWN WORDS — do NOT copy the listing text
verbatim — but be COMPREHENSIVE, not summarised. A buyer reading your output
should learn essentially everything the listing tells them about the
property. Preserve every substantive detail the makelaar wrote about.

Structure your output in two parts:

PART 1 — CORE FACTS (one per line, concise):
- Address, postcode, city.
- Asking price (vraagprijs).
- Living area (woonoppervlakte) and plot area (perceeloppervlakte) in m².
- Bedrooms (slaapkamers) and total rooms (kamers).
- Energy label, build year (bouwjaar), property type.
- The eigendom / erfpacht situation: eigen grond vs erfpacht; whether the
  canon is afgekocht (and until when) or paid annually, with any amounts
  or dates.

PART 2 — FULL DESCRIPTION (paraphrased prose, multiple paragraphs):
Walk through what the makelaar actually wrote, covering:
- Character and condition: recent renovations and what was done (kitchen,
  bathroom, isolatie, schilderwerk, dak, kozijnen, …), with years where
  given.
- Indeling — room-by-room layout, floor by floor (begane grond,
  verdieping(en), zolder, kelder, berging).
- Outdoor space — garden orientation, size, features; balcony / terras /
  dakterras; parking arrangement.
- Ligging — what the makelaar says about the neighbourhood, transport
  access, schools, parks, shops nearby.
- Bijzonderheden / Overdracht — VvE details and monthly contribution,
  oplevering, notable terms.

Stay faithful to the makelaar's content. You may reflect their adjectives
("ruim", "lichtdoorlatend") but do NOT embellish or add positives that are
not in the text. If a section is genuinely absent from the listing, omit
it rather than inventing.

If you genuinely could not access the listing, reply with exactly
${NOT_RETRIEVED} and nothing else.`;

  let result;
  try {
    result = await generateGrounded({ system: SYSTEM, prompt });
  } catch (err) {
    if (err instanceof ConfigError) throw err; // missing key — surface it
    return { retrieved: false, text: "", sources: [] };
  }

  const raw = result.text.trim();
  const firstLine = (raw.split("\n")[0] ?? "").trim().toUpperCase();
  if (!raw || firstLine === NOT_RETRIEVED || raw.length < 80) {
    return { retrieved: false, text: "", sources: result.sources };
  }

  return { retrieved: true, text: raw.slice(0, 16000), sources: result.sources };
}
