import { ok } from "@/lib/api";
import { endSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Sign out — destroys the session row and clears the cookie. */
export async function POST() {
  await endSession();
  return ok({ ok: true });
}
