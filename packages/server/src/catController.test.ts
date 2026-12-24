import { type CatPlan, type OfficeLayout, type PlacedFurniture, type Point2D, WORLD_SCALE, buildOfficeNavGrid, catArrivesAt, catGroundPoint, catStage, hasClearLineOfSight } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { CatController } from "./catController.ts";
import { buildOfficeLayout } from "./layout.ts";

const MINUTE = 60_000;
const layout: OfficeLayout = buildOfficeLayout(
  ["a", "b"].map((id) => ({ id, hostId: "host", projectId: "project", projectName: "project", title: id, status: "running" as const, updatedAt: "2026-12-24T18:00:00Z", model: null, provider: null, branch: null, lastActivity: null, subagents: [] })),
);
const { hallwayRect: hall } = layout;
const placed = (id: string, kind: PlacedFurniture["kind"], share: number): PlacedFurniture => ({ id, kind, x: hall.x + hall.w * share, y: hall.y + hall.h * 0.35, rotation: 0, lit: true });

function office(furniture: PlacedFurniture[]) {
  let now = 1_000_000;
  let seed = 7;
  const sitters: Point2D[] = [];
  const plans: CatPlan[] = [];
  const cat = new CatController({
    getLayout: () => layout,
    getFurniture: () => furniture,
    getSitters: () => sitters,
    onPlan: (plan) => plans.push(plan),
    random: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    now: () => now,
  });
  const live = (ms: number) => {
    for (const until = now + ms; now < until; now += 1000) cat.tick();
  };
  return { cat, plans, sitters, furniture, live, now: () => now };
}

const lounge = () => [placed("sofa", "sofa", 0.3), placed("chair", "armchair", 0.55), placed("fish", "aquarium", 0.75)];

describe("the day of the cat", () => {
  it("speaks only when her plan changes", () => {
    const { plans, live } = office(lounge());
    live(60 * MINUTE);
    expect(plans.length).toBeGreaterThan(6);
    expect(plans.length).toBeLessThan(90);
    expect(new Set(plans.map(({ spot }) => spot.doing)).size).toBe(3);
  });

  it("walks around furniture and through walls never", () => {
    const { plans, furniture, live } = office(lounge());
    live(60 * MINUTE);
    const grid = buildOfficeNavGrid(layout, furniture, { agentRadius: 0, cellSize: 4 });
    for (const { path } of plans) for (const [i, to] of path.slice(1).entries()) expect(hasClearLineOfSight(grid, path[i]!.x, path[i]!.y, to.x, to.y), JSON.stringify(path)).toBe(true);
  });

  it("starts every way where the last one ended", () => {
    const { plans, live } = office(lounge());
    live(60 * MINUTE);
    for (const [i, plan] of plans.slice(1).entries()) {
      expect(plan.from).toEqual(plans[i]!.spot);
      expect(plan.startsAt).toBeGreaterThan(catArrivesAt(plans[i]!));
      const [start] = plan.path;
      expect(Math.hypot(start!.x - plan.from.x, start!.y - plan.from.y) * WORLD_SCALE).toBeLessThan(1.6);
    }
  });

  it("leaves at once when somebody sits down on her or takes her sofa away", () => {
    for (const disturb of ["sit", "remove"] as const) {
      const { cat, plans, sitters, furniture, live, now } = office(lounge());
      while (catStage(cat.getPlan(), now()).kind !== "resting" || plans.length === 0) live(1000);
      const { spot } = cat.getPlan();
      const count = plans.length;
      if (disturb === "sit") sitters.push(spot);
      else furniture.splice(0);
      live(1000);
      expect(plans.length).toBe(count + 1);
      expect(cat.getPlan().spot).not.toEqual(spot);
    }
  });

  it("turns round where she is when the way changes under her", () => {
    const { cat, plans, furniture, live, now } = office(lounge());
    while (catStage(cat.getPlan(), now()).kind !== "walking") live(1000);
    const here = catGroundPoint(cat.getPlan(), now());
    const count = plans.length;
    furniture.splice(0);
    cat.tick();
    expect(plans.length).toBe(count + 1);
    const [start] = cat.getPlan().path;
    expect(Math.hypot(start!.x - here.x, start!.y - here.y) * WORLD_SCALE).toBeLessThan(0.8);
  });
});
