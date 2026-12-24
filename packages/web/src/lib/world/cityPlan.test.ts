import { expect, it } from "vitest";
import { type CityFrame, planCity, surveyCity } from "./cityPlan.ts";
import { type Quad, UNPAINTED } from "./plan.ts";

const FRAME: CityFrame = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  hallZ: 14,
  quarters: [],
};

it("paves the streets, the pavements and the squares, and leaves the garden green", () => {
  const plan = planCity(FRAME, UNPAINTED);
  const { isPavedAt } = surveyCity(FRAME)(plan);
  const isPaved = ({ x0, x1, z0, z1 }: Quad) => isPavedAt((x0 + x1) / 2, (z0 + z1) / 2);
  expect([...plan.roads, ...plan.raised, ...plan.paved].every(isPaved)).toBe(true);
  expect(isPaved(plan.garden)).toBe(false);
});
