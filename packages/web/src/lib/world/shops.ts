import * as THREE from "three";
import { type DoorActorProximity, type SwingDoor, swingDoor } from "../doorSwing.ts";
import { placeHome } from "../things/homes.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHome } from "../things/thing.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { Cinema } from "./cinema.ts";
import { shopGlass } from "./glass.ts";
import type { Kit } from "./kitMesh.ts";
import { type Fixture, KitBatch } from "./kitBatch.ts";
import { boundsOf, type Building, inQuad, type Placement, type Quad, type Stance, toLocalSpot, toWorldSpot } from "./plan.ts";
import { PANE } from "./shopDoorProps.ts";
import { type Fitting, furnishShop, postOf } from "./shopFittings.ts";
import { DOOR, hasShop, planShop, SHOP, type Shop } from "./shopPlan.ts";
import { joineryOf } from "./site.ts";

const DETAIL_REACH = 15;
const WARES_REACH = 24;
const DOORSTEP = 0.1;
const DOOR_REACH = { still: 1.1, moving: 3.4 } as const;
const PASSAGE = DOOR.w / 2 + 0.15;
const OPEN_ANGLE = 1.42;
const STEEL_FRAME = 0x23272e;
const LAMPLIGHT = { height: 2.2, reach: 9, color: 0xffd296, strength: 3 } as const;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

export interface RoomLamp extends Spot {
  readonly y: number;
  readonly reach: number;
  readonly color: number;
  readonly strength: number;
}

interface Door extends SwingDoor {
  readonly shop: Shop;
  readonly hinge: 1 | -1;
  readonly leaf: Placement;
}

function hangDoor(shop: Shop): Door {
  const hinge = shop.doorX < 0 ? -1 : 1;
  const spot = toWorldSpot(shop, shop.doorX + hinge * (DOOR.w / 2 - DOOR.jamb), DOOR.z);
  const tint = shop.style === "steel" ? STEEL_FRAME : joineryOf(shop.building);
  return {
    shop,
    hinge,
    leaf: { asset: `door_${shop.style}`, ...spot, y: shop.y, rotY: shop.rotY + (hinge > 0 ? Math.PI : 0), scale: 1, tint, isShadowless: true },
    maxOpenRad: OPEN_ANGLE,
    currentAngle: 0,
    holdOpenSec: 0,
    lastSwingDir: -1,
  };
}

function pushDoor({ shop }: Door, actors: readonly DoorActorProximity[]): 1 | -1 | null {
  for (const { x, z, vx, vz } of actors) {
    if (Math.abs(x - shop.x) + Math.abs(z - shop.z) > shop.building.w + DOOR_REACH.moving) continue;
    const { across, out } = toLocalSpot(shop, x, z);
    const [aside, away] = [across - shop.doorX, out - DOOR.z];
    const side = away > 0 ? -1 : 1;
    if (Math.hypot(aside, away) < DOOR_REACH.still) return side;
    const heading = toLocalSpot({ ...shop, x: 0, z: 0 }, vx, vz);
    const isApproaching = heading.out * away < 0 && Math.abs(away) < DOOR_REACH.moving;
    if (isApproaching && Math.abs(aside - (heading.across * away) / heading.out) < PASSAGE) return side;
  }
  return null;
}

function swungLeaf({ leaf, hinge, currentAngle }: Door): Placement {
  return { ...leaf, rotY: leaf.rotY + hinge * currentAngle };
}

const paneMatrix = new THREE.Matrix4();

function turnPane(panes: THREE.InstancedMesh, index: number, { x, y, z, rotY }: Placement): void {
  panes.setMatrixAt(index, paneMatrix.makeRotationY(rotY).setPosition(x, y, z));
  panes.instanceMatrix.needsUpdate = true;
}

export class Shops {
  readonly list: readonly Shop[];
  readonly fittings: readonly (readonly Fitting[])[];
  readonly posts: readonly Stance[];
  readonly wares: readonly ThingHome[];
  readonly #stocked: readonly Shop[];
  readonly #covers: readonly Quad[];
  readonly #doors: readonly Door[];
  readonly #isDetailed: boolean[];
  #goods: KitBatch | null = null;
  #shelved: KitBatch | null = null;
  #leaves: KitBatch | null = null;
  #panes: THREE.InstancedMesh | null = null;
  #cinemas: readonly Cinema[] = [];

