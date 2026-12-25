import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const releasesDir = process.env.T3_OFFICE_RELEASES_DIR ?? "/releases";
const bundledDist = path.dirname(fileURLToPath(import.meta.url));

export function readRelease(name: "current" | "next"): string | null {
  const file = path.join(releasesDir, name);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : null;
}

export function writeAtomically(name: string, content: string): void {
  const file = path.join(releasesDir, name);
  fs.writeFileSync(`${file}.tmp`, content);
  fs.renameSync(`${file}.tmp`, file);
}

export function distOf(release: string | null): string {
  return release ? path.join(releasesDir, release, "packages/server/dist") : bundledDist;
}
