import * as THREE from "three";
import { markPassable } from "../../../physics/passable.ts";
import { type Fixture, KitBatch } from "../../kitBatch.ts";
import type { Kit } from "../../kitMesh.ts";
import { type Building, type Placement, type Stance, toWorldSpot } from "../../plan.ts";
import { Site } from "../../site.ts";
import { wrapTown } from "../../townMesh.ts";
import { BELLS, doorLeaf, LEAF_HEIGHT } from "../entrances.ts";
import { REVEAL, surveyLots } from "../house.ts";
import { houseNumber } from "../ornaments.ts";
import { isReachedFromYard } from "../yard.ts";
import { furnishYardPerch } from "../yardPerch.ts";
import type { HouseDoor } from "./houseDoor.ts";
import type { OpenHouse, OpenHouses } from "./openHouses.ts";
import { raiseStairwell } from "./stairwell.ts";

const LEAF = { thick: 0.045, number: 1.42 } as const;
const RAISED_WITHIN = 26;
const SEEN_WITHIN = 18;

function hangLeaf(asset: string, { hung: { doorway, w, color }, turn }: HouseDoor): Placement {
  const hinge = toWorldSpot(doorway, -w / 2, 0);
  return { asset, x: hinge.x, y: doorway.y, z: hinge.z, rotY: turn, scale: 1, tint: color, isShadowless: true };
}

function hangBells({ hung: { doorway, w } }: HouseDoor): Placement {
  const { x, z } = toWorldSpot(doorway, w / 2 + BELLS.aside, REVEAL);
  return { asset: "hall_bells", x, y: doorway.y + BELLS.y, z, rotY: doorway.rotY, scale: 1, isShadowless: true };
}

function dressEntrance({ building, entrance }: OpenHouse): readonly Placement[] {
  return isReachedFromYard(building) ? furnishYardPerch(building) : [hangBells(entrance)];
}

function drawFarLeaf(door: HouseDoor, number: number): Fixture {
  const { w, color } = door.hung;
  const site = new Site();
  const { stone } = site;
  site.clear(0, 0);
  site.stance.stand(0, 0, 0, 0);
  stone.box(w / 2, 0, -LEAF.thick / 2, w, LEAF_HEIGHT, LEAF.thick - 0.004, color);
  doorLeaf(site, { x: w / 2, y: 0, w, h: LEAF_HEIGHT }, 0, color);
  houseNumber(site, number, w / 2, LEAF.number, 0);
  const leaf = wrapTown([{ x: 0, z: 0, stone: stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] }]);
  const { x, y, z, rotY } = hangLeaf("hall_front_door", door);
  leaf.root.position.set(x, y, z);
  leaf.root.rotation.y = rotY;
  markPassable(leaf.root, "door");
  return leaf;
}

interface Inside {
  readonly walls: Fixture;
  readonly fittings: KitBatch;
  readonly leaves: KitBatch;
}

class RaisedHouse {
  readonly root = new THREE.Group();
  readonly #house: OpenHouse;
  readonly #getKit: () => Kit | null;
  readonly #farLeaf: Fixture;
  #inside: Inside | null = null;

  constructor(house: OpenHouse, number: number, getKit: () => Kit | null) {
    this.#house = house;
    this.#getKit = getKit;
    this.#farLeaf = drawFarLeaf(house.entrance, number);
    this.root.add(this.#farLeaf.root);
  }

  approach({ x, y, z }: Pick<Stance, "x" | "y" | "z">, opened: Building | null): void {
    const { building, entrance } = this.#house;
    const distance = Math.hypot(building.x - x, building.z - z);
    const kit = this.#getKit();
    if (kit && distance < RAISED_WITHIN) this.#inside ??= this.#raise(kit);
    if (!this.#inside) return;
    const { walls, fittings, leaves } = this.#inside;
    const isSeen = opened === building || (distance < SEEN_WITHIN && (!entrance.isShut || this.#house.storeyAt(x, z, y) !== null));
    walls.root.visible = fittings.root.visible = isSeen;
    this.#farLeaf.root.visible = !leaves.isServed;
    this.#leaves().forEach((leaf, i) => {
      leaves.move(i, leaf);
      leaves.setVisible(i, i === 0 || isSeen);
    });
  }

  dispose(): void {
    this.#farLeaf.dispose();
    this.#inside?.walls.dispose();
    this.#inside?.fittings.dispose();
    this.#inside?.leaves.dispose();
  }

  #leaves(): Placement[] {
    return [hangLeaf(isReachedFromYard(this.#house.building) ? "hall_flat_door" : "hall_front_door", this.#house.entrance), ...this.#house.flatDoors.map((door) => hangLeaf("hall_flat_door", door))];
  }

  #raise(kit: Kit): Inside {
    const stairwell = raiseStairwell(this.#house.building, this.#house.plan);
    const walls = wrapTown([stairwell], "indoors");
    const [fittings, leaves] = [stairwell.outdoors, [...this.#leaves(), ...dressEntrance(this.#house)]].map((placements) => new KitBatch(kit, placements, "shop")) as [KitBatch, KitBatch];
    markPassable(leaves.root, "door");
    this.root.add(walls.root, fittings.root, leaves.root);
    this.root.updateMatrixWorld(true);
    return { walls, fittings, leaves };
  }
}

export class HouseStage implements Fixture {
  readonly root = new THREE.Group();
  readonly #houses: readonly RaisedHouse[];

  constructor(houses: OpenHouses, buildings: readonly Building[], getKit: () => Kit | null) {
    const lots = surveyLots(buildings);
    this.#houses = houses.list.map((house) => new RaisedHouse(house, lots.get(house.building)!.number, getKit));
    for (const { root } of this.#houses) this.root.add(root);
  }

  approach(focus: Pick<Stance, "x" | "y" | "z">, opened: Building | null): void {
    for (const house of this.#houses) house.approach(focus, opened);
  }

  dispose(): void {
    for (const house of this.#houses) house.dispose();
  }
}
