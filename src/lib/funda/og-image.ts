import { BROWSER_USER_AGENT, FUNDA_PREVIEW_USER_AGENT } from "@/lib/constants";
import { describeError } from "@/lib/errors";

/**
 * Only ever fetch funda.nl hosts server-side. The app's entire input is a Funda
 * URL, so restricting to funda.nl closes the SSRF hole where a crafted URL
 * could make the server GET a loopback/internal service (a self-hosted box
 * loopback-only services that trust localhost).
 */
export function isFundaUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return false;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  const h = u.hostname.toLowerCase();
  return h === "funda.nl" || h.endsWith(".funda.nl");
}

export type OgImageResult =
  | { ok: true; imageUrl: string }
  | {
      ok: false;
      reason: "blocked" | "no-image" | "no-url" | "error";
      detail: string;
    };

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#x2f;/gi, "/")
    .replace(/&#47;/g, "/")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractOgImage(html: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    const url = m?.[1];
    if (url) return decodeEntities(url.trim());
  }
  return null;
}

/**
 * Fetch the Funda listing page and read its og:image meta tag.
 *
 * Funda serves generic scrapers a stripped page with no og:image, but it
 * whitelists social-media crawlers so shared links preview correctly — so we
 * identify as one (FUNDA_PREVIEW_USER_AGENT) and get the real tag. Failures
 * return { ok:false } with a reason rather than throwing. Only the preview
 * image is read here; listing facts never come from this fetch.
 */
export async function fetchFundaOgImage(
  fundaUrl: string,
): Promise<OgImageResult> {
  const url = fundaUrl.trim();
  if (!isFundaUrl(url)) {
    return { ok: false, reason: "no-url", detail: "No valid funda.nl URL provided." };
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": FUNDA_PREVIEW_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "nl-NL,nl;q=0.9,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    return { ok: false, reason: "error", detail: describeError(err) };
  }

  if (res.status === 403 || res.status === 429 || res.status === 451) {
    return {
      ok: false,
      reason: "blocked",
      detail: `Funda returned HTTP ${res.status} — it blocked the request.`,
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      reason: "error",
      detail: `Funda returned HTTP ${res.status}.`,
    };
  }

  let html: string;
  try {
    html = await res.text();
  } catch (err) {
    return { ok: false, reason: "error", detail: describeError(err) };
  }

  const imageUrl = extractOgImage(html);
  if (!imageUrl) {
    return {
      ok: false,
      reason: "no-image",
      detail: "No og:image tag found on the page.",
    };
  }
  return { ok: true, imageUrl };
}

/**
 * Verify a URL actually serves an image — the model sometimes guesses a
 * plausible-looking image URL that 404s, and we must never present that as
 * a real photo.
 *
 * Uses a browser-like GET (not HEAD): some image CDNs reject HEAD or need a
 * Referer, which would make a *real* photo look broken. `Range: bytes=0-0`
 * keeps it to the first byte so a full image is never downloaded.
 */
export async function isLoadableImage(url: string): Promise<boolean> {
  if (!isFundaUrl(url)) return false;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
        Referer: "https://www.funda.nl/",
        Range: "bytes=0-0",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(7000),
    });
    // Free the socket without pulling a full image into memory.
    await res.arrayBuffer().catch(() => undefined);
    if (!res.ok) return false;
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    return type.startsWith("image/");
  } catch {
    return false;
  }
}

export interface ListingImage {
  url: string | null;
  note: string;
}

/**
 * Resolve a listing's preview photo: read Funda's og:image and confirm the
 * CDN actually serves it. Never throws — on any failure it returns
 * { url: null }, so the caller falls back to manual upload.
 */
export async function resolveListingImage(
  fundaUrl: string,
): Promise<ListingImage> {
  const og = await fetchFundaOgImage(fundaUrl);
  if (og.ok && (await isLoadableImage(og.imageUrl))) {
    return { url: og.imageUrl, note: "Preview image from the Funda listing." };
  }
  return {
    url: null,
    note: "No listing photo found — upload one if you want a photo on the card.",
  };
}
