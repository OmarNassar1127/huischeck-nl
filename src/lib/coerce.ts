// Defensive coercion helpers — LLM JSON is usually well-formed, but never trusted blindly.

export function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function toStringOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

export function clampInt(v: unknown, min: number, max: number): number | null {
  const n = toNumberOrNull(v);
  if (n === null) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Strict ISO `YYYY-MM-DD` calendar date; any other shape becomes null. */
export function toIsoDateOrNull(v: unknown): string | null {
  const s = toStringOrNull(v);
  if (s === null || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Reject dates JS would silently normalise (e.g. 2025-02-30 → Mar 2).
  return d.toISOString().slice(0, 10) === s ? s : null;
}

export function oneOf<T extends string>(
  v: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}
