import * as THREE from "three";
import { markPassable } from "../../../physics/passable.ts";
import { type Fixture, KitBatch } from "../../kitBatch.ts";
import { Kit } from "../../kitMesh.ts";
import { openParcel, type Parcel } from "../../parcel.ts";
import { type Building, type Placement, type Stance, toWorldSpot } from "../../plan.ts";
import { Site } from "../../site.ts";
import { wrapTown } from "../../townMesh.ts";
import { doorLeaf, LEAF_HEIGHT } from "../entrances.ts";
import { surveyLots } from "../house.ts";
import { houseNumber } from "../ornaments.ts";
import type { FittedHouse, HouseOrder } from "./house.worker.ts";
import houseUrl from "./house.worker.ts?worker&url";
import type { HouseDoor } from "./houseDoor.ts";
import type { OpenHouse, OpenHouses } from "./openHouses.ts";

const LEAF = { thick: 0.045, number: 1.42 } as const;
const READY_WITHIN = 32;
const SEEN_WITHIN = 18;

function fitOut(order: HouseOrder): Promise<Parcel<FittedHouse>> {
  const worker = new Worker(houseUrl, { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Parcel<FittedHouse>>) => resolve(data);
    worker.onerror = ({ message }) => reject(new Error(`The house was not fitted out: ${message}`));
    worker.postMessage(order);
  });
}

function hangLeaf(asset: string, { hung: { doorway, w, color }, turn }: HouseDoor): Placement {
  const hinge = toWorldSpot(doorway, -w / 2, 0);
  return { asset, x: hinge.x, y: doorway.y, z: hinge.z, rotY: turn, scale: 1, tint: color, isShadowless: true };
}

function drawFarLeaf({ hung: { w, color } }: HouseDoor, number: number): THREE.Group {
  const site = new Site();
  const { stone } = site;
  site.clear(0, 0);
  site.stance.stand(0, 0, 0, 0);
  stone.box(w / 2, 0, -LEAF.thick / 2, w, LEAF_HEIGHT, LEAF.thick - 0.004, color);
  doorLeaf(site, { x: w / 2, y: 0, w, h: LEAF_HEIGHT }, 0, color);
  houseNumber(site, number, w / 2, LEAF.number, 0);
  return wrapTown([{ x: 0, z: 0, stone: stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] }]);
}

interface Inside {
  readonly kit: Kit;
  readonly walls: THREE.Group;
  readonly fittings: KitBatch;
  readonly leaves: KitBatch;
}

class RaisedHouse {
  readonly root = new THREE.Group();
  readonly #house: OpenHouse;
  readonly #farLeaf: THREE.Group;
  #isOrdered = false;
  #isGone = false;
  #delivered: FittedHouse | null = null;
  #inside: Inside | null = null;

  constructor(house: OpenHouse, number: number) {
    this.#house = house;
    this.#farLeaf = markPassable(drawFarLeaf(house.entrance, number), "door");
    const { x, y, z, rotY } = hangLeaf("hall_front_door", house.entrance);
    this.#farLeaf.position.set(x, y, z);
    this.#farLeaf.rotation.y = rotY;
    this.root.add(this.#farLeaf);
  }

  approach({ x, y, z }: Pick<Stance, "x" | "y" | "z">, opened: Building | null): void {
    const { building, plan, entrance } = this.#house;
    const distance = Math.hypot(building.x - x, building.z - z);
    if (!this.#isOrdered && distance < READY_WITHIN) {
      this.#isOrdered = true;
      void fitOut({ building, plan }).then((parcel) => {
        if (!this.#isGone) this.#delivered = openParcel(parcel);
      });
    }
    if (this.#delivered) this.#moveIn(this.#delivered);
    this.#delivered = null;
    if (!this.#inside) return;
    const { walls, fittings, leaves } = this.#inside;
    const isSeen = opened === building || (distance < SEEN_WITHIN && (!entrance.isShut || this.#house.storeyAt(x, z, y) !== null));
    walls.visible = fittings.root.visible = isSeen;
    this.#leaves().forEach((leaf, i) => {
      leaves.move(i, leaf);
      leaves.setVisible(i, i === 0 || isSeen);
    });
  }

  dispose(): void {
    this.#isGone = true;
    this.#inside?.fittings.dispose();
    this.#inside?.leaves.dispose();
    this.#inside?.kit.geometry.dispose();
    for (const drawn of [this.#farLeaf, this.#inside?.walls]) drawn?.traverse((part) => part instanceof THREE.Mesh && part.geometry.dispose());
  }

  #leaves(): Placement[] {
    return [hangLeaf("hall_front_door", this.#house.entrance), ...this.#house.flatDoors.map((door) => hangLeaf("hall_flat_door", door))];
  }

  #moveIn({ stairwell, kit: packed }: FittedHouse): void {
    const kit = new Kit(packed);
    const [walls, fittings, leaves] = [wrapTown([stairwell]), new KitBatch(kit, stairwell.outdoors, "shop"), new KitBatch(kit, this.#leaves(), "shop")];
    markPassable(leaves.root, "door");
    this.#farLeaf.visible = false;
    this.root.add(walls, fittings.root, leaves.root);
    this.root.updateMatrixWorld(true);
    this.#inside = { kit, walls, fittings, leaves };
  }
}

export class HouseStage implements Fixture {
  readonly root = new THREE.Group();
  readonly #houses: readonly RaisedHouse[];

  constructor(houses: OpenHouses, buildings: readonly Building[]) {
    const lots = surveyLots(buildings);
    this.#houses = houses.list.map((house) => new RaisedHouse(house, lots.get(house.building)!.number));
    this.root.add(...this.#houses.map(({ root }) => root));
  }

  approach(focus: Pick<Stance, "x" | "y" | "z">, opened: Building | null): void {
    for (const house of this.#houses) house.approach(focus, opened);
  }

  dispose(): void {
    for (const house of this.#houses) house.dispose();
  }
}
