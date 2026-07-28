import { unlink } from "node:fs/promises";
import { basename, join } from "node:path";
import type { NextRequest } from "next/server";
import {
  deleteProperty,
  getPropertyById,
  getPropertyDetail,
  updateFunnel,
  type FunnelPatch,
} from "@/db/property-repo";
import { fail, ok, parseId, readJson } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { oneOf, toNumberOrNull, toStringOrNull } from "@/lib/coerce";
import { uploadsDir } from "@/lib/paths";
import { FUNNEL_STATUSES } from "@/lib/types";

export const dynamic = "force-dynamic";

const NOTES_MAX = 4000;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const pid = parseId((await params).id);
  if (pid === null) return fail("Invalid property id.");
  const detail = getPropertyDetail(pid);
  if (!detail) return fail("Property not found.", 404);
  return ok({ property: detail });
}

/** Update the buying-funnel fields (status / bid / notes). */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const pid = parseId((await params).id);
  if (pid === null) return fail("Invalid property id.");
  if (!getPropertyById(pid)) return fail("Property not found.", 404);

  const body = await readJson(request);
  if (!body) return fail("Request body must be a JSON object.");

  const patch: FunnelPatch = {};
  if ("funnelStatus" in body) {
    patch.funnelStatus = oneOf(body.funnelStatus, FUNNEL_STATUSES, "none");
  }
  if ("bidAmount" in body) patch.bidAmount = toNumberOrNull(body.bidAmount);
  if ("notes" in body) {
    const raw = toStringOrNull(body.notes);
    patch.notes = raw === null ? null : raw.slice(0, NOTES_MAX);
  }

  updateFunnel(pid, patch);
  return ok({ property: getPropertyDetail(pid) });
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const pid = parseId((await params).id);
  if (pid === null) return fail("Invalid property id.");

  const property = getPropertyById(pid);
  if (!property) return fail("Property not found.", 404);

  // Best-effort cleanup of a locally uploaded photo.
  if (property.imagePath?.startsWith("/uploads/")) {
    try {
      await unlink(join(uploadsDir(), basename(property.imagePath)));
    } catch {
      // already gone — fine
    }
  }
  deleteProperty(pid);
  return ok({ deleted: true });
}
