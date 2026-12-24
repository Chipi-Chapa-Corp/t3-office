import { expect, it } from "vitest";
import { GRASS_LEVELS, levelAt, neededBlades } from "./grass.ts";

it("draws every blade the view needs at any distance, and few it does not", () => {
  for (let distance = 0; distance < 190; distance += 0.5) {
    const { blades } = GRASS_LEVELS[levelAt(distance)]!;
    expect(blades, `${distance} m`).toBeGreaterThanOrEqual(neededBlades(distance));
    expect(blades, `${distance} m`).toBeLessThanOrEqual(neededBlades(distance) * 1.5);
  }
});
