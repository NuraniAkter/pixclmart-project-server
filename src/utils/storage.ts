import fs from "node:fs";
import path from "node:path";
import env from "../config/env";

/**
 * Returns the directory where private product files are stored.
 * On read-only filesystems (e.g. Vercel serverless) mkdir is skipped so
 * bundled/read-only files can still be served.
 */
export function getProductUploadDir(): string {
  const dir = path.resolve(process.cwd(), env.UPLOAD_DIR, "products");
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Directory is not writable (read-only deployment filesystem).
  }
  return dir;
}
