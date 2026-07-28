import { NextResponse } from "next/server";
import { ConfigError, describeError, UpstreamError } from "@/lib/errors";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/** Map a thrown error to an HTTP response with an honest status code. */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof ConfigError) return fail(err.message, 400);
  if (err instanceof UpstreamError) {
    return fail(`${err.source}: ${err.message}`, 502);
  }
  return fail(describeError(err), 500);
}

/** Parse a JSON request body into a plain record, or null if it is not JSON. */
export async function readJson(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body = (await request.json()) as unknown;
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}
