// Harvest the full Funda photo gallery for the condition read.
//
// The whitelisted preview-crawler UA (the SAME sanctioned mechanism the card
// og:image already uses) is the only way to read Funda server-side. The main
// /detail/<id> page lists only ~7 of a large gallery, but each per-photo page
// <detailUrl>/media/foto/N returns exactly ONE cloud.funda.nl/valentina_media
// URL — photo N. So we walk N = 1, 2, 3, … until a page returns 200 with no
// photo id (the end-of-gallery signal — there is no 404 and no count field),
// which recovers the whole gallery in order. The main page's own ids are merged
// in as both a fallback (markup change) and a backfill. Every URL is real (not
// model-guessed); we dedupe by photo id, pick the best variant that actually
// loads (validated, never trusted blindly) and cap the count for token/cost
// control. This is for the VISION read only; listing FACTS still come solely
// from the grounded parse, so "don't scrape Funda for facts" holds.
//
// The existing single-image resolveListingImage and the card photo are NOT
// touched — this is a separate, additive resolver.

import { FUNDA_PREVIEW_USER_AGENT } from "@/lib/constants";
import {
  isFundaUrl,
  isLoadableImage,
  resolveListingImage,
  type ListingImage,
} from "@/lib/funda/og-image";

/** Ceiling on harvested photos — a real cost cap now that the gallery walk can
 *  surface 40+. Each photo is a validate-fetch here and a full download + vision
 *  tokens later, so we cap the spend at a point well past which extra photos
 *  add little signal for the renovation estimate. */
const MAX_IMAGES = 50;

/** Safety ceiling on the per-photo page walk. Funda numbers pages
 *  /media/foto/1..N; we stop the moment a whole batch comes back empty, so this
 *  only bounds a runaway (a gallery bigger than any real listing). */
const MAX_GALLERY_PAGES = 60;

/** Concurrent fetches per batch — also the gallery-probe batch size, so the
 *  "whole batch empty" stop check tolerates a single transient fetch failure
 *  (the other 5 pages still carry the batch). */
const CONCURRENCY = 6;

/**
 * A Funda media URL looks like:
 *   https://cloud.funda.nl/valentina_media/<a>/<b>/<id>.jpg?options=width=1080
 *   https://cloud.funda.nl/valentina_media/<a>/<b>/<id>_1440x960.jpg
 * The PHOTO ID is the `<a>/<b>/<id>` path before any `_WxH` / `?options` — the
 * same photo appears many times at different widths, so we dedupe on that.
 */
const PHOTO_PATH_RE =
  /cloud\.funda\.nl\/valentina_media\/(\d+\/\d+\/\d+)(?:_\d+x\d+)?\.jpg/gi;

/** Distinct `<a>/<b>/<id>` photo ids, in first-seen order. */
function extractPhotoIds(html: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(PHOTO_PATH_RE)) {
    const id = m[1];
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/** Variant URLs for one photo id, highest resolution first. */
function variantsFor(photoId: string): string[] {
  const base = `https://cloud.funda.nl/valentina_media/${photoId}`;
  return [`${base}_1440x960.jpg`, `${base}.jpg?options=width=1080`, `${base}.jpg`];
}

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
 * Reduce the input to the plain detail base URL: strip any `/media/...` suffix
 * (so a pasted `.../media/foto/12` link resolves to the same gallery) and any
 * trailing slashes, so `${base}/media/foto/N` is well-formed.
 */
function detailBase(url: string): string {
  return url.replace(/\/media\/.*$/i, "").replace(/\/+$/, "");
}

/**
 * Fetch one per-photo gallery page and return its single photo id (the FIRST
 * valentina_media id in the body — the page holds exactly one), or null if the
 * page has none. A page past the end of the gallery returns 200 with zero ids;
 * that's the stop signal, handled by the caller.
 */
async function probeGalleryPage(
  base: string,
  n: number,
): Promise<string | null> {
  const html = await fetchListingHtml(`${base}/media/foto/${n}`);
  if (!html) return null;
  return extractPhotoIds(html)[0] ?? null;
}

/**
 * Walk the /media/foto/N pages in ascending order, batch by batch, collecting
 * each page's photo id. Stops at the first fully-empty batch (end of gallery or
 * a markup change), so request count stays proportional to the real gallery
 * size. Returns ids in gallery order, deduped. Never throws.
 */
async function harvestGallery(base: string): Promise<string[]> {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (let start = 1; start <= MAX_GALLERY_PAGES; start += CONCURRENCY) {
    const pages: number[] = [];
    for (let n = start; n < start + CONCURRENCY && n <= MAX_GALLERY_PAGES; n++) {
      pages.push(n);
    }
    const batch = await Promise.all(pages.map((n) => probeGalleryPage(base, n)));
    if (batch.every((id) => id === null)) break;
    for (const id of batch) {
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
  }
  return ids;
}

/**
 * Resolve up to MAX_IMAGES gallery photos for a listing, each validated to
 * actually load. Walks the per-photo pages first, backfilled by the main-page
 * harvest; degrades gracefully: gallery walk empty → the main-page ids → the
 * single og:image → else an empty array. NEVER throws.
 *
 * Prefer the width=1080 variant when feeding these to the vision model (the
 * `_1440x960` is kept only as the highest-res fallback for validation).
 */
export async function resolveListingImages(
  fundaUrl: string,
): Promise<ListingImage[]> {
  const url = fundaUrl.trim();
  if (!isFundaUrl(url)) return [];

  const base = detailBase(url);

  // Walk the per-photo gallery pages — the main detail page lists only ~7 of a
  // large gallery, but /media/foto/N exposes photo N one at a time.
  const galleryIds = await harvestGallery(base);

  // Harvest the main detail page too: its ids are the fallback when the walk
  // finds nothing (markup change), and any not already seen are appended after
  // the ordered gallery ids.
  const mainHtml = await fetchListingHtml(base);
  const mainIds = mainHtml ? extractPhotoIds(mainHtml) : [];

  let photoIds: string[];
  if (galleryIds.length > 0) {
    const seen = new Set(galleryIds);
    photoIds = [...galleryIds, ...mainIds.filter((id) => !seen.has(id))];
  } else {
    photoIds = mainIds;
  }
  photoIds = photoIds.slice(0, MAX_IMAGES);

  // Resolve each id to a variant that actually loads, in small concurrent
  // batches — this was strictly sequential (up to N photos × 3 variant probes
  // one at a time), which added real wall-clock to the research phase.
  const resolved: (ListingImage | null)[] = [];
  for (let i = 0; i < photoIds.length; i += CONCURRENCY) {
    const batch = photoIds.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      batch.map(async (photoId): Promise<ListingImage | null> => {
        for (const candidate of variantsFor(photoId)) {
          if (await isLoadableImage(candidate)) {
            return { url: candidate, note: "Gallery photo from the Funda listing." };
          }
        }
        return null;
      }),
    );
    resolved.push(...settled);
  }
  const out = resolved.filter((x): x is ListingImage => x !== null);

  if (out.length > 0) return out;

  // Gallery empty or unreadable — fall back to the single preview image.
  const og = await resolveListingImage(url);
  return og.url ? [og] : [];
}
