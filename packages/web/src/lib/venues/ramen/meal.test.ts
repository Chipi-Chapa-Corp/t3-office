import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { type Bench, defaultLook, encodeLook } from "@t3-office/protocol";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import type { Deed, Guest, LiveRoom, Moment, Piece } from "../venue.ts";
import { eat, type Mover, tableware } from "./eating.ts";
import { canSlurp, isBroth, isEaten, ITEMS, leftOf, type Meal, MOUTHFULS, readMeal, takes, writeMeal } from "./meal.ts";

const EMPTY: Meal = { bowl: 2, items: [], mouthfuls: 0 };
const full: Meal = { bowl: 1, items: ["miso", "noodles", "pork", "corn", "butter"], mouthfuls: 0 };
const ROOM = { halfWidth: 4.1, back: -6.4, front: -0.12, height: 2.8, deep: 0.5, doorX: -2.9, paint: 0, seed: 1, parts: [{ x0: -4.1, x1: 4.1, z0: -6.4, z1: -0.12 }] };
const FRAME = 1 / 60;

function openBar() {
  const notes = new Map<string, Bench>();
  const [shown, placed] = [new Map<Mover, boolean>(), new Map<Mover, Piece>()];
  const heard: string[] = [];
  const posed = new Set<Mover>();
  const skeleton = createSkeleton(encodeLook(defaultLook("Ann")));
  const bearer = bearerBodyOf(gaitBodyOf(skeleton.root, skeleton), skeleton);
  let clock = 1000;
  const live: LiveRoom<Mover> = {
    room: ROOM,
    inWorld: new THREE.Matrix4(),
    sculpt: () => () => undefined,
    notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void notes.set(name, { id: name, work, by: "you", at: clock * 1000 }) },
    isTaken: () => false,
    move: (name, piece) => void placed.set(name, piece),
    show: (name, isShown) => void shown.set(name, isShown),
    play: (ring) => void heard.push(ring.name),
    offer: (_: Deed) => undefined,
    pose: (name) => void posed.add(name),
    signal: () => undefined,
    shine: () => undefined,
    bend: (_, bend) => bend(skeleton, bearer),
    direct: () => undefined,
    hang: () => undefined,
    inRoom: ({ x, y, z }) => [x, y, z],
  };
  const running = eat(live, [[0, 2]], [0, 0, -3.7]);
  const sit = (stool: number, id = "you"): Guest => ({ id, name: id, at: [0, 0, -2], facing: 0, seat: `stool-${stool}-1`, isYou: id === "you" });
  const wait = (seconds: number, guests: readonly Guest[], held: readonly string[] = []) => {
    for (const until = clock + seconds; clock < until; clock += FRAME) running.step({ dt: FRAME, clock, hour: 12, day: 1, guests, passers: [], held: new Set(held) } satisfies Moment);
  };
  const tap = (code: string, guests: readonly Guest[]) => {
    wait(FRAME, guests, [code]);
    wait(1, guests);
  };
  return { notes, shown, placed, heard, posed, skeleton, sit, wait, tap, meal: (stool: number) => readMeal(notes.get(`bowl${stool - 1}`) ?? null, null) };
}

describe("a bowl of ramen", () => {
  it("survives being written down and read again", () => {
    for (const meal of [EMPTY, full, { bowl: 4, items: [...ITEMS], mouthfuls: 3 }]) expect(readMeal({ work: writeMeal(meal) }, null)).toEqual(meal);
  });

  it("takes one broth and everything else once, and nothing more after the first mouthful", () => {
    expect(ITEMS.filter((item) => takes(full, item)).every((item) => !isBroth(item) && !full.items.includes(item))).toBe(true);
    expect(takes(EMPTY, "shoyu")).toBe(true);
    expect(ITEMS.some((item) => takes({ ...EMPTY, mouthfuls: 1 }, item))).toBe(false);
  });

  it("gets emptier with every mouthful, noodles and broth last, until only the bowl is left", () => {
    const left = Array.from({ length: MOUTHFULS + 1 }, (_, mouthfuls) => leftOf({ ...full, mouthfuls }));
    for (const [i, items] of left.entries()) if (i > 0) expect(items.length).toBeLessThanOrEqual(left[i - 1]!.length);
    expect(left[MOUTHFULS - 1]).toEqual(expect.arrayContaining(["miso", "noodles"]));
    expect(left[MOUTHFULS]).toEqual([]);
  });

  it("cannot be slurped with nothing but toppings in it", () => {
    expect(canSlurp({ ...EMPTY, items: ["egg", "corn"] })).toBe(false);
    expect(canSlurp(full)).toBe(true);
    expect(canSlurp({ ...full, mouthfuls: MOUTHFULS })).toBe(false);
  });
});

