import * as THREE from "three";
import { markPassable } from "../../../physics/passable.ts";
import type { Fixture } from "../../kitBatch.ts";
import { type Building, type Stance, toWorldSpot } from "../../plan.ts";
import { Site } from "../../site.ts";
import { wrapTown } from "../../townMesh.ts";
import { doorLeaf, LEAF_HEIGHT } from "../entrances.ts";
import { surveyLots } from "../house.ts";
import { houseNumber } from "../ornaments.ts";
import type { HouseDoor } from "./houseDoor.ts";
import type { OpenHouse, OpenHouses } from "./openHouses.ts";
import { raiseStairwell } from "./stairwell.ts";

const LEAF = { thick: 0.045, number: 1.42 } as const;
const RAISED_WITHIN = 26;
const SEEN_WITHIN = 18;

class Leaf {
  readonly root = markPassable(new THREE.Group(), "door");
  readonly #door: HouseDoor;

  constructor(door: HouseDoor, number: number | null) {
    this.#door = door;
    const { doorway, w, color } = door.hung;
    const site = new Site();
    const { stone } = site;
    site.clear(0, 0);
    site.stance.stand(0, 0, 0, 0);
    const panel = { x: w / 2, y: 0, w, h: LEAF_HEIGHT };
    stone.box(w / 2, 0, -LEAF.thick / 2, w, LEAF_HEIGHT, LEAF.thick - 0.004, color);
    doorLeaf(site, panel, 0, color);
    site.within(w, 0, -LEAF.thick, Math.PI, () => doorLeaf(site, panel, 0, color));
    if (number !== null) houseNumber(site, number, w / 2, LEAF.number, 0);
    this.root.add(wrapTown([{ x: 0, z: 0, stone: stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] }]).root);
    const hinge = toWorldSpot(doorway, -w / 2, 0);
    this.root.position.set(hinge.x, doorway.y, hinge.z);
    this.swing();
  }

  swing(): void {
    if (this.root.rotation.y === this.#door.turn) return;
    this.root.rotation.y = this.#door.turn;
    this.root.updateMatrixWorld(true);
  }
}

class RaisedHouse {
  readonly root = new THREE.Group();
  readonly #house: OpenHouse;
  readonly #entrance: Leaf;
  #inside: { readonly root: THREE.Object3D; readonly leaves: readonly Leaf[] } | null = null;

  constructor(house: OpenHouse, number: number) {
    this.#house = house;
    this.#entrance = new Leaf(house.entrance, number);
    this.root.add(this.#entrance.root);
  }

  approach({ x, y, z }: Pick<Stance, "x" | "y" | "z">, opened: Building | null): void {
    const { building, plan, entrance, flatDoors } = this.#house;
    const distance = Math.hypot(building.x - x, building.z - z);
    if (!this.#inside && distance < RAISED_WITHIN) {
      const leaves = flatDoors.map((door) => new Leaf(door, null));
      const { root } = wrapTown([raiseStairwell(building, plan)], "indoors");
      root.add(...leaves.map((leaf) => leaf.root));
      this.root.add(root);
      root.updateMatrixWorld(true);
      this.#inside = { root, leaves };
    }
    if (this.#inside) this.#inside.root.visible = opened === building || (distance < SEEN_WITHIN && (!entrance.isShut || this.#house.storeyAt(x, z, y) !== null));
    for (const leaf of [this.#entrance, ...(this.#inside?.leaves ?? [])]) leaf.swing();
  }
}

export class HouseStage implements Fixture {
  readonly root = new THREE.Group();
  readonly #houses: readonly RaisedHouse[];

  constructor(houses: OpenHouses, buildings: readonly Building[]) {
    const lots = surveyLots(buildings);
    this.#houses = houses.list.map((house) => new RaisedHouse(house, lots.get(house.building)!.number));
    for (const { root } of this.#houses) this.root.add(root);
  }

  approach(focus: Pick<Stance, "x" | "y" | "z">, opened: Building | null): void {
    for (const house of this.#houses) house.approach(focus, opened);
  }

  dispose(): void {
    this.root.traverse((part) => part instanceof THREE.Mesh && part.geometry.dispose());
  }
}
