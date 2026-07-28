import type { NextRequest } from "next/server";
import { findUserByUsername } from "@/db/user-repo";
import { fail, ok, readJson } from "@/lib/api";
import { hashPassword, startSession, verifyPassword } from "@/lib/auth";
import { toStringOrNull } from "@/lib/coerce";

export const dynamic = "force-dynamic";

// A format-valid hash to verify against when the username does not exist, so
// the response takes the same time whether or not the account is real.
const ABSENT_USER_HASH = hashPassword("absent-user-timing-equaliser");

// Lightweight brute-force throttle. Keyed on the real client IP Cloudflare
// forwards (behind the tunnel every request is 127.0.0.1, so req.ip would
// throttle all users at once). Absent header (local/dev) → fail open, so the
// sole legitimate user can never be locked out.
const LOGIN_MAX = 10;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const loginHits = new Map<string, { count: number; resetAt: number }>();
function loginThrottled(request: NextRequest): boolean {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip) return false;
  const now = Date.now();
  let rec = loginHits.get(ip);
  if (!rec || now > rec.resetAt) {
    rec = { count: 0, resetAt: now + LOGIN_WINDOW_MS };
    loginHits.set(ip, rec);
  }
  rec.count += 1;
  return rec.count > LOGIN_MAX;
}

/** Sign in. Public endpoint — the only API route reachable unauthenticated. */
export async function POST(request: NextRequest) {
  if (loginThrottled(request)) {
    return fail("Too many attempts — wait a few minutes and try again.", 429);
  }
  const body = await readJson(request);
  if (!body) return fail("Request body must be a JSON object.");

  const username = (toStringOrNull(body.username) ?? "").trim();
  const password = toStringOrNull(body.password) ?? "";
  if (!username || !password) {
    return fail("Username and password are required.");
  }

  const user = findUserByUsername(username);
  const passwordOk = verifyPassword(
    password,
    user?.password_hash ?? ABSENT_USER_HASH,
  );
  // One generic error — never reveal whether the username exists.
  if (!user || !passwordOk) {
    return fail("Invalid username or password.", 401);
  }

  await startSession(user.id);
  return ok({ ok: true });
}