describe("somebody at the counter", () => {
  it("takes a bowl, fills it, slurps it empty and takes another", () => {
    const { sit, tap, wait, meal, heard } = openBar();
    const you = [sit(2)];
    wait(0.1, you);
    expect(meal(2)).toBeNull();
    for (let i = 0; i < 4; i += 1) tap("KeyF", you);
    expect(meal(2)!.items).toHaveLength(3);
    expect(meal(2)!.items.filter(isBroth)).toHaveLength(1);
    expect(heard).toEqual(["bubble", "bubble", "bubble", "bubble"]);
    wait(10, you, ["Space"]);
    expect(isEaten(meal(2)!)).toBe(false);
    wait(0.5, you);
    wait(10, you, ["Space"]);
    expect(isEaten(meal(2)!)).toBe(true);
    expect(heard.filter((sound) => sound === "slurp")).toHaveLength(MOUTHFULS);
    tap("KeyF", you);
    expect(meal(2)).toMatchObject({ items: [], mouthfuls: 0 });
  });

  it("chooses what goes in, and never what is in already", () => {
    const { sit, tap, meal } = openBar();
    const you = [sit(3)];
    for (const code of ["KeyF", "KeyD", "KeyF", "KeyA", "KeyF"]) tap(code, you);
    const { items } = meal(3)!;
    expect(items[0]).toBe("miso");
    expect(new Set(items).size).toBe(items.length);
  });

  it("eats a bowl of the house from the stool in front of it, not the neighbour's", () => {
    const { sit, wait, meal } = openBar();
    wait(1, [sit(1)], ["Space"]);
    expect(meal(1)!.mouthfuls).toBeGreaterThan(0);
    expect(meal(2)).toBeNull();
  });

  it("leans over the bowl and sits up again, however many frames it takes", () => {
    const { sit, wait, skeleton } = openBar();
    const you = [sit(1)];
    wait(2, you, ["Space"]);
    expect(skeleton.spine.rotation.x).toBeGreaterThan(0.2);
    expect(skeleton.spine.rotation.x).toBeLessThan(0.5);
    wait(4, you);
    expect(skeleton.spine.rotation.x).toBeLessThan(0.02);
  });

  it("eats with the chopsticks and puts them back where they lay", () => {
    const { sit, wait, posed, placed } = openBar();
    const you = [sit(1)];
    wait(1, you, ["Space"]);
    expect(posed.has("chopsticks0")).toBe(true);
    expect(posed.has("chopsticks3")).toBe(false);
    expect(placed.has("chopsticks0")).toBe(false);
    wait(4, you);
    expect(placed.get("chopsticks0")).toEqual(tableware([[0, 2]], 2.8).chopsticks0);
  });

  it("hides what was eaten", () => {
    const { sit, wait, shown } = openBar();
    const visible = () => [...shown].filter(([name, isShown]) => isShown && name.startsWith("part")).length;
    wait(0.1, []);
    const before = visible();
    wait(5, [sit(1)], ["Space"]);
    wait(1, []);
    expect(visible()).toBeLessThan(before);
  });

  it("brings the moon up over the counter for whoever finishes the bowl of the curtain", () => {
    const { sit, wait, tap, notes, meal } = openBar();
    const you = [sit(2)];
    for (const code of ["KeyF", "KeyF", "KeyF", "KeyD", "KeyD", "KeyF", "KeyA", "KeyF"]) tap(code, you);
    expect(meal(2)!.items).toEqual(["shoyu", "noodles", "seaweed", "egg"]);
    expect(notes.has("moons")).toBe(false);
    for (let i = 0; i < 2; i += 1) {
      wait(5, you, ["Space"]);
      wait(0.5, you);
    }
    expect(notes.get("moons")!.work).toBe("1.1");
  });

  it("steams only while there is broth in the bowl", () => {
    const { sit, wait, tap, shown } = openBar();
    const you = [sit(2)];
    const isSteaming = () => shown.get("steam2") === true;
    tap("KeyF", you);
    expect(isSteaming()).toBe(false);
    tap("KeyF", you);
    expect(isSteaming()).toBe(true);
    for (let i = 0; i < 2; i += 1) {
      wait(5, you, ["Space"]);
      wait(0.5, you);
    }
    expect(isSteaming()).toBe(false);
  });

  it("makes the lanterns swing only when everybody slurps at once", () => {
    const swings = (stools: readonly number[]) => {
      const { sit, wait, placed, notes } = openBar();
      const guests = [1, 4].map((stool, i) => sit(stool, i ? "bob" : "you"));
      wait(0.1, guests);
      for (const stool of stools) if (stool !== 1) notes.set(`bowl${stool - 1}`, { id: "", by: "bob", work: "01sn", at: 1000_100 });
      wait(0.5, guests, stools.includes(1) ? ["Space"] : []);
      return Math.abs(placed.get("lantern0")?.roll ?? 0) > 0.01;
    };
    expect(swings([1])).toBe(false);
    expect(swings([4])).toBe(false);
    expect(swings([1, 4])).toBe(true);
  });

  it("has every bowl laid with models from the start", () => {
    expect(new Set(Object.values(tableware([[0, 2]], 2.8)).map(({ asset }) => asset))).toEqual(new Set(["bowl", "broth", "noodles", "pork_slice", "egg_half", "seaweed_sheet", "fish_cake", "bamboo_shoot", "scallion_pinch", "corn_pinch", "butter", "chili_threads", "ladle", "slurped_noodles", "chopsticks", "lantern", "wisp"]));
  });
});
