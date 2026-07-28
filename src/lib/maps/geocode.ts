import { LANGUAGE_CODE, REGION_CODE } from "@/lib/constants";
import { getMapsApiKey } from "@/lib/env";
import { googlePost } from "@/lib/maps/google-fetch";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeocodeResult {
  point: GeoPoint;
  formattedAddress: string;
  displayName: string;
}

interface TextSearchResponse {
  places?: {
    location?: { latitude: number; longitude: number };
    formattedAddress?: string;
    displayName?: { text?: string };
  }[];
}

/**
 * Resolve a free-text address to coordinates via Places API (New) Text Search.
 *
 * Returns null when the API call succeeds but matches no place. A thrown
 * UpstreamError instead means the call itself failed — keep these distinct.
 */
export async function geocodeAddress(
  address: string,
): Promise<GeocodeResult | null> {
  const query = address.trim();
  if (!query) return null;

  const data = await googlePost<TextSearchResponse>(
    "places:searchText",
    "https://places.googleapis.com/v1/places:searchText",
    {
      "X-Goog-Api-Key": getMapsApiKey(),
      "X-Goog-FieldMask":
        "places.location,places.formattedAddress,places.displayName",
    },
    {
      textQuery: query,
      regionCode: REGION_CODE,
      languageCode: LANGUAGE_CODE,
      maxResultCount: 1,
    },
  );

  const place = data.places?.[0];
  if (!place?.location) return null;

  return {
    point: { lat: place.location.latitude, lng: place.location.longitude },
    formattedAddress: place.formattedAddress ?? query,
    displayName: place.displayName?.text ?? query,
  };
}
