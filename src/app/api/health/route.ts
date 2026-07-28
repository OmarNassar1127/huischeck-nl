import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness probe for an uptime monitor. Public on purpose; exposes no data.
 *
 * Intentionally does NOT touch the DB or any upstream API — it answers the
 * single question "is the web process serving HTTP". A heavier check would
 * make the dashboard flap on a transient DB lock or an expired API key.
 */
export function GET() {
  return NextResponse.json({ status: "ok", service: "huischeck" });
}
