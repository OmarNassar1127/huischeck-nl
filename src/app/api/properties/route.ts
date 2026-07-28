import { after, type NextRequest } from "next/server";
import {
  insertProperty,
  listPropertySummaries,
  type NewPropertyInput,
} from "@/db/property-repo";
import { errorResponse, fail, ok, readJson } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { oneOf, toNumberOrNull, toStringOrNull } from "@/lib/coerce";
import { runResearch } from "@/lib/research/pipeline";
import type { ErfpachtStatus, OwnershipType } from "@/lib/types";

export const dynamic = "force-dynamic";

const OWNERSHIP: readonly OwnershipType[] = ["freehold", "leasehold", "unknown"];
const ERFPACHT: readonly ErfpachtStatus[] = [
  "perpetual_bought_off",
  "bought_off_until",
  "annual_canon",
  "not_applicable",
  "unknown",
];

export async function GET() {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  return ok({ properties: listPropertySummaries() });
}

/** Create a property from confirmed facts, then start its research pipeline. */
export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const body = await readJson(request);
  if (!body) return fail("Request body must be a JSON object.");

  const address = toStringOrNull(body.address);
  if (!address) {
    return fail("An address is required to research a property.");
  }

  const erf =
    body.erfpacht && typeof body.erfpacht === "object"
      ? (body.erfpacht as Record<string, unknown>)
      : {};

  // Only keep an http(s) URL — it is later rendered as an <a href>, so a
  // `javascript:`/`data:` URL must never be stored. Cap listing text at the
  // same limit the parser uses so a fat paste can't bloat the row / re-prompt.
  const LISTING_TEXT_MAX = 24000;
  const rawFundaUrl = toStringOrNull(body.fundaUrl);
  const safeFundaUrl =
    rawFundaUrl && /^https?:\/\//i.test(rawFundaUrl) ? rawFundaUrl : "";

  const input: NewPropertyInput = {
    fundaUrl: safeFundaUrl,
    listingText: (toStringOrNull(body.listingText) ?? "").slice(0, LISTING_TEXT_MAX),
    imagePath: toStringOrNull(body.imagePath),
    address,
    postcode: toStringOrNull(body.postcode),
    city: toStringOrNull(body.city),
    price: toNumberOrNull(body.price),
    livingAreaM2: toNumberOrNull(body.livingAreaM2),
    plotAreaM2: toNumberOrNull(body.plotAreaM2),
    bedrooms: toNumberOrNull(body.bedrooms),
    rooms: toNumberOrNull(body.rooms),
    propertyType: toStringOrNull(body.propertyType),
    energyLabel: toStringOrNull(body.energyLabel),
    buildYear: toNumberOrNull(body.buildYear),
    ownershipType: oneOf(body.ownershipType, OWNERSHIP, "unknown"),
    erfpachtStatus: oneOf(erf.status, ERFPACHT, "unknown"),
    erfpachtEndDate: toStringOrNull(erf.endDate),
    erfpachtAnnualCanon: toNumberOrNull(erf.annualCanon),
    erfpachtRawText: toStringOrNull(erf.rawText),
  };

  try {
    const id = insertProperty(input);
    // Runs once, after the response — tied to this request, not a scheduler.
    after(() => runResearch(id));
    return ok({ id }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
