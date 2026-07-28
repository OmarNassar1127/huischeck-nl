import { ConfigError } from "@/lib/errors";

export interface ApiKeyStatus {
  geminiConfigured: boolean;
  mapsConfigured: boolean;
}

/** Whether each key is present in the environment (drives the Settings page). */
export function getApiKeyStatus(): ApiKeyStatus {
  return {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    mapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
  };
}

/** Gemini API key. Throws ConfigError if missing — never silently degrades. */
export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new ConfigError(
      "GEMINI_API_KEY is not set. Add it to .env.local and restart the dev server.",
    );
  }
  return key;
}

/** Google Maps Platform key (Routes API + Places API New). */
export function getMapsApiKey(): string {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key) {
    throw new ConfigError(
      "GOOGLE_MAPS_API_KEY is not set. Add it to .env.local and restart the dev server.",
    );
  }
  return key;
}
