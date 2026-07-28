import { LANGUAGE_CODE, REGION_CODE } from "@/lib/constants";
import { getMapsApiKey } from "@/lib/env";
import type { GeoPoint } from "@/lib/maps/geocode";
import { googlePost } from "@/lib/maps/google-fetch";
import { computeAccessTimes } from "@/lib/maps/routes";
import type { AmenityCategory, AmenityKind, AmenityResult } from "@/lib/types";

interface NearbyPlace {
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
}

interface NearbyResponse {
  places?: NearbyPlace[];
}

/** Places API (New) Nearby Search, ranked by distance from the origin. */
async function searchNearby(
  origin: GeoPoint,
  includedTypes: string[],
  maxResults: number,
  radiusMeters: number,
): Promise<NearbyPlace[]> {
  const data = await googlePost<NearbyResponse>(
    "places:searchNearby",
    "https://places.googleapis.com/v1/places:searchNearby",
    {
      "X-Goog-Api-Key": getMapsApiKey(),
      "X-Goog-FieldMask":
        "places.displayName,places.formattedAddress,places.location",
    },
    {
      includedTypes,
      maxResultCount: maxResults,
      rankPreference: "DISTANCE",
      regionCode: REGION_CODE,
      languageCode: LANGUAGE_CODE,
      locationRestriction: {
        circle: {
          center: { latitude: origin.lat, longitude: origin.lng },
          radius: radiusMeters,
        },
      },
    },
  );
  return data.places ?? [];
}

function placePoint(p: NearbyPlace): GeoPoint | null {
  return p.location
    ? { lat: p.location.latitude, lng: p.location.longitude }
    : null;
}

interface PendingAmenity {
  category: AmenityCategory;
  kind: AmenityKind | null;
  rank: number;
  name: string;
  address: string;
  point: GeoPoint;
}

/** How many of each plain category to keep. */
const MAX_SUPERMARKETS = 6;
const MAX_SCHOOLS = 5;
const MAX_DAYCARE = 5;

/**
 * Transit is searched per kind so the report shows one of each that exists
 * (a city has hundreds of bus stops — ranking them all together would bury
 * the train station). The search a place comes from IS its kind.
 */
const TRANSIT_SEARCHES: {
  kind: AmenityKind;
  types: string[];
  radiusMeters: number;
}[] = [
  { kind: "train", types: ["train_station"], radiusMeters: 9000 },
  { kind: "metro", types: ["subway_station"], radiusMeters: 7000 },
  { kind: "tram", types: ["light_rail_station"], radiusMeters: 5000 },
  { kind: "bus", types: ["bus_station", "bus_stop"], radiusMeters: 1600 },
];

/** Take the nearest N places and turn them into pending amenities. */
function take(
  places: NearbyPlace[],
  max: number,
  category: AmenityCategory,
): PendingAmenity[] {
  const out: PendingAmenity[] = [];
  for (const p of places.slice(0, max)) {
    const point = placePoint(p);
    if (!point) continue;
    out.push({
      category,
      kind: null,
      rank: out.length,
      name: p.displayName?.text ?? "Unnamed",
      address: p.formattedAddress ?? "",
      point,
    });
  }
  return out;
}

/**
 * Nearby supermarkets, primary schools and daycares, plus the nearest station
 * of each transit kind — each with walking + cycling time. Schools and daycare
 * are informational only (they are not scored). Returns [] only when the APIs
 * genuinely find nothing — a failed call throws UpstreamError.
 */
export async function findAmenities(origin: GeoPoint): Promise<AmenityResult[]> {
  const [supermarkets, schools, daycares, ...transitByKind] = await Promise.all(
    [
      searchNearby(origin, ["supermarket"], 12, 2500),
      searchNearby(origin, ["primary_school"], 10, 2500),
      searchNearby(origin, ["child_care_agency", "preschool"], 10, 2500),
      ...TRANSIT_SEARCHES.map((s) =>
        searchNearby(origin, s.types, 3, s.radiusMeters),
      ),
    ],
  );

  const pending: PendingAmenity[] = [
    ...take(supermarkets, MAX_SUPERMARKETS, "supermarket"),
    ...take(schools, MAX_SCHOOLS, "school"),
    ...take(daycares, MAX_DAYCARE, "daycare"),
  ];

  let transitRank = 0;
  TRANSIT_SEARCHES.forEach((search, si) => {
    // Keep the single nearest station of this kind.
    const place = (transitByKind[si] ?? [])[0];
    if (!place) return;
    const point = placePoint(place);
    if (!point) return;
    pending.push({
      category: "transit_station",
      kind: search.kind,
      rank: transitRank++,
      name: place.displayName?.text ?? "Unnamed",
      address: place.formattedAddress ?? "",
      point,
    });
  });

  if (pending.length === 0) return [];

  const access = await computeAccessTimes(
    origin,
    pending.map((e) => e.point),
  );

  return pending.map((e, i) => {
    const a = access[i];
    return {
      category: e.category,
      kind: e.kind,
      name: e.name,
      address: e.address,
      lat: e.point.lat,
      lng: e.point.lng,
      distanceMeters: a?.distanceMeters ?? null,
      walkMinutes: a?.walkMinutes ?? null,
      bikeMinutes: a?.bikeMinutes ?? null,
      rank: e.rank,
    };
  });
}
