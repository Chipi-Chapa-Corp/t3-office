import { gameOf } from "@t3-office/protocol";
import * as THREE from "three";
import { type DoorActorProximity, type SwingDoor, swingDoor } from "../doorSwing.ts";
import type { ArcadeStore } from "../arcade/arcadeStore.ts";
import { ClawMachines } from "../arcade/clawMachines.ts";
import { Machines } from "../arcade/machines.ts";
import { poseAt } from "../arcade/poses.ts";
import { placeHome } from "../things/homes.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHome } from "../things/thing.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { Cinema } from "./cinema.ts";
import { shopGlass } from "./glass.ts";
import type { Kit } from "./kitMesh.ts";
import { type Fixture, KitBatch } from "./kitBatch.ts";
import { type Building, type Placement, type Stance, toLocalSpot, toWorldSpot } from "./plan.ts";
import { PANE } from "./shopDoorProps.ts";
import { BLIND, type Fitting, postOf } from "./shopFittings.ts";
import { DOOR, type Shop } from "./shopPlan.ts";
import { type RoomLamp, ShopRooms } from "./shopRooms.ts";
import { joineryOf } from "./site.ts";
import { Venues } from "../venues/venues.ts";

const DETAIL_REACH = 15;
const WARES_REACH = 24;
const DOOR_REACH = { still: 1.1, moving: 3.4 } as const;
const PASSAGE = DOOR.w / 2 + 0.15;
const OPEN_ANGLE = 1.42;
const BLIND_ROLLS_FOR = 0.9;
const ROLLED_UP = 0.04;
const STEEL_FRAME = 0x23272e;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

interface Door extends SwingDoor {
  readonly shop: Shop;
  readonly hinge: 1 | -1;
  readonly leaf: Placement;
}

interface Blind {
  readonly shop: Shop;
  readonly index: number;
  readonly placement: Placement;
  down: number;
}

function unrolled({ placement, down }: Blind): Placement {
  const [wide] = placement.scale as readonly [number, number, number];
  return { ...placement, scale: [wide, BLIND.long * Math.max(ROLLED_UP, down * down * (3 - 2 * down)), 1] };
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

export class Shops extends ShopRooms {
  readonly posts: readonly (Stance | null)[];
  readonly venues: Venues;
  readonly wares: readonly ThingHome[];
  readonly #stocked: readonly Shop[];
  readonly #doors: readonly Door[];
  readonly #blinds: readonly Blind[];
  readonly #isDetailed: boolean[];
  #goods: KitBatch | null = null;
  #shelved: KitBatch | null = null;
  #leaves: KitBatch | null = null;
  #panes: THREE.InstancedMesh | null = null;
  #cinemas: readonly Cinema[] = [];
  #machines: Machines | null = null;
  #claws: ClawMachines | null = null;

  constructor(
    buildings: readonly Building[],
    readonly fittings: readonly (readonly Fitting[])[],
  ) {
    super(buildings);
    this.posts = this.list.map((shop, i) => postOf(shop, fittings[i]!));
    this.wares = stockOn(this.fittings.flat().map(({ placement }) => placement));
    this.venues = new Venues(this.list);
    this.#stocked = this.list.filter((_, i) => stockOn(this.fittings[i]!.map(({ placement }) => placement)).length > 0);
    this.#doors = this.list.map(hangDoor);
    const owners = fittings.flatMap((own, i) => own.map(({ placement }) => ({ placement, shop: this.list[i]! })));
    this.#blinds = owners.flatMap(({ placement, shop }, index) => (placement.asset === BLIND.asset ? [{ shop, index, placement, down: this.venues.isAtHand(shop) ? 0 : 1 }] : []));
    this.#isDetailed = this.list.map(() => true);
  }

  postIn(shop: Shop): Stance | null {
    return this.venues.livingIn(shop)?.post ?? this.posts[this.list.indexOf(shop)]!;
  }

  override lampsNear(x: number, z: number): readonly RoomLamp[] {
    const room = this.roomAt(x, z);
    const venue = room && this.venues.livingIn(room);
    if (venue) return venue.lamps;
    if (!room) return this.#lampsBehindWindow(x, z);
    const lamps = super.lampsNear(x, z);
    const cinema = this.#cinemas.find(({ shop }) => shop === room);
    return cinema ? [...lamps.map((lamp) => ({ ...lamp, strength: lamp.strength * cinema.houseLight })), cinema.screenLamp] : lamps;
  }

  #lampsBehindWindow(x: number, z: number): readonly RoomLamp[] {
    const seen = this.windowAt(x, z);
    const venue = seen && this.venues.livingIn(seen.shop);
    return venue ? venue.lamps.map((lamp) => ({ ...lamp, strength: lamp.strength * seen.closeness })) : [];
  }

  runCinemas(clock: number, listener: Spot, sounds: OfficeSoundEngine): void {
    const room = this.roomAt(listener.x, listener.z);
    for (const cinema of this.#cinemas) cinema.run(clock, listener, cinema.shop === room, sounds);
  }

  runMachines(store: ArcadeStore, playerAt: (machine: string) => string | null, visitor: Spot, dt: number, sounds: OfficeSoundEngine): string | null {
    const room = this.roomAt(visitor.x, visitor.z);
    this.#machines?.run(store, playerAt, visitor, ({ x, z }) => this.roomAt(x, z) === room, dt, sounds);
    return this.#claws?.run(store, playerAt, visitor, dt, sounds) ?? null;
  }

  prizesIn(machine: string, isAway: (id: string) => boolean): number {
    return this.#claws?.prizesIn(machine, isAway) ?? 0;
  }

  poseAtMachine(seat: string, skeleton: Skeleton): void {
    if (gameOf(seat) === "claw") poseAt("claw", skeleton, null, 0, 0);
    else this.#machines?.pose(seat, skeleton);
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
    const placements = this.fittings.flat().map(({ placement }) => placement);
    const machines = new Machines(placements);
    const claws = new ClawMachines(kit, placements, (toy, isShown) => things.showHome(toy, isShown));
    [this.#machines, this.#claws] = [machines, claws];
    [this.#goods, this.#shelved, this.#leaves, this.#panes] = [goods, shelved, leaves, panes];
    this.#isDetailed.fill(true);
    for (const blind of this.#blinds) goods.move(blind.index, unrolled(blind));
    return [
      goods,
      shelved,
      leaves,
      ...cinemas,
      machines,
      claws,
      this.venues,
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

  stepBlinds(dt: number): void {
    for (const blind of this.#blinds) {
      const wanted = this.venues.livingIn(blind.shop) ? 0 : 1;
      if (blind.down === wanted) continue;
      const change = dt / BLIND_ROLLS_FOR;
      blind.down = Math.min(1, Math.max(0, blind.down + (wanted ? change : -change)));
      this.#goods?.move(blind.index, unrolled(blind));
    }
  }

  stepDoors(actors: readonly DoorActorProximity[], dt: number): Spot[] {
    const rung: Spot[] = [];
    for (const [i, door] of this.#doors.entries()) {
      const wasClosed = door.currentAngle === 0;
      if (!swingDoor(door, this.venues.isLocked(door.shop) ? null : pushDoor(door, actors), dt)) continue;
      if (wasClosed) rung.push(door.leaf);
      if (!this.#leaves || !this.#panes) continue;
      const leaf = swungLeaf(door);
      this.#leaves.move(i, leaf);
      turnPane(this.#panes, i, leaf);
    }
    return rung;
  }
}
