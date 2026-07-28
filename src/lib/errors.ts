/** A required API key or configuration value is missing. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/**
 * An upstream API (Google Maps / Gemini) could not be reached or returned an
 * error. This is explicitly NOT the same as "the API succeeded and found
 * nothing" — every caller must keep "couldn't reach the source" distinct from
 * "the source says it isn't there".
 */
export class UpstreamError extends Error {
  readonly source: string;
  readonly status: number | null;

  constructor(source: string, message: string, status: number | null = null) {
    super(message);
    this.name = "UpstreamError";
    this.source = source;
    this.status = status;
  }
}

export function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
