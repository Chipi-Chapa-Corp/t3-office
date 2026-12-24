import { expect, it } from "vitest";
import { paintAdvert } from "./adverts.ts";
import { Site } from "./site.ts";

it("vanishes together with its wall, which is cut away by the way each face looks", () => {
  const painted = [0, 0.2, 0.4, 0.6, 0.8, 0.99].map((seed) => {
    const site = new Site();
    site.clear(0, 0);
    site.stance.stand(0, 0, 0, 0);
    paintAdvert(site, seed, 3);
    return site.stone.pack();
  });
  expect(new Set(painted.map(({ index }) => index.length)).size).toBeGreaterThan(3);
  for (const { normal, position } of painted) {
    const looks = Array.from({ length: position.length / 4 }, (_, corner) => [...normal.subarray(corner * 4, corner * 4 + 3)].join(" "));
    expect(new Set(looks)).toEqual(new Set(["0 0 127"]));
  }
});
