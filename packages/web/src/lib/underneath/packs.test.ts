import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import type { Elsewhere } from "../elsewhere/elsewhere.ts";
import type { Recipes } from "../venues/venue.ts";
import { CHAPTERS } from "./index.ts";
import { imagineOffice } from "./other_office/testing/offices.ts";

const MOST_KILOBYTES = 400;
const modelsOf = import.meta.glob<{ readonly MODELS: Recipes }>("./*/models.ts");

describe.each(Object.keys(CHAPTERS))("the chapter %s", (path) => {
  it("is carved from its own models and stays light to download", async () => {
    const place: Elsewhere = (await CHAPTERS[path]!()).default;
    const { MODELS } = await modelsOf[path.replace("place.ts", "models.ts")]!();
    const { pieces, moving } = place.furnish(place.brief(imagineOffice(7)));
    const unknown = [...pieces, ...Object.values(moving)].filter(({ asset }) => !(asset in MODELS)).map(({ asset }) => asset);
    expect([...new Set(unknown)]).toEqual([]);
    const kilobytes = gzipSync(new Uint8Array(bakeVenue(MODELS))).length / 1024;
    console.info(`${path}: ${kilobytes.toFixed(0)} kB, ${pieces.length} pieces`);
    expect(kilobytes).toBeLessThan(MOST_KILOBYTES);
  });
});
