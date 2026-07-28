/**
 * Gemini model for parsing, research and report writing. A Gemini 3 model is
 * used because the listing fetch is agentic tool work (URL context + search),
 * which 3.x handles far better than 2.5-flash.
 */
export const GEMINI_MODEL = "gemini-3.1-flash-lite";

/** Region biasing for all Google Maps Platform calls. */
export const REGION_CODE = "NL";
export const LANGUAGE_CODE = "nl";

/** A realistic browser User-Agent — used to verify a CDN image actually loads. */
export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
  "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/**
 * User-Agent for fetching a Funda listing's social-preview metadata.
 * Funda serves generic scrapers a stripped page with no og:image, but
 * whitelists social-media crawlers so shared links preview correctly — so we
 * identify as Facebook's link crawler to read the real og:image tag.
 */
export const FUNDA_PREVIEW_USER_AGENT =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
