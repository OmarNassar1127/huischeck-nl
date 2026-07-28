// DB row shapes (snake_case) and converters to camelCase domain types.

import type {
  AmenityCategory,
  AmenityKind,
  AmenityResult,
  CommuteResult,
  CommuteWindow,
  ErfpachtStatus,
  FunnelStatus,
  GateStatus,
  OwnershipType,
  ProgressStep,
  PropertyRecord,
  PropertyReport,
  PropertyStatus,
  PropertySummary,
  ReferenceLocation,
  TravelMode,
  Verdict,
} from "@/lib/types";

export interface PropertyRow {
  id: number;
  funda_url: string;
  listing_text: string;
  address: string;
  postcode: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  price: number | null;
  living_area_m2: number | null;
  plot_area_m2: number | null;
  bedrooms: number | null;
  rooms: number | null;
  property_type: string | null;
  energy_label: string | null;
  build_year: number | null;
  ownership_type: string;
  erfpacht_status: string;
  erfpacht_end_date: string | null;
  erfpacht_annual_canon: number | null;
  erfpacht_raw_text: string | null;
  image_path: string | null;
  overall_score: number | null;
  gate_status: string;
  verdict: string | null;
  report_json: string | null;
  status: string;
  progress_step: string;
  error_message: string | null;
  funnel_status: string;
  bid_amount: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommuteRow {
  id: number;
  property_id: number;
  reference_location_id: number | null;
  destination_name: string;
  destination_address: string;
  mode: string;
  minutes: number | null;
  distance_meters: number | null;
  is_preferred_mode: number;
  max_minutes: number | null;
  gate_pass: number | null;
  reachable: number;
}

export interface AmenityRow {
  id: number;
  property_id: number;
  category: string;
  kind: string | null;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  distance_meters: number | null;
  walk_minutes: number | null;
  bike_minutes: number | null;
  rank: number;
}

export interface ReferenceLocationRow {
  id: number;
  slug: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  max_minutes: number;
  preferred_mode: string;
  sort_order: number;
}

function parseReport(json: string | null): PropertyReport | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as PropertyReport;
  } catch {
    return null;
  }
}

export function rowToProperty(row: PropertyRow): PropertyRecord {
  return {
    id: row.id,
    fundaUrl: row.funda_url,
    listingText: row.listing_text,
    address: row.address,
    postcode: row.postcode,
    city: row.city,
    lat: row.lat,
    lng: row.lng,
    price: row.price,
    livingAreaM2: row.living_area_m2,
    plotAreaM2: row.plot_area_m2,
    bedrooms: row.bedrooms,
    rooms: row.rooms,
    propertyType: row.property_type,
    energyLabel: row.energy_label,
    buildYear: row.build_year,
    ownershipType: row.ownership_type as OwnershipType,
    erfpachtStatus: row.erfpacht_status as ErfpachtStatus,
    erfpachtEndDate: row.erfpacht_end_date,
    erfpachtAnnualCanon: row.erfpacht_annual_canon,
    erfpachtRawText: row.erfpacht_raw_text,
    imagePath: row.image_path,
    overallScore: row.overall_score,
    gateStatus: row.gate_status as GateStatus,
    verdict: row.verdict as Verdict | null,
    report: parseReport(row.report_json),
    status: row.status as PropertyStatus,
    progressStep: row.progress_step as ProgressStep,
    errorMessage: row.error_message,
    funnelStatus: row.funnel_status as FunnelStatus,
    bidAmount: row.bid_amount,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function rowToSummary(row: PropertyRow): PropertySummary {
  return {
    id: row.id,
    address: row.address,
    city: row.city,
    price: row.price,
    livingAreaM2: row.living_area_m2,
    imagePath: row.image_path,
    overallScore: row.overall_score,
    gateStatus: row.gate_status as GateStatus,
    verdict: row.verdict as Verdict | null,
    status: row.status as PropertyStatus,
    progressStep: row.progress_step as ProgressStep,
    funnelStatus: row.funnel_status as FunnelStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function rowToReferenceLocation(row: ReferenceLocationRow): ReferenceLocation {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    maxMinutes: row.max_minutes,
    preferredMode: row.preferred_mode as TravelMode,
    sortOrder: row.sort_order,
  };
}

export function rowToAmenity(row: AmenityRow): AmenityResult {
  return {
    category: row.category as AmenityCategory,
    kind: (row.kind as AmenityKind | null) ?? null,
    name: row.name,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    distanceMeters: row.distance_meters,
    walkMinutes: row.walk_minutes,
    bikeMinutes: row.bike_minutes,
    rank: row.rank,
  };
}

function windowFromRow(r: CommuteRow | undefined): CommuteWindow {
  if (!r) return { minutes: null, distanceMeters: null, reachable: false };
  return {
    minutes: r.minutes,
    distanceMeters: r.distance_meters,
    reachable: r.reachable === 1,
  };
}

/** Collapse the off-peak/peak commute rows into one result per destination. */
export function groupCommutes(rows: CommuteRow[]): CommuteResult[] {
  const groups = new Map<string, CommuteRow[]>();
  for (const r of rows) {
    const key =
      r.reference_location_id !== null
        ? `loc:${r.reference_location_id}`
        : `name:${r.destination_name}`;
    const list = groups.get(key) ?? [];
    list.push(r);
    groups.set(key, list);
  }

  const results: CommuteResult[] = [];
  for (const list of groups.values()) {
    const peak = list.find((r) => r.mode === "peak");
    const offPeakRow = list.find((r) => r.mode === "offpeak");
    const base = peak ?? offPeakRow ?? list[0];
    if (!base) continue;

    results.push({
      referenceLocationId: base.reference_location_id ?? 0,
      destinationName: base.destination_name,
      destinationAddress: base.destination_address,
      maxMinutes: base.max_minutes ?? 0,
      offPeak: windowFromRow(offPeakRow),
      onPeak: windowFromRow(peak),
      gatePass: peak
        ? peak.gate_pass === null
          ? null
          : peak.gate_pass === 1
        : null,
    });
  }
  return results;
}
