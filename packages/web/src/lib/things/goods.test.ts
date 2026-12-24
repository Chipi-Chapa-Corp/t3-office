import { ThingIdSchema } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { furnishCellar } from "../world/cellar/cellarFittings.ts";
import { isDownIn } from "../world/cellar/cellarPlan.ts";
import { composeMatrix } from "../world/kitBatch.ts";
import { MATTE_CODE, type PackedGood, type PackedKit, type PackedModel, STILL_LEAF, TO_UNIT } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { BLOCK_Y } from "../world/levels.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { inQuad, type Placement } from "../world/plan.ts";
import { openEverything } from "../world/testing/kitModels.ts";
import { stepsInside } from "../world/testing/shopFloor.ts";
import { LOOSE_PROPS } from "../world/solids.ts";
import { specOf } from "./catalog.ts";
import { type GoodKind, GOOD_KINDS } from "./goodKinds.ts";
import { ARM_REACH, Shelves } from "./goods.ts";
import { matrixOf } from "./spots.ts";

const REACHED = 2.3;
const SHIFTED = 0.006;
const isAtHome = () => false;
let packed: PackedKit;
let kit: Kit;
let shelved: readonly Placement[];
let shelves: Shelves;
let town: Neighbourhood;
const gaps = new Map<number, readonly PackedGood[]>();

beforeAll(() => {
  stubBrowser();
  const layout = createMap(8, 7);
  town = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  packed = openEverything();
  kit = new Kit(packed);
  shelved = [...furnishCellar(town.plan.cellar), ...town.plan.placements, ...town.garden.placements, ...town.shops.fittings.flat().map(({ placement }) => placement)].filter(({ asset }) => kit.goodsOf(asset).length > 0);
  shelves = new Shelves(kit, (x, z) => town.shops.roomAt(x, z));
  shelves.add(shelved, { leaveOut: (index, goods) => gaps.set(index, goods) });
}, 60_000);

const near = ({ x, z }: Placement) => shelves.around(x, z, 3, isAtHome);

