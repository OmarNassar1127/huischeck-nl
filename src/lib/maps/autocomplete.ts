import { LANGUAGE_CODE, REGION_CODE } from "@/lib/constants";
import { getMapsApiKey } from "@/lib/env";
import { googlePost } from "@/lib/maps/google-fetch";

interface AutocompleteResponse {
  suggestions?: {
    placePrediction?: {
      text?: { text?: string };
    };
  }[];
}

/**
 * Address autocomplete via Places API (New). Returns formatted address
 * suggestion strings, biased to the Netherlands.
 */
export async function autocompleteAddress(input: string): Promise<string[]> {
  const query = input.trim();
  if (query.length < 3) return [];

  const data = await googlePost<AutocompleteResponse>(
    "places:autocomplete",
    "https://places.googleapis.com/v1/places:autocomplete",
    { "X-Goog-Api-Key": getMapsApiKey() },
    {
      input: query,
      regionCode: REGION_CODE,
      languageCode: LANGUAGE_CODE,
      includedRegionCodes: [REGION_CODE],
    },
  );

  const out: string[] = [];
  for (const s of data.suggestions ?? []) {
    const text = s.placePrediction?.text?.text;
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}
