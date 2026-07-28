import type { NextRequest } from "next/server";
import { errorResponse, fail, ok } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { autocompleteAddress } from "@/lib/maps/autocomplete";

export const dynamic = "force-dynamic";

/** Address autocomplete suggestions for the Settings location fields. */
export async function GET(request: NextRequest) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const q = request.nextUrl.searchParams.get("q") ?? "";
  if (q.trim().length < 3) return ok({ suggestions: [] });
  try {
    return ok({ suggestions: await autocompleteAddress(q) });
  } catch (err) {
    return errorResponse(err);
  }
}
