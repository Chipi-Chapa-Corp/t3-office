import { expect, it, vi } from "vitest";
import { planCity } from "../cityPlan.ts";
import { inBox, UNPAINTED } from "../plan.ts";
import { findSpans } from "./hazards.ts";
import { Path } from "./path.ts";
import { openRoster } from "./services.ts";
import { planTraffic } from "./trafficPlan.ts";

const FRAME = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  hallZ: 14,
  quarters: ["the-mile"],
} as const;
const STEP = 0.6;

it("finds every zebra on the way of every vehicle without looking at each step of the way", () => {
  const { streets } = planCity(FRAME, UNPAINTED);
  const routes = [...new Set(openRoster(planTraffic(streets).roster).services.map(({ route }) => route))];
  const wrong: (readonly [route: string, at: number, crossing: number])[] = [];
  const looks = vi.spyOn(Path.prototype, "pointAt");
  for (const route of routes) {
    looks.mockClear();
    const spans = findSpans(route, streets.crossings);
    expect(looks.mock.calls.length).toBeLessThan((route.path.length / 0.2) * 2);
    for (let at = STEP; at < route.path.length - STEP; at += STEP) {
      const { x, z } = route.path.pointAt(at);
      streets.crossings.forEach((stripes, crossing) => {
        const isFound = spans.some((span) => span.crossing === crossing && at > span.from && at < span.to);
        if (isFound ? !inBox(stripes, x, z, 0.25) : inBox(stripes, x, z, -0.25)) wrong.push([route.segments[0]!.id, at, crossing]);
      });
    }
  }
  expect(wrong).toEqual([]);
}, 60_000);
