import { ThingStateSchema } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { specOf } from "../../things/catalog.ts";
import { HERE, standWith, startTheClock, stopTheClock } from "../../things/testing/standWith.ts";
import type { Vec } from "../../world/sculptor.ts";
import { ROOM, stubRoom } from "../testing/stubRoom.ts";
import type { Deed, LiveRoom } from "../venue.ts";
import { type Clay, heightOf } from "./clay.ts";
import { clayIn, dipsOf, FIRING, isRaw, namePot, POT, titleOfPot } from "./making.ts";
import { cutOff, isOpened, PotShelves, shelve } from "./ownPot.ts";
import { formOf } from "./potter.ts";
import { KILN, KILN_AT, RACK } from "./sizes.ts";

const FEET: Vec = [HERE.x, 0, HERE.z];
const [WIDE, TALL] = [formOf(3), formOf(4)];
const TUBS: readonly Vec[] = [[0.4, 0.6, 0.2], [0.8, 0.6, 0.2]];
const RACKS: readonly Vec[] = [RACK.boards[1], RACK.boards[4]].flatMap((up) => [0, 0.4, 0.8].map((along): Vec => [along, up, 0.5]));

function openShop() {
  const { wares, store, stage, world, pass } = standWith([]);
  const toWorld = ([x, y, z]: Vec): Vec => [x - KILN_AT[0] + FEET[0], y, z - KILN_AT[2] - 1 + FEET[2]];
  const toRoom = ([x, y, z]: Vec): Vec => [x - FEET[0] + KILN_AT[0], y, z - FEET[2] + KILN_AT[2] + 1];
  let deeds: Deed[] = [];
  const room: LiveRoom = {
    ...stubRoom(ROOM),
    offer: (deed) => void deeds.push(deed),
    wares: {
      held: (kind) => wares.held(kind),
      lying: (kind) => wares.lying(kind).map((ware) => ({ ...ware, at: toRoom(ware.at) })),
      kept: (kind) => wares.kept(kind),
      make: (making, at) => wares.make(making, toWorld(at)),
      put: (id, at) => wares.put(id, toWorld(at)),
      display: (homes) => wares.display(room, homes.map(({ id, at }) => {
        const [x, y, z] = toWorld(at);
        return { id, x, y, z, rotY: 0 };
      })),
    },
  };
  const shelves = new PotShelves(room, { tubs: TUBS, racks: RACKS });
  const step = (isFiring = false) => {
    deeds = [];
    pass(0);
    shelves.step({ isLoadable: !isFiring, isFireable: !isFiring });
    pass(0);
    return deeds.map(({ verb }) => verb);
  };
  const press = (verb: string) => {
    step();
    deeds.find((deed) => deed.verb === verb)!.press();
  };
  const take = (id: string) => store.expect({ type: "take_thing", id, x: 0, y: 0, isUsed: false }, world.selfId);
  const makeRaw = (clay: Clay) => {
    cutOff(room, clay, KILN_AT, Date.now() / 1000, "Ann");
    pass(0);
    return wares.lying(POT).at(-1)!.id;
  };
  return { wares, store, stage, step, press, take, makeRaw };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "Date"], now: 1_000_000 });
  stopTheClock();
});
afterEach(startTheClock);

describe("a pot of your own", () => {
  it("goes from the wheel through two glazes and the fire into your hands, and keeps its shape and its colours", () => {
    const { wares, store, step, press, take, makeRaw } = openShop();
    const id = makeRaw(WIDE);
    expect(step()).toEqual(["Fire the kiln"]);
    take(id);
    press("Dip it in Celadon");
    press("Dip it in Cobalt");
    expect(dipsOf(wares.held(POT)!.made).map(({ glaze }) => glaze)).toEqual([0, 1]);
    press("Put it in the kiln");
    press("Fire the kiln");
    vi.advanceTimersByTime(FIRING + 1);
    take(id);
    const { made } = wares.held(POT)!;
    expect(isRaw(made)).toBe(false);
    expect(titleOfPot(made)).toBe("Ann's pot");
    expect(dipsOf(made).map(({ glaze }) => glaze)).toEqual([0, 1]);
    expect(clayIn(id).radii.every((radius, ring) => Math.abs(radius - WIDE.radii[ring]!) < 0.003)).toBe(true);
    expect(step()).toEqual(["Fire the kiln"]);
    expect(ThingStateSchema.safeParse({ id, ...store.get(id) }).success).toBe(true);
    expect(store.get(id)!.isKept).toBe(true);
  });

  it("looks raw until the kiln opens, then fired, without anybody doing anything", () => {
    const { store, press, take, makeRaw } = openShop();
    const id = makeRaw(WIDE);
    take(id);
    press("Put it in the kiln");
    press("Fire the kiln");
    const look = () => specOf(id)!.looks!(id, store.get(id)!.made!, Date.now());
    const raw = look();
    expect(raw.changesAt).toBe(Date.now() + FIRING);
    vi.advanceTimersByTime(FIRING);
    expect(look().asset).not.toBe(raw.asset);
    expect(look().changesAt).toBe(Infinity);
  });

  it("takes three coats and no more, and none while it is in nobody's hands", () => {
    const { press, take, makeRaw, step } = openShop();
    take(makeRaw(WIDE));
    for (let i = 0; i < 3; i += 1) press("Dip it in Cobalt");
    expect(step()).toEqual(["Put it in the kiln", "Fire the kiln"]);
  });

  it("finds a free place in the kiln for every pot, tall ones on top, and none while it burns", () => {
    const { wares, press, take, makeRaw, step } = openShop();
    for (const clay of [TALL, WIDE, WIDE, WIDE]) {
      vi.advanceTimersByTime(200);
      take(makeRaw(clay));
      press("Put it in the kiln");
      vi.advanceTimersByTime(2_000);
    }
    step();
    const spots = wares.lying(POT).map(({ id, at }) => ({ id, at: at.map((part) => part.toFixed(2)).join() }));
    expect(new Set(spots.map(({ at }) => at)).size).toBe(4);
    const isTall = ({ id }: { readonly id: string }) => heightOf(clayIn(id)) > KILN.shelves[1] - KILN.shelves[0];
    const tall = wares.lying(POT).filter(isTall);
    expect(tall.length).toBeGreaterThan(0);
    expect(tall.every(({ at: [, up] }) => up > KILN.shelves[2])).toBe(true);
    vi.advanceTimersByTime(200);
    take(makeRaw(WIDE));
    expect(step(true)).not.toContain("Put it in the kiln");
  });

  it("stands on the rack before the shop's own pots when its maker let it go, the newest first, and nothing touches the board above", () => {
    const kept = [1, 2].map((nth) => ({ id: namePot(WIDE, nth), made: [{ what: "f01", at: nth }] }));
    const shown = shelve([...kept, { id: namePot(TALL, 3), made: [{ what: "f02", at: 3 }] }], RACKS);
    expect(shown.slice(0, 3).map(({ id }) => id)).toEqual([namePot(TALL, 3), namePot(WIDE, 2), namePot(WIDE, 1)]);
    expect(new Set(shown.map(({ at }) => at.join())).size).toBe(shown.length);
    for (const { id, at: [, up] } of shown) if (up === RACK.boards[1]) expect(heightOf(clayIn(id))).toBeLessThan(RACK.boards[2] - RACK.boards[1]);
  });

  it("can only be cut off once it is more than a lump", () => {
    expect(isOpened(WIDE)).toBe(true);
    expect(isOpened({ ...WIDE, raised: 0 })).toBe(false);
  });
});