  constructor(buildings: readonly Building[]) {
    this.list = buildings.filter(hasShop).map(planShop);
    this.fittings = this.list.map(furnishShop);
    this.posts = this.list.map((shop, i) => postOf(shop, this.fittings[i]!));
    this.wares = stockOn(this.fittings.flat().map(({ placement }) => placement));
    this.#stocked = this.list.filter((_, i) => stockOn(this.fittings[i]!.map(({ placement }) => placement)).length > 0);
    this.#covers = this.list.map((shop) => boundsOf(shop, [-shop.halfWidth, shop.halfWidth], [shop.back, 0]));
    this.#doors = this.list.map(hangDoor);
    this.#isDetailed = this.list.map(() => true);
  }

  roomAt(x: number, z: number): Shop | null {
    for (let i = 0; i < this.list.length; i += 1) {
      if (!inQuad(this.#covers[i]!, x, z, DOORSTEP)) continue;
      const shop = this.list[i]!;
      const { across, out } = toLocalSpot(shop, x, z);
      const isInDoorway = out > SHOP.front && out < DOORSTEP && Math.abs(across - shop.doorX) < DOOR.w / 2;
      if (isInDoorway || (out <= SHOP.front && out > shop.back && Math.abs(across) < shop.halfWidth)) return shop;
    }
    return null;
  }

  coverAt(x: number, z: number): Quad | null {
    const shop = this.roomAt(x, z);
    return shop && this.#covers[this.list.indexOf(shop)]!;
  }

  lampsNear(x: number, z: number): RoomLamp[] {
    const shop = this.roomAt(x, z);
    if (!shop) return [];
    const cinema = this.#cinemas.find((other) => other.isIn(shop));
    const { height, reach, color, strength } = LAMPLIGHT;
    const lamps = [0.3, 0.75].map((share) => ({ ...toWorldSpot(shop, 0, shop.back * share), y: shop.y + height, reach, color, strength: strength * (cinema?.houseLight ?? 1) }));
    return cinema ? [...lamps, cinema.screenLamp] : lamps;
  }

  runCinemas(clock: number, listener: Spot, sounds: OfficeSoundEngine): void {
    const room = this.roomAt(listener.x, listener.z);
    for (const cinema of this.#cinemas) cinema.run(clock, listener, room !== null && cinema.isIn(room), sounds);
  }

  attach(kit: Kit, things: ThingStage): Fixture[] {
    const goods = new KitBatch(kit, this.fittings.flat().map(({ placement }) => placement), "shop");
    const shelved = new KitBatch(kit, this.wares.map((home) => ({ ...placeHome(home), isShadowless: true })), "shop");
    things.attachHomes(this.wares, shelved, 0);
    const leaves = new KitBatch(kit, this.#doors.map(swungLeaf), "street");
    const pane = new THREE.PlaneGeometry(PANE.w, PANE.y1 - PANE.y0).translate(PANE.x, (PANE.y0 + PANE.y1) / 2, 0);
    const panes = new THREE.InstancedMesh(pane, shopGlass, this.#doors.length);
    panes.userData.sharedMaterial = true;
    panes.frustumCulled = false;
    this.#doors.forEach((door, i) => turnPane(panes, i, swungLeaf(door)));
    const cinemas = this.list.filter(({ trade }) => trade === "CINEMA").map((shop) => new Cinema(shop));
    this.#cinemas = cinemas;
    [this.#goods, this.#shelved, this.#leaves, this.#panes] = [goods, shelved, leaves, panes];
    this.#isDetailed.fill(true);
    return [
      goods,
      shelved,
      leaves,
      ...cinemas,
      {
        root: panes,
        dispose() {
          panes.dispose();
          pane.dispose();
        },
      },
    ];
  }

  showDetailsNear({ x, z }: Spot): void {
    if (!this.#goods || !this.#shelved) return;
    this.#shelved.root.visible = this.#stocked.some((shop) => Math.hypot(shop.x - x, shop.z - z) < WARES_REACH);
    let first = 0;
    for (const [i, shop] of this.list.entries()) {
      const isNear = Math.hypot(shop.x - x, shop.z - z) < DETAIL_REACH;
      if (isNear !== this.#isDetailed[i]) {
        this.#isDetailed[i] = isNear;
        for (const [k, { isDeep }] of this.fittings[i]!.entries()) if (isDeep) this.#goods.setVisible(first + k, isNear);
      }
      first += this.fittings[i]!.length;
    }
  }

  stepDoors(actors: readonly DoorActorProximity[], dt: number): Spot[] {
    const rung: Spot[] = [];
    for (const [i, door] of this.#doors.entries()) {
      const wasClosed = door.currentAngle === 0;
      if (!swingDoor(door, pushDoor(door, actors), dt)) continue;
      if (wasClosed) rung.push(door.leaf);
      if (!this.#leaves || !this.#panes) continue;
      const leaf = swungLeaf(door);
      this.#leaves.move(i, leaf);
      turnPane(this.#panes, i, leaf);
    }
    return rung;
  }
}
