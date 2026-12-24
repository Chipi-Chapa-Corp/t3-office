import { expect, it } from "vitest";
import { levelAt, neededShare } from "./grass.ts";

it("draws every blade the view needs at any distance, and never twice as many", () => {
  for (let distance = 0; distance < 190; distance += 0.5) {
    const needed = Math.min(1, neededShare(distance));
    const drawn = 2 ** -levelAt(distance);
    expect(drawn, `${distance} m`).toBeGreaterThanOrEqual(needed);
    expect(drawn, `${distance} m`).toBeLessThanOrEqual(needed * 2);
  }
});
