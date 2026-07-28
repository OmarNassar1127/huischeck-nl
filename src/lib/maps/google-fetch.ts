import { describeError, UpstreamError } from "@/lib/errors";

/**
 * POST JSON to a Google Maps Platform endpoint. Throws UpstreamError on a
 * network failure or non-2xx response — callers must treat a thrown error as
 * "the call failed", never as "found nothing".
 */
export async function googlePost<T>(
  source: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new UpstreamError(source, `Network error: ${describeError(err)}`);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new UpstreamError(
      source,
      `HTTP ${res.status} ${res.statusText}: ${text.slice(0, 400)}`,
      res.status,
    );
  }

  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new UpstreamError(source, `Invalid JSON response: ${describeError(err)}`);
  }
}
