import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { uploadsDir } from "@/lib/paths";

export const dynamic = "force-dynamic";

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_BYTES = 8 * 1024 * 1024;

/** Confirm the bytes really are the image type claimed (don't trust file.type). */
function bufferMatchesImage(buf: Buffer, declared: string): boolean {
  if (buf.length < 12) return false;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp =
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP";
  if (declared === "image/jpeg") return isJpeg;
  if (declared === "image/png") return isPng;
  if (declared === "image/webp") return isWebp;
  return false;
}

/** Store an uploaded property photo in the persistent data dir, return its path. */
export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Expected multipart form data.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return fail("No file uploaded under the 'file' field.");
  }
  const ext = EXT_BY_TYPE[file.type];
  if (!ext) {
    return fail("Only JPEG, PNG or WebP images are accepted.");
  }
  if (file.size > MAX_BYTES) {
    return fail("Image is larger than the 8 MB limit.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!bufferMatchesImage(buffer, file.type)) {
    return fail("File does not look like a valid JPEG, PNG or WebP image.");
  }
  const dir = uploadsDir();
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(join(dir, name), buffer);

  return ok({ path: `/uploads/${name}` });
}
