import { after, type NextRequest } from "next/server";
import { getPropertyById, markResearching } from "@/db/property-repo";
import { fail, ok, parseId } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { runResearch } from "@/lib/research/pipeline";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Re-run the research pipeline for an existing property (keeps its facts). */
export async function POST(_request: NextRequest, { params }: Ctx) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const pid = parseId((await params).id);
  if (pid === null) return fail("Invalid property id.");
  const existing = getPropertyById(pid);
  if (!existing) return fail("Property not found.", 404);

  // Concurrency guard: refuse to start a second pipeline while one is genuinely
  // in flight. A run with no progress for longer than the stall window is
  // treated as dead and allowed to restart (recovery after a crash/restart).
  const STALL_MS = 5 * 60 * 1000;
  if (existing.status === "researching") {
    const updatedMs = new Date(`${existing.updatedAt.replace(" ", "T")}Z`).getTime();
    if (Number.isFinite(updatedMs) && Date.now() - updatedMs < STALL_MS) {
      return fail("Research is already running for this property.", 409);
    }
  }

  markResearching(pid);
  after(() => runResearch(pid));
  return ok({ id: pid, status: "researching" });
}
