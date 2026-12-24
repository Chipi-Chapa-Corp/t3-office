import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import type { Elsewhere } from "../elsewhere/elsewhere.ts";
import type { Recipes } from "../venues/venue.ts";
import { ROOMS } from "../eggs/rooms.ts";
import { CHAPTERS } from "./index.ts";
import { imagineOffice } from "./other_office/testing/offices.ts";

const MOST_KILOBYTES = 400;
const PLACES = Object.entries({ "": CHAPTERS, "../eggs": ROOMS }).flatMap(([folder, places]) => Object.entries(places).map(([file, open]) => ({ file: path.join(folder, file), open })));
const modelsOf = import.meta.glob<{ readonly MODELS: Recipes }>(["./*/models.ts", "../eggs/*/models.ts"]);

const WORKSHOP = path.resolve(import.meta.dirname, "../world/carver.ts");
const IMPORTS = /^import (?!type )([^;]*?) from "(\.[^"?]+\.ts)";/gm;

function shippedWith(file: string, seen = new Set<string>()): ReadonlySet<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, names, from] of fs.readFileSync(file, "utf8").matchAll(IMPORTS)) {
    const isOnlyTypes = names!.startsWith("{") && names!.slice(1, -1).split(",").every((name) => name.trim() === "" || name.trim().startsWith("type "));
    if (!isOnlyTypes) shippedWith(path.resolve(path.dirname(file), from!), seen);
  }
  return seen;
}

describe.each(PLACES)("the place $file", ({ file, open }) => {
  it("is carved from its own models and stays light to download", async () => {
    const place: Elsewhere = (await open()).default;
    const { MODELS } = await modelsOf[`${file.startsWith("..") ? "" : "./"}${file.replace("place.ts", "models.ts")}`]!();
    const { pieces, moving } = place.furnish(place.brief(imagineOffice(7)));
    const unknown = [...pieces, ...Object.values(moving)].filter(({ asset }) => !(asset in MODELS)).map(({ asset }) => asset);
    expect([...new Set(unknown)]).toEqual([]);
    const kilobytes = gzipSync(new Uint8Array(bakeVenue(MODELS))).length / 1024;
    console.info(`${file}: ${kilobytes.toFixed(0)} kB, ${pieces.length} pieces`);
    expect(kilobytes).toBeLessThan(MOST_KILOBYTES);
  });

  it("leaves the workshop that carves its models at home", () => {
    expect(shippedWith(path.resolve(import.meta.dirname, file))).not.toContain(WORKSHOP);
  });
});
