import { type CatPlan, DAY_SECONDS, type OfficeLayout, type PlacedFurniture, type Point2D, type T3ThreadStatus, WORLD_SCALE, buildOfficeNavGrid, catArrivesAt, catGroundPoint, catStage, daylightAt, hasClearLineOfSight, weatherAt } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { CatController, type Walker } from "./catController.ts";
import { JanitorController } from "./janitorController.ts";
import { buildOfficeLayout } from "./layout.ts";

const MINUTE = 60_000;
const layoutOf = (status: T3ThreadStatus, privateRooms: readonly string[] = []): OfficeLayout => {
  const threads = ["a", "b"].map((id) => ({ id, hostId: "host", projectId: "project", projectName: "project", title: id, status, updatedAt: "2026-12-24T18:00:00Z", model: null, provider: null, branch: null, lastActivity: null, subagents: [] }));
  return buildOfficeLayout(threads, undefined, undefined, undefined, undefined, undefined, new Set(privateRooms));
};
const layout = layoutOf("idle");
const { hallwayRect: hall } = layout;
const placed = (id: string, kind: PlacedFurniture["kind"], share: number): PlacedFurniture => ({ id, kind, x: hall.x + hall.w * share, y: hall.y + hall.h * 0.35, rotation: 0, lit: true });

const [MIDNIGHT, SEED] = [1_080_000, 1];

function office(furniture: PlacedFurniture[]) {
  let now = MIDNIGHT;
  let seed = 7;
  const sitters: Point2D[] = [];
  const plans: CatPlan[] = [];
  let walkers: readonly Walker[] = [];
  const rooms = { layout };
  const cat = new CatController({
    getLayout: () => rooms.layout,
    getFurniture: () => furniture,
    getSitters: () => sitters,
    getWalkers: () => walkers,
    onChange: ({ plan }) => {
      if (plan !== plans.at(-1)) plans.push(plan);
    },
    random: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    now: () => now,
    weatherSeed: SEED,
  });
  const live = (ms: number) => {
    for (const until = now + ms; now < until; now += 1000) cat.tick();
  };
  const passBy = (from: Point2D, to: Point2D, ms: number) => {
    let nearest = Infinity;
    for (let gone = 0; gone <= ms; gone += 10, now += 10) {
      const somebody = { id: "somebody", angle: 0, x: from.x + ((to.x - from.x) * gone) / ms, y: from.y + ((to.y - from.y) * gone) / ms };
      walkers = [somebody];
      if (gone % 100 === 0) cat.tick();
      const { x, y } = catGroundPoint(cat.getNews().plan, now);
      nearest = Math.min(nearest, Math.hypot(x - somebody.x, y - somebody.y) * WORLD_SCALE);
    }
    walkers = [];
    return nearest;
  };
  const stand = (...people: readonly Walker[]) => (walkers = people);
  return { cat, rooms, plans, sitters, furniture, live, passBy, stand, now: () => now };
}

const lounge = () => [placed("sofa", "sofa", 0.3), placed("chair", "armchair", 0.55), placed("fish", "aquarium", 0.75)];

