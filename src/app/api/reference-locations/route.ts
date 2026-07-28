import type { NextRequest } from "next/server";
import {
  getReferenceLocation,
  getReferenceLocations,
  setReferenceLocationCoords,
  updateReferenceLocation,
  type ReferenceLocationPatch,
} from "@/db/settings-repo";
import { errorResponse, fail, ok, readJson } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { clampInt, oneOf, toNumberOrNull, toStringOrNull } from "@/lib/coerce";
import { UpstreamError } from "@/lib/errors";
import { geocodeAddress } from "@/lib/maps/geocode";
import { TRAVEL_MODES } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  return ok({ locations: getReferenceLocations() });
}

/** Update one reference location; re-geocode it if its address changed. */
export async function PUT(request: NextRequest) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const body = await readJson(request);
  if (!body) return fail("Request body must be a JSON object.");

  const id = toNumberOrNull(body.id);
  if (id === null) return fail("A reference-location id is required.");

  const existing = getReferenceLocation(id);
  if (!existing) return fail("Reference location not found.", 404);

  const patch: ReferenceLocationPatch = {};

  if ("name" in body) {
    const name = toStringOrNull(body.name);
    if (name) patch.name = name;
  }

  let addressChanged = false;
  let newAddress = existing.address;
  if ("address" in body) {
    newAddress = toStringOrNull(body.address) ?? "";
    patch.address = newAddress;
    addressChanged = newAddress !== existing.address;
  }

  const maxMinutes = clampInt(body.maxMinutes, 5, 180);
  if (maxMinutes !== null) patch.maxMinutes = maxMinutes;

  if ("preferredMode" in body) {
    patch.preferredMode = oneOf(
      body.preferredMode,
      TRAVEL_MODES,
      existing.preferredMode,
    );
  }

  updateReferenceLocation(id, patch);

  let geocodeNote: string | null = null;
  if (addressChanged) {
    if (newAddress.trim()) {
      try {
        const geo = await geocodeAddress(newAddress);
        if (geo) {
          setReferenceLocationCoords(id, geo.point.lat, geo.point.lng);
          geocodeNote = `Resolved to ${geo.formattedAddress}.`;
        } else {
          // Genuinely not found — clear coords so gates can't run on stale data.
          setReferenceLocationCoords(id, null, null);
          geocodeNote =
            "Address could not be resolved. Commute gates need a resolvable address.";
        }
      } catch (err) {
        // Couldn't reach the geocoder — keep existing coords, surface the failure.
        if (err instanceof UpstreamError) {
          geocodeNote = `Address lookup failed (${err.message}). Previous coordinates kept — save again to retry.`;
        } else {
          return errorResponse(err);
        }
      }
    } else {
      setReferenceLocationCoords(id, null, null);
      geocodeNote = "Address cleared.";
    }
  }

  return ok({ location: getReferenceLocation(id), geocodeNote });
}
