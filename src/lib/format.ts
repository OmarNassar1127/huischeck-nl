import type { TravelMode } from "@/lib/types";

/** Join class names, dropping falsy values. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function formatEur(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return `€${Math.round(n).toLocaleString("nl-NL")}`;
}

export function formatMinutes(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return `${n} min`;
}

export function formatDistance(m: number | null | undefined): string {
  if (m === null || m === undefined) return "—";
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

export function formatM2(n: number | null | undefined): string {
  return n === null || n === undefined ? "—" : `${n} m²`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export type ScoreBand = "high" | "mid" | "low";

export function scoreBand(score: number | null | undefined): ScoreBand {
  if (score === null || score === undefined || score < 55) return "low";
  if (score >= 75) return "high";
  return "mid";
}

/** CSS-variable colour for a score band, for use in inline styles. */
export function bandColorVar(score: number | null | undefined): string {
  const band = scoreBand(score);
  if (band === "high") return "var(--color-pass)";
  if (band === "mid") return "var(--color-warn)";
  return "var(--color-fail)";
}

export const TRAVEL_MODE_LABEL: Record<TravelMode, string> = {
  DRIVE: "Car",
  TRANSIT: "Transit",
  BICYCLE: "Bike",
};

/**
 * Parse a human-typed amount that may use Dutch grouping. Handles:
 *   "450.000" → 450000 · "1.234,56" → 1234.56 · "3,5" → 3.5 · "€ 450.000 k.k." → 450000
 * A "." is a thousands separator only when it groups exactly 3 digits;
 * "," is always the decimal separator (NL convention). Anything unparseable → null.
 */
export function parseDutchAmount(s: string): number | null {
  let t = s
    .trim()
    .replace(/[^\d.,-]/g, "")
    .replace(/^[.,]+|[.,]+$/g, "");
  if (t === "" || t === "-") return null;
  const hasComma = t.includes(",");
  const hasDot = t.includes(".");
  if (hasComma && hasDot) {
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    t = t.replace(",", ".");
  } else if (hasDot && /^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Price per m² as a formatted euro string, or "—" when either input is missing. */
export function formatPricePerM2(
  price: number | null | undefined,
  m2: number | null | undefined,
): string {
  if (!price || !m2 || m2 <= 0) return "—";
  return `${formatEur(Math.round(price / m2))}/m²`;
}

/** Rough "how long ago" label for an ISO timestamp (e.g. report freshness). */
export function formatAge(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  const days = Math.floor((Date.now() - then) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}
