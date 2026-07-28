import { getMapsApiKey } from "@/lib/env";
import type { GeoPoint } from "@/lib/maps/geocode";
import { googlePost } from "@/lib/maps/google-fetch";
import type { CommuteResult, CommuteWindow } from "@/lib/types";

/** Travel modes we ask the Routes API for. Commute is car-only (off/on-peak). */
type MatrixMode = "DRIVE" | "BICYCLE" | "WALK";

interface MatrixElement {
  originIndex?: number;
  destinationIndex?: number;
  status?: { code?: number; message?: string };
  condition?: string;
  distanceMeters?: number;
  duration?: string;
}

function waypoint(p: GeoPoint) {
  return {
    waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lng } } },
  };
}

const AMS_TZ = "Europe/Amsterdam";

/** Minutes Europe/Amsterdam is ahead of UTC at the given instant (CET=60, CEST=120). */
function amsOffsetMinutes(at: Date): number {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: AMS_TZ,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
    .formatToParts(at)
    .reduce<Record<string, string>>((a, part) => {
      if (part.type !== "literal") a[part.type] = part.value;
      return a;
    }, {});
  const hour = p.hour === "24" ? "0" : p.hour;
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(hour),
    Number(p.minute),
    Number(p.second),
  );
  return Math.round((asUtc - at.getTime()) / 60000);
}

/**
 * The next future weekday at the given Amsterdam WALL-CLOCK time, as a UTC ISO
 * string. Departure times must be local: fixed UTC times drifted an hour with
 * DST, so an 08:30-local rush-hour probe silently became 07:30 local in winter.
 */
function nextWeekdayIso(localHour: number, localMinute: number): string {
  const now = new Date();
  for (let addDays = 1; addDays <= 8; addDays++) {
    const cand = new Date(now.getTime() + addDays * 86400000);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: AMS_TZ,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(cand)
      .reduce<Record<string, string>>((a, part) => {
        if (part.type !== "literal") a[part.type] = part.value;
        return a;
      }, {});
    if (parts.weekday === "Sat" || parts.weekday === "Sun") continue;
    // Amsterdam wall time → UTC: treat the wall time as UTC, then subtract the
    // offset that applies at that instant.
    const guess = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      localHour,
      localMinute,
      0,
    );
    const utcMs = guess - amsOffsetMinutes(new Date(guess)) * 60000;
    if (utcMs > now.getTime()) return new Date(utcMs).toISOString();
  }
  // Fallback: a week out at the requested local time (never hit in practice).
  const guess = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 7,
    localHour,
    localMinute,
    0,
  );
  return new Date(guess - amsOffsetMinutes(new Date(guess)) * 60000).toISOString();
}

function parseDurationSeconds(duration: string): number | null {
  const m = /^(\d+(?:\.\d+)?)s$/.exec(duration.trim());
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

/** One Routes API computeRouteMatrix call: 1 origin × N destinations, 1 mode. */
async function computeMatrix(
  origin: GeoPoint,
  destinations: GeoPoint[],
  mode: MatrixMode,
  departureTime?: string,
): Promise<MatrixElement[]> {
  if (destinations.length === 0) return [];

  const body: Record<string, unknown> = {
    origins: [waypoint(origin)],
    destinations: destinations.map(waypoint),
    travelMode: mode,
  };
  if (mode === "DRIVE") {
    body.routingPreference = "TRAFFIC_AWARE";
    if (departureTime) body.departureTime = departureTime;
  }

  return googlePost<MatrixElement[]>(
    "routes:computeRouteMatrix",
    "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix",
    {
      "X-Goog-Api-Key": getMapsApiKey(),
      "X-Goog-FieldMask":
        "originIndex,destinationIndex,status,condition,distanceMeters,duration",
    },
    body,
  );
}

function findElement(
  matrix: MatrixElement[],
  destIndex: number,
): MatrixElement | undefined {
  return matrix.find(
    (e) => (e.originIndex ?? 0) === 0 && e.destinationIndex === destIndex,
  );
}

function windowFrom(el: MatrixElement | undefined): CommuteWindow {
  if (!el || el.condition !== "ROUTE_EXISTS" || !el.duration) {
    return { minutes: null, distanceMeters: null, reachable: false };
  }
  const seconds = parseDurationSeconds(el.duration);
  if (seconds === null) {
    return { minutes: null, distanceMeters: null, reachable: false };
  }
  return {
    minutes: Math.round(seconds / 60),
    distanceMeters: el.distanceMeters ?? null,
    reachable: true,
  };
}

export interface CommuteTarget {
  referenceLocationId: number;
  name: string;
  address: string;
  point: GeoPoint;
  maxMinutes: number;
}

/**
 * Car commute from one origin to every reference location, computed twice:
 * off-peak (~13:00) and morning rush hour (~08:30). Real Routes API data.
 * The gate is decided on the rush-hour drive — the honest daily-commute case.
 */
export async function computeCommutes(
  origin: GeoPoint,
  targets: CommuteTarget[],
): Promise<CommuteResult[]> {
  if (targets.length === 0) return [];

  const destinations = targets.map((t) => t.point);
  const [offPeakMatrix, onPeakMatrix] = await Promise.all([
    computeMatrix(origin, destinations, "DRIVE", nextWeekdayIso(13, 0)),
    computeMatrix(origin, destinations, "DRIVE", nextWeekdayIso(8, 30)),
  ]);

  return targets.map((target, ti) => {
    const offPeak = windowFrom(findElement(offPeakMatrix, ti));
    const onPeak = windowFrom(findElement(onPeakMatrix, ti));
    const gatePass =
      onPeak.minutes !== null ? onPeak.minutes <= target.maxMinutes : null;
    return {
      referenceLocationId: target.referenceLocationId,
      destinationName: target.name,
      destinationAddress: target.address,
      maxMinutes: target.maxMinutes,
      offPeak,
      onPeak,
      gatePass,
    };
  });
}

export interface AccessTime {
  walkMinutes: number | null;
  bikeMinutes: number | null;
  distanceMeters: number | null; // walking-route distance
}

/** Walking + cycling time from an origin to each destination (amenities). */
export async function computeAccessTimes(
  origin: GeoPoint,
  destinations: GeoPoint[],
): Promise<AccessTime[]> {
  if (destinations.length === 0) return [];

  const [walk, bike] = await Promise.all([
    computeMatrix(origin, destinations, "WALK"),
    computeMatrix(origin, destinations, "BICYCLE"),
  ]);

  return destinations.map((_, di) => {
    const w = windowFrom(findElement(walk, di));
    const b = windowFrom(findElement(bike, di));
    return {
      walkMinutes: w.minutes,
      bikeMinutes: b.minutes,
      distanceMeters: w.distanceMeters,
    };
  });
}
