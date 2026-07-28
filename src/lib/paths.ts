import { join } from "node:path";

/**
 * Root directory for all persistent state — the SQLite DB and uploaded
 * property photos.
 *
 * In local dev this is `<project>/data` (kept by `.gitignore`). On a server
 * deploy it MUST live OUTSIDE the Next.js `standalone` bundle, because a
 * redeploy rebuilds (and wipes) that bundle. In production, set
 * `HUISCHECK_DATA_DIR` to a directory OUTSIDE the project.
 */
export function dataDir(): string {
  const override = process.env.HUISCHECK_DATA_DIR?.trim();
  return override && override.length > 0 ? override : join(process.cwd(), "data");
}

/**
 * Directory holding uploaded property photos. Served back to the browser
 * by the `/uploads/[file]` route — they live outside `public/`, so they
 * are not static assets.
 */
export function uploadsDir(): string {
  return join(dataDir(), "uploads");
}