describe("the day of the cat", () => {
  it("speaks only when her plan changes", () => {
    const { plans, live } = office(lounge());
    live(60 * MINUTE);
    expect(plans.length).toBeGreaterThan(6);
    expect(plans.length).toBeLessThan(90);
    expect(new Set(plans.map(({ spot }) => spot.doing)).size).toBe(4);
  });

  it("lies in the sun only while it shines, on open floor and in ever new spots", () => {
    const { plans, furniture, live } = office(lounge());
    live(180 * MINUTE);
    const isSunny = (at: number) => daylightAt(at / 1000 / DAY_SECONDS) > 0.5 && weatherAt(at / 1000, SEED).rain === 0;
    const basks = plans.flatMap((plan, i) => (plan.spot.doing === "sprawl" && plans[i + 1] ? [{ plan, leavesAt: plans[i + 1]!.startsAt }] : []));
    expect(basks.length).toBeGreaterThan(10);
    for (const { plan, leavesAt } of basks) {
      for (let at = plan.startsAt; at < leavesAt; at += 1000) expect(isSunny(at)).toBe(true);
      for (const { x, y } of furniture) expect(Math.hypot(x - plan.spot.x, y - plan.spot.y) * WORLD_SCALE).toBeGreaterThan(1.5);
    }
    expect(new Set(basks.map(({ plan: { spot } }) => Math.round(spot.x))).size).toBeGreaterThan(basks.length / 2);
  });

  it("sits down beside a robot that has worked for long, faces it, and goes when it is done", () => {
    const { cat, rooms, live, now } = office(lounge());
    rooms.layout = layoutOf("running");
    live(2 * MINUTE);
    const seats = rooms.layout.zones.flatMap(({ kind, agentSeat }) => (kind === "main_desk" ? [agentSeat!] : []));
    const besideSeat = ({ spot }: CatPlan) => seats.find(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) * WORLD_SCALE < 1.5);
    expect(besideSeat(cat.getNews().plan)).toBeUndefined();
    while (now() < MIDNIGHT + 60 * MINUTE && !(besideSeat(cat.getNews().plan) && catStage(cat.getNews().plan, now()).kind === "resting")) live(1000);
    const { spot } = cat.getNews().plan;
    const seat = besideSeat(cat.getNews().plan)!;
    expect(Math.cos(spot.angle - Math.atan2(seat.x - spot.x, seat.y - spot.y))).toBeGreaterThan(0.9);
    expect(Math.hypot(seat.x - spot.x, seat.y - spot.y) * WORLD_SCALE).toBeGreaterThan(0.7);
    rooms.layout = layoutOf("completed");
    live(1000);
    expect(besideSeat(cat.getNews().plan)).toBeUndefined();
    expect(cat.getNews().plan.path.length).toBeGreaterThan(1);
  });

  it("never sits down in a room that is private", () => {
    const { rooms, plans, live } = office([]);
    rooms.layout = layoutOf("running", ["host:a", "host:b"]);
    live(60 * MINUTE);
    for (const { spot } of plans) for (const { rect } of rooms.layout.rooms) expect(spot.x > rect.x && spot.x < rect.x + rect.w && spot.y > rect.y && spot.y < rect.y + rect.h).toBe(false);
  });

  it("walks around furniture and through walls never", () => {
    const { plans, furniture, live } = office(lounge());
    live(60 * MINUTE);
    const grid = buildOfficeNavGrid(layout, furniture, { agentRadius: 0, cellSize: 4 });
    for (const { path } of plans) for (const [i, to] of path.slice(1).entries()) expect(hasClearLineOfSight(grid, path[i]!.x, path[i]!.y, to.x, to.y), JSON.stringify(path)).toBe(true);
  });

  it("goes through an open door, not through its glass", () => {
    const { rect, doorRect } = layout.janitorRoom!;
    for (const aside of [30, rect.w - 30]) {
      const { cat, live } = office([{ ...placed("bench", "armchair", 0.5), x: rect.x + aside, y: rect.y + rect.h * 0.6 }]);
      live(1000);
      const { path } = cat.getNews().plan;
      expect(path.at(-1)!.y).toBeLessThan(rect.y + rect.h);
      for (const [i, to] of path.slice(1).entries()) {
        for (let share = 0; share <= 1; share += 0.02) {
          const [x, y] = [path[i]!.x + (to.x - path[i]!.x) * share, path[i]!.y + (to.y - path[i]!.y) * share];
          if (Math.abs(y - rect.y - rect.h) > doorRect.w / 2) continue;
          for (const hinge of [doorRect.x, doorRect.x + doorRect.w]) expect(Math.abs(x - hinge), JSON.stringify(path)).toBeGreaterThan(9);
        }
      }
    }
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
      while (catStage(cat.getNews().plan, now()).kind !== "resting" || plans.length === 0) live(1000);
      const { spot } = cat.getNews().plan;
      const count = plans.length;
      if (disturb === "sit") sitters.push(spot);
      else furniture.splice(0);
      live(1000);
      expect(plans.length).toBe(count + 1);
      expect(cat.getNews().plan.spot).not.toEqual(spot);
    }
  });

  it("steps out of the way of feet that come at her, and then goes on", () => {
    const { cat, plans, live, passBy, now } = office(lounge());
    while (catStage(cat.getNews().plan, now()).kind !== "walking") live(1000);
    const { spot } = cat.getNews().plan;
    const count = plans.length;
    const { x, y } = catGroundPoint(cat.getNews().plan, now());
    passBy({ x: x - 150, y }, { x: x + 150, y }, 1500);
    const [aside] = plans.slice(count);
    expect(aside!.pace).toBe("trot");
    expect(Math.abs(aside!.spot.y - y) * WORLD_SCALE).toBeGreaterThan(0.6);
    live(6000);
    expect(cat.getNews().plan.spot).toMatchObject({ x: spot.x, y: spot.y });
  });

  it("is out of the way in time, however fast somebody runs and from wherever they come", () => {
    for (const speed of [0.1, 0.2, 0.34]) {
      for (let side = 0; side < 8; side += 1) {
        const { cat, live, passBy, now } = office(lounge());
        while (catStage(cat.getNews().plan, now()).kind !== "walking") live(1000);
        const meetsIn = 1500;
        const { x, y } = catGroundPoint(cat.getNews().plan, now() + meetsIn);
        const [runX, runY] = [Math.sin((side * Math.PI) / 4) * speed * meetsIn, Math.cos((side * Math.PI) / 4) * speed * meetsIn];
        expect(passBy({ x: x - runX, y: y - runY }, { x: x + runX, y: y + runY }, 2 * meetsIn), `${speed} from side ${side}`).toBeGreaterThan(0.45);
      }
    }
  });

  it("does not mind people who walk past at a distance or come to a resting cat", () => {
    const { cat, plans, live, passBy, now } = office([placed("fish", "aquarium", 0.5)]);
    while (catStage(cat.getNews().plan, now()).kind !== "resting" || plans.length === 0) live(1000);
    const { x, y } = cat.getLyingPoint()!;
    const count = plans.length;
    passBy({ x: x - 150, y: y + 30 }, { x: x + 150, y: y + 30 }, 1500);
    passBy({ x: x - 150, y }, { x: x - 22, y }, 600);
    expect(plans.length).toBe(count);
    passBy({ x: x - 22, y }, { x, y }, 600);
    expect(plans.length).toBe(count + 1);
  });

  it("lets people pet her while they stand by her, and leaves when she has had enough", () => {
    const { cat, plans, live, stand, now } = office(lounge());
    while (catStage(cat.getNews().plan, now()).kind !== "resting" || plans.length === 0) live(1000);
    const { x, y } = cat.getNews().plan.spot;
    const [near, far] = [{ id: "near", angle: 0, x: x + 20, y }, { id: "far", angle: 0, x: x + 90, y }];
    stand(near, far);
    cat.pet("near", true);
    cat.pet("far", true);
    expect(cat.getNews().petters).toEqual(["near"]);
    stand({ ...near, x: x + 60 }, far);
    live(1000);
    expect(cat.getNews().petters).toEqual([]);
    stand(near);
    live(1000);
    cat.pet("near", true);
    const count = plans.length;
    live(12_000);
    expect(plans.length).toBe(count);
    expect(cat.getNews().petters).toEqual(["near"]);
    live(30_000);
    expect(plans.length).toBeGreaterThan(count);
    expect(cat.getNews().petters).toEqual([]);
  });

  it("is carried by one person, and lands beside them when put down, when they sit down or go out, or when she has had enough", () => {
    for (const ending of ["put down", "sat down", "walked out", "enough"] as const) {
      const { cat, plans, live, stand, now } = office(lounge());
      while (catStage(cat.getNews().plan, now()).kind !== "resting" || plans.length === 0) live(1000);
      const { x, y } = cat.getNews().plan.spot;
      const [ann, bob] = [{ id: "ann", angle: 0, x: x + 20, y }, { id: "bob", angle: 0, x: x - 20, y }];
      stand(ann, bob);
      cat.carry("ann", true);
      cat.carry("bob", true);
      cat.pet("bob", true);
      expect(cat.getNews()).toMatchObject({ carrier: { id: "ann", mood: "content" }, petters: [] });
      expect(cat.getLyingPoint()).toBe(null);
      const there = { ...ann, x: hall.x + hall.w * 0.5, y: hall.y + hall.h * 0.7 };
      stand(there, bob);
      live(5_000);
      expect(cat.getNews().carrier?.id).toBe("ann");
      if (ending === "put down") cat.carry("ann", false);
      else if (ending === "sat down") stand(bob);
      else if (ending === "walked out") stand({ ...there, y: hall.y + hall.h + 6 }, bob);
      live(ending === "enough" ? 10 * MINUTE : 1_000);
      const landed = plans.find(({ from }) => from.doing === "held")!;
      expect(cat.getNews().carrier).toBe(null);
      expect(Math.hypot(landed.spot.x - there.x, landed.spot.y - there.y)).toBeLessThan(30);
      expect(landed.spot.height).toBe(0);
    }
  });

  it("dozes off in the arms or asks to be let down, and jumps only after asking", () => {
    const endings = new Set<string>();
    for (let round = 0; round < 12; round += 1) {
      const { cat, plans, live, stand, now } = office(lounge());
      live(round * 5 * MINUTE);
      while (catStage(cat.getNews().plan, now()).kind !== "resting" || plans.length === 0) live(1000);
      const { x, y } = cat.getNews().plan.spot;
      stand({ id: "ann", angle: 0, x: x + 20, y });
      cat.carry("ann", true);
      const moods: string[] = [];
      for (let second = 0; cat.getNews().carrier; second += 1) {
        const { mood } = cat.getNews().carrier!;
        if (mood !== moods.at(-1)) moods.push(mood);
        if (second < 16) expect(mood).toBe("content");
        live(1000);
      }
      expect(moods.at(-1)).toBe("restless");
      endings.add(moods.join(" "));
    }
    expect([...endings].toSorted()).toEqual(["content asleep restless", "content restless"]);
  });

  it("is not reached through a wall", () => {
    const { cat, plans, live, stand, now } = office([{ ...placed("sofa", "sofa", 0.5), y: hall.y + 12 }]);
    while (catStage(cat.getNews().plan, now()).kind !== "resting" || plans.length === 0) live(1000);
    const { x } = cat.getNews().plan.spot;
    for (const [id, y] of [["behind", hall.y - 3], ["before", hall.y + 30]] as const) {
      stand({ id, angle: 0, x, y });
      cat.pet(id, true);
      expect(cat.getNews().petters).toEqual(id === "before" ? [id] : []);
    }
  });

  it("is walked around by the janitor while she lies on the floor", () => {
    const strokes = [{ id: "g", authorId: "a", authorName: "a", color: "#fff", radius: 0.3, surface: "floor" as const, nx: 0, ny: 1, nz: 0, points: [{ x: (hall.x + hall.w * 0.9) * WORLD_SCALE, y: 0, z: (hall.y + hall.h * 0.5) * WORLD_SCALE }], timestamp: 0 }];
    const nearestTo = (lying: Point2D | null) => {
      const way: Point2D[] = [];
      const janitor = new JanitorController({ getLayout: () => layout, getLyingCat: () => lying, getGraffitiStrokes: () => strokes, eraseGraffitiAt: () => strokes.splice(0).length, onStateChange: ({ x, y }) => way.push({ x, y }), sleepDurationMs: 0 });
      for (let at = 0; at < 60_000; at += 100) janitor.tick(100);
      return { way, distanceTo: (to: Point2D) => way.reduce((least, { x, y }) => Math.min(least, Math.hypot(x - to.x, y - to.y)), Infinity) };
    };
    const middle = nearestTo(null).way.find(({ x, y }) => Math.abs(x - (hall.x + hall.w / 2)) < 30 && y > hall.y + 30 && y < hall.y + hall.h - 30)!;
    expect(nearestTo(middle).distanceTo(middle)).toBeGreaterThan(14);
  });

  it("turns round where she is when the way changes under her", () => {
    const { cat, plans, furniture, live, now } = office(lounge());
    while (catStage(cat.getNews().plan, now()).kind !== "walking") live(1000);
    const here = catGroundPoint(cat.getNews().plan, now());
    const count = plans.length;
    furniture.splice(0);
    cat.tick();
    expect(plans.length).toBe(count + 1);
    const [start] = cat.getNews().plan.path;
    expect(Math.hypot(start!.x - here.x, start!.y - here.y) * WORLD_SCALE).toBeLessThan(0.8);
  });
});
