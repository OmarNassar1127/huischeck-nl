import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { isAuthenticated } from "@/lib/auth";
import { uploadsDir } from "@/lib/paths";

export const dynamic = "force-dynamic";

const CONTENT_TYPE: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

type Ctx = { params: Promise<{ file: string }> };

/**
 * Serve an uploaded property photo from the persistent data dir.
 *
 * Photos are written to `dataDir()/uploads` (outside the Next.js bundle, so
 * a redeploy cannot wipe them), which means they cannot be served as static
 * `public/` assets — this route reads them off disk instead. The stored
 * `image_path` (`/uploads/<name>`) is unchanged, so callers don't care.
 */
export async function GET(_request: Request, { params }: Ctx) {
  if (!(await isAuthenticated())) {
    return new Response("Not authenticated", { status: 401 });
  }
  const { file } = await params;

  // `file` is a single path segment (no slashes), so traversal is already
  // impossible — this just rejects anything that isn't a plain filename.
  if (!/^[A-Za-z0-9._-]+$/.test(file) || file.includes("..")) {
    return new Response("Not found", { status: 404 });
  }
  const type = CONTENT_TYPE[extname(file).toLowerCase()];
  if (!type) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const bytes = await readFile(join(uploadsDir(), file));
    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        // Auth-gated content — keep it out of shared/edge caches.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