describe("goods on the shelves of the town", () => {
  it("has a name of its own for each, one that the server accepts", () => {
    const ids = new Set(shelved.flatMap((shelf) => near(shelf).map(({ id }) => id)));
    expect([...ids].filter((id) => !ThingIdSchema.safeParse(id).success)).toEqual([]);
    expect(ids.size).toBe(shelved.reduce((sum, { asset }) => sum + kit.goodsOf(asset).filter(({ foot }) => foot[1] <= ARM_REACH).length, 0));
  });

  it("shows a good put back where the shelf had it, as large as it was", () => {
    const oneOfEach = new Map(shelved.map((shelf) => [`${shelf.asset} ${shelf.scale}`, shelf]));
    expect(oneOfEach.size).toBeGreaterThan(30);
    const moved = [...oneOfEach.values()].flatMap((shelf) => {
      const alone = new Shelves(kit, () => null);
      alone.add([shelf], { leaveOut: () => undefined });
      const onShelf = composeMatrix(shelf, 1).elements;
      return alone.around(shelf.x, shelf.z, 3, isAtHome).flatMap(({ id, spec, spot }) => {
        const shown = matrixOf(spot).multiply(spec.pieces(spec.rests.put.motion)[0]!.matrix!).elements;
        return shown.every((value, i) => Math.abs(value - onShelf[i]!) < SHIFTED) ? [] : [id];
      });
    });
    expect(moved).toEqual([]);
  });

  it("has an underside, which shows as soon as somebody lifts it", () => {
    const { position, index, models } = packed;
    const isHollow = ({ name, start, count, good }: PackedModel) => {
      const { kind, turn, girth } = good!;
      if (GOOD_KINDS[kind as GoodKind].material === "leaf") return [];
      const upright = new THREE.Quaternion(...turn).invert();
      const corner = (i: number) => new THREE.Vector3().fromArray(position, index[start + i]! * 4).divideScalar(TO_UNIT).applyQuaternion(upright);
      const faces = Array.from({ length: count / 3 }, (_, i) => new THREE.Triangle(corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)));
      const below = faces.reduce((area, face) => area + face.getArea() * Math.max(0, -face.getNormal(new THREE.Vector3()).y), 0);
      return below < girth.half[0] * girth.half[2] ? [`${name} ${kind}`] : [];
    };
    expect(models.filter(({ good }) => good).flatMap(isHollow)).toEqual([]);
  });

  it("does not bend its leaves like a plant that somebody walks through", () => {
    const { tone, index, models } = packed;
    const bends = ({ start, count, good }: PackedModel) => good && index.subarray(start, start + count).some((corner) => tone[corner * 4 + 3]! > MATTE_CODE + STILL_LEAF && tone[corner * 4 + 3]! <= MATTE_CODE + 15);
    expect(models.filter(bends).map(({ name }) => name)).toEqual([]);
  });

  it("stands in the way only until somebody carries it off, when it is a prop of its own", () => {
    const whole = new Set(kit.names.filter((name) => kit.goodsOf(name).length === 1 && kit.goodsOf(name)[0]!.count === kit.modelOf(name).count));
    expect(whole).toEqual(LOOSE_PROPS);
    const lantern = shelved.find(({ asset }) => asset === "lantern")!;
    const alone = new Shelves(kit, () => null);
    alone.add([lantern], { leaveOut: () => undefined });
    expect(alone.bodies(() => false)).toHaveLength(1);
    expect(alone.bodies(() => true)).toEqual([]);
  });

  it("offers nothing through a wall, above the arm or already taken", () => {
    const shelf = shelved.at(-1)!;
    const [good] = near(shelf);
    expect(shelves.around(shelf.x, shelf.z, 3, (id) => id === good!.id).map(({ id }) => id)).not.toContain(good!.id);
    const walled = new Shelves(kit, (x) => x > shelf.x - 0.5);
    walled.add([shelf], { leaveOut: () => undefined });
    expect(walled.around(shelf.x, shelf.z, 3, isAtHome).length).toBeGreaterThan(0);
    expect(walled.around(shelf.x - 1, shelf.z, 3, isAtHome)).toEqual([]);
  });

  it("empties the place of a taken good and fills it again", () => {
    const shelf = shelved.at(-1)!;
    const taken = near(shelf).find(({ id }) => id.startsWith(`goods:${shelf.asset}-`))!;
    shelves.empty([taken.id]);
    const [[index, goods]] = [...gaps] as [[number, readonly PackedGood[]]];
    expect(shelved[index]!.asset).toBe(shelf.asset);
    expect(goods).toHaveLength(1);
    expect(specOf(taken.id)!.model).toBe(`${shelf.asset}#${taken.id.split("-").at(-1)}`);
    shelves.empty([]);
    expect(gaps.get(index)).toEqual([]);
  });

  it("lies below the ground when it lies in the cellar, up to the highest shelf", () => {
    const { cellar } = town.plan;
    const below = furnishCellar(cellar).flatMap((shelf) => near(shelf).filter(({ id }) => id.startsWith(`goods:${shelf.asset}-`)));
    expect(below.length).toBeGreaterThan(30);
    expect(below.filter(({ spot: { at: [x, y, z] } }) => !isDownIn(cellar, x, z, y)).map(({ id }) => id)).toEqual([]);
    expect(isDownIn(cellar, cellar.x, cellar.z, BLOCK_Y)).toBe(false);
  });

  it("can be reached by somebody on the shop floor", () => {
    const beyond = town.shops.list.filter((shop) => inQuad(town.plan.walkable, shop.x, shop.z)).flatMap((shop) => {
      const steps = stepsInside(shop, town.open.colliders);
      const inShop = shelved.filter(({ x, z }) => town.shops.roomAt(x, z) === shop);
      const goods = new Map(inShop.flatMap((shelf) => near(shelf).map(({ id, spot }) => [id, spot.at] as const)));
      const gaps = [...goods].map(([id, [x, , z]]) => ({ id, gap: steps.reduce((least, step) => Math.min(least, Math.hypot(step.x - x, step.z - z)), Infinity) }));
      return gaps.filter(({ gap }) => gap > REACHED).map(({ id, gap }) => `${shop.trade} ${id} ${gap.toFixed(2)}`);
    });
    expect(beyond, beyond.join("\n")).toEqual([]);
  }, 60_000);
});
