import type { NextRequest } from "next/server";
import { errorResponse, fail, ok, readJson } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { toStringOrNull } from "@/lib/coerce";
import { resolveListingImage } from "@/lib/funda/og-image";
import { fetchListingFromUrl } from "@/lib/gemini/fetch-listing";
import { parseListing } from "@/lib/gemini/parse-listing";

export const dynamic = "force-dynamic";

/**
 * Parse a listing. Primary path: fetch it straight from the Funda URL via
 * Gemini grounding. Fallback: parse text the user pasted manually. The
 * preview photo comes from Funda's og:image (resolveListingImage), fetched
 * in parallel with the facts.
 */
export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const body = await readJson(request);
  if (!body) return fail("Request body must be a JSON object.");

  const fundaUrl = (toStringOrNull(body.fundaUrl) ?? "").trim();
  const manualText = (toStringOrNull(body.listingText) ?? "").trim();

  try {
    // Manual paste wins when the user has actually pasted text.
    if (manualText.length >= 20) {
      const [parsed, suggestedImage] = await Promise.all([
        parseListing({ fundaUrl, listingText: manualText }),
        resolveListingImage(fundaUrl),
      ]);
      return ok({
        parsed,
        listingText: manualText,
        suggestedImage,
        source: "manual",
      });
    }

    if (!fundaUrl) {
      return fail("Paste a Funda URL to research a property.");
    }
    if (!/^https?:\/\//i.test(fundaUrl)) {
      return fail("That does not look like a valid URL.");
    }

    // URL path — Gemini grounding fetches the listing as plain text, then a
    // separate structured call parses it (the two never mix reliably).
    const fetched = await fetchListingFromUrl(fundaUrl);
    if (!fetched.retrieved) {
      return ok({
        needsManualText: true,
        message:
          "Couldn't read that listing from the URL automatically — Funda may have blocked it. Paste the listing text below instead.",
      });
    }

    // Facts parsing and the preview-image fetch are independent — run together.
    const [parsed, suggestedImage] = await Promise.all([
      parseListing({ fundaUrl, listingText: fetched.text }),
      resolveListingImage(fundaUrl),
    ]);

    return ok({
      parsed,
      listingText: fetched.text,
      suggestedImage,
      sources: fetched.sources,
      source: "url",
    });
  } catch (err) {
    return errorResponse(err);
  }
}
