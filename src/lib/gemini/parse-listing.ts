import { Type, type Schema } from "@google/genai";
import { oneOf, toNumberOrNull, toStringOrNull } from "@/lib/coerce";
import { generateJson } from "@/lib/gemini/client";
import type { ErfpachtStatus, OwnershipType, ParsedListing } from "@/lib/types";

const OWNERSHIP_VALUES: readonly OwnershipType[] = [
  "freehold",
  "leasehold",
  "unknown",
];

const ERFPACHT_VALUES: readonly ErfpachtStatus[] = [
  "perpetual_bought_off",
  "bought_off_until",
  "annual_canon",
  "not_applicable",
  "unknown",
];

const ERFPACHT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    status: { type: Type.STRING, enum: [...ERFPACHT_VALUES] },
    endDate: {
      type: Type.STRING,
      nullable: true,
      description: "End date or year of the current erfpacht period, as written.",
    },
    annualCanon: {
      type: Type.NUMBER,
      nullable: true,
      description: "Annual canon in EUR, if a periodic canon is being paid.",
    },
    rawText: {
      type: Type.STRING,
      nullable: true,
      description:
        "The verbatim eigendomssituatie / erfpacht sentence(s) only — short, never the whole listing.",
    },
  },
  required: ["status", "endDate", "annualCanon", "rawText"],
};

const PARSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    address: { type: Type.STRING, nullable: true },
    postcode: { type: Type.STRING, nullable: true },
    city: { type: Type.STRING, nullable: true },
    price: {
      type: Type.NUMBER,
      nullable: true,
      description: "Asking price (vraagprijs) in EUR.",
    },
    livingAreaM2: { type: Type.NUMBER, nullable: true },
    plotAreaM2: { type: Type.NUMBER, nullable: true },
    bedrooms: { type: Type.NUMBER, nullable: true },
    rooms: { type: Type.NUMBER, nullable: true },
    propertyType: { type: Type.STRING, nullable: true },
    energyLabel: { type: Type.STRING, nullable: true },
    buildYear: { type: Type.NUMBER, nullable: true },
    ownershipType: { type: Type.STRING, enum: [...OWNERSHIP_VALUES] },
    erfpacht: ERFPACHT_SCHEMA,
    missing: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Human-readable labels of facts genuinely absent from the text.",
    },
    notes: { type: Type.STRING, nullable: true },
  },
  required: [
    "address",
    "postcode",
    "city",
    "price",
    "livingAreaM2",
    "plotAreaM2",
    "bedrooms",
    "rooms",
    "propertyType",
    "energyLabel",
    "buildYear",
    "ownershipType",
    "erfpacht",
    "missing",
    "notes",
  ],
};

const SYSTEM = `You parse Dutch residential property listings that a buyer copied off Funda.
You receive the listing's free text — usually the description plus the "Kenmerken",
"Overdracht" and "Bouw" sections. Extract the facts into the given JSON schema.

Hard rules:
- Extract ONLY what is explicitly present. Never guess or infer a value that is not
  stated. If a field is not in the text, set it to null.
- For every field left null because it was absent, add a short human-readable label
  to "missing" (e.g. "asking price", "energy label", "build year",
  "eigendomssituatie / erfpacht").
- price: asking price (vraagprijs) in euros, as a plain number.
- livingAreaM2: woonoppervlakte ("wonen"). plotAreaM2: perceeloppervlakte ("perceel").
- bedrooms: "slaapkamers". rooms: total "kamers".
- energyLabel: e.g. A, A+, A++++, B ... G.
- buildYear: "bouwjaar".
- propertyType: e.g. "Appartement", "Tussenwoning", "Hoekwoning", "Vrijstaande woning".
- ownershipType: "freehold" if it states eigen grond / volle eigendom; "leasehold" if
  it mentions erfpacht; "unknown" if the eigendomssituatie is not stated at all.
- erfpacht.status:
  * "not_applicable" — eigen grond / freehold.
  * "perpetual_bought_off" — canon eeuwigdurend afgekocht.
  * "bought_off_until" — afgekocht until a specific date/year.
  * "annual_canon" — a periodic canon is being paid.
  * "unknown" — erfpacht is involved but details are unclear, or eigendom is absent.
- erfpacht.endDate: the date/year the current erfpacht period ends, copied as written.
- erfpacht.annualCanon: annual canon amount in euros, if stated.
- erfpacht.rawText: copy ONLY the eigendom / erfpacht sentence(s) verbatim —
  short, never the whole listing.
- notes: optionally flag anything ambiguous, in one short sentence.
Keep every field concise. Respond with compact JSON only.`;

function normalizeParsed(raw: ParsedListing): ParsedListing {
  const erf = raw.erfpacht ?? {
    status: "unknown",
    endDate: null,
    annualCanon: null,
    rawText: null,
  };
  return {
    address: toStringOrNull(raw.address),
    postcode: toStringOrNull(raw.postcode),
    city: toStringOrNull(raw.city),
    price: toNumberOrNull(raw.price),
    livingAreaM2: toNumberOrNull(raw.livingAreaM2),
    plotAreaM2: toNumberOrNull(raw.plotAreaM2),
    bedrooms: toNumberOrNull(raw.bedrooms),
    rooms: toNumberOrNull(raw.rooms),
    propertyType: toStringOrNull(raw.propertyType),
    energyLabel: toStringOrNull(raw.energyLabel),
    buildYear: toNumberOrNull(raw.buildYear),
    ownershipType: oneOf(raw.ownershipType, OWNERSHIP_VALUES, "unknown"),
    erfpacht: {
      status: oneOf(erf.status, ERFPACHT_VALUES, "unknown"),
      endDate: toStringOrNull(erf.endDate),
      annualCanon: toNumberOrNull(erf.annualCanon),
      rawText: toStringOrNull(erf.rawText),
    },
    missing: Array.isArray(raw.missing)
      ? raw.missing.map((x) => String(x)).filter((x) => x.trim() !== "")
      : [],
    notes: toStringOrNull(raw.notes),
  };
}

/** Parse the listing text into structured facts. */
export async function parseListing(input: {
  fundaUrl: string;
  listingText: string;
}): Promise<ParsedListing> {
  // Cap the input — a real listing is a few KB; anything bigger is page cruft
  // and only risks a runaway response.
  const text = input.listingText.trim().slice(0, 24000);
  const prompt = `Funda URL: ${input.fundaUrl.trim() || "(not provided)"}

Listing text:
"""
${text}
"""`;

  const raw = await generateJson<ParsedListing>({
    system: SYSTEM,
    prompt,
    schema: PARSE_SCHEMA,
  });
  return normalizeParsed(raw);
}
