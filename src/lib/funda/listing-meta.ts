// Read Funda's "Populariteit" block from a listing: when it was placed on Funda
// ("Aangeboden sinds"), how often it's been viewed (Bekeken) and saved
// (Bewaard).
//
// These are CONVENIENCE / CONTEXT fields — they are NOT the grounded listing
// facts (those come only from the Gemini parse). We read them deterministically
// from the whitelisted preview-crawler page, the SAME sanctioned mechanism the
// card og:image and the gallery harvest already use, so "don't scrape Funda for
// facts" still holds in spirit: no fact the report scores or asserts comes from
// here, and the values are shown as an informational snapshot, never used to
// score the property.
//
// The parse helpers are pure (HTML string in → value out) so they can be unit
// tested without the network; resolveListingMeta just fetches then calls them.
// Nothing in this module ever throws — any failure degrades to a null field.

import { FUNDA_PREVIEW_USER_AGENT } from "@/lib/constants";
import { isFundaUrl } from "@/lib/funda/og-image";
import type { ListingMeta } from "@/lib/types";

const NULL_META: ListingMeta = { listedDate: null, views: null, saved: null };

/**
 * Dutch → numeric month. Funda renders month names in Dutch, capitalised, and
 * the labelled "Aangeboden sinds" value reads "Maand DD, YYYY" (e.g. "Juli 10,
 * 2026"). We map the name to a month number to build a normalised ISO date —
 * there is no locale-free way to parse a Dutch month name otherwise.
 */
const DUTCH_MONTHS: Record<string, number> = {
  januari: 1,
  februari: 2,
  maart: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  augustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  december: 12,
};

function toIso(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Reject a parsed date that is implausible for a "listed on Funda" date:
 * outside 2000–2100, or more than ~2 days in the future. Funda pages carry
 * OTHER future datetimes (open-house slots, etc.), so the future guard stops us
 * mistaking one of those for the listing date.
 */
function isSaneListedDate(iso: string): boolean {
  const t = new Date(`${iso}T00:00:00Z`).getTime();
  if (Number.isNaN(t)) return false;
  const year = Number(iso.slice(0, 4));
  if (year < 2000 || year > 2100) return false;
  const twoDaysMs = 2 * 86_400_000;
  return t <= Date.now() + twoDaysMs;
}

/**
 * The labelled Dutch date in the RSC/JSON payload — the value string right
 * after `"Aangeboden sinds",`, e.g. `"Aangeboden sinds","Juli 10, 2026"`. This
 * is the most robust form: the explicit month name removes the d-m vs m-d
 * ambiguity a numeric date has.
 */
function parseLabelledDutchDate(html: string): string | null {
  const label = /"Aangeboden sinds"\s*,\s*"([^"]+)"/.exec(html);
  const value = label?.[1];
  if (!value) return null;

  const dm = /([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/.exec(value);
  const name = dm?.[1]?.toLowerCase();
  const dayStr = dm?.[2];
  const yearStr = dm?.[3];
  if (!name || !dayStr || !yearStr) return null;

  const month = DUTCH_MONTHS[name];
  if (month === undefined) return null;
  return toIso(Number(yearStr), month, Number(dayStr));
}

/**
 * The rendered DOM date: a d-m-yyyy immediately before the text "Op Funda",
 * e.g. `>10-7-2026</p><p class="blur-xs m-0">Op Funda`. Used as the fallback
 * when the labelled payload form isn't present. ("Op" and "Funda" may be split
 * by whitespace/newline in the markup.)
 */
function parseDomDate(html: string): string | null {
  const m =
    />\s*(\d{1,2})-(\d{1,2})-(\d{4})\s*<\/p>\s*<p[^>]*>\s*Op\s+Funda/i.exec(html);
  const dayStr = m?.[1];
  const monthStr = m?.[2];
  const yearStr = m?.[3];
  if (!dayStr || !monthStr || !yearStr) return null;
  return toIso(Number(yearStr), Number(monthStr), Number(dayStr));
}

/**
 * Normalise the listing's "Aangeboden sinds" date to ISO YYYY-MM-DD, or null.
 *
 * We prefer the labelled Dutch form, fall back to the rendered DOM form, and
 * DELIBERATELY never take the bare ISO datetime in the payload on its own —
 * there are other, unrelated ISO datetimes on the page, so it's only ever
 * corroboration, not a source. Whatever we pick must pass the sanity gate.
 */
export function parseListedDate(html: string): string | null {
  const candidate = parseLabelledDutchDate(html) ?? parseDomDate(html);
  if (!candidate || !isSaneListedDate(candidate)) return null;
  return candidate;
}

/**
 * Read a "Populariteit" counter — the number immediately before `x </p>` that
 * is followed by the given label, e.g. `>2.040x </p><p class="blur-xs m-0">
 * Bekeken` → 2040. Funda's Dutch thousands separator is ".", which we strip.
 * The `blur-xs` class Funda puts on these (it blurs them behind login on the
 * site) is irrelevant — the value is in the HTML regardless.
 */
export function parseCount(
  html: string,
  label: "Bekeken" | "Bewaard",
): number | null {
  const re = new RegExp(`>\\s*([\\d.]+)x\\s*<\\/p>\\s*<p[^>]*>\\s*${label}`, "i");
  const m = re.exec(html);
  const raw = m?.[1];
  if (!raw) return null;
  const n = Number(raw.replace(/\./g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Fetch the preview HTML with the whitelisted crawler UA — its own small fetch,
 * matching og-image.ts / listing-images.ts. Returns null on any failure.
 */
async function fetchListingHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": FUNDA_PREVIEW_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "nl-NL,nl;q=0.9,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Resolve the listing's Populariteit snapshot: listed date + views + saved.
 * Guarded by isFundaUrl (only funda.nl is ever fetched — the same SSRF guard as
 * the sibling modules). NEVER throws — a non-funda URL or any fetch/parse
 * failure yields an all-null ListingMeta.
 */
export async function resolveListingMeta(
  fundaUrl: string,
): Promise<ListingMeta> {
  const url = fundaUrl.trim();
  if (!isFundaUrl(url)) return NULL_META;

  const html = await fetchListingHtml(url);
  if (html === null) return NULL_META;

  return {
    listedDate: parseListedDate(html),
    views: parseCount(html, "Bekeken"),
    saved: parseCount(html, "Bewaard"),
  };
}
