import { gameOf } from "@t3-office/protocol";
import * as THREE from "three";
import { type DoorActorProximity, pushedBy, type SwingDoor, swingDoor } from "../doorSwing.ts";
import type { ArcadeStore } from "../arcade/arcadeStore.ts";
import { ClawMachines } from "../arcade/clawMachines.ts";
import { Machines } from "../arcade/machines.ts";
import { poseAt } from "../arcade/poses.ts";
import { placeHome } from "../things/homes.ts";
import { stockOn } from "../things/stock.ts";
import type { Shelves } from "../things/goods.ts";
import type { ThingHome } from "../things/thing.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Lamp } from "../render/lampVolume.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { Cinema } from "./cinema.ts";
import { shopGlass } from "./glass.ts";
import type { Kit } from "./kitMesh.ts";
import { type Fixture, KitBatch } from "./kitBatch.ts";
import { type Building, type Placement, type Stance, toWorldSpot } from "./plan.ts";
import { PANE } from "./shopDoorProps.ts";
import { BLIND, type Fitting, postOf } from "./shopFittings.ts";
import type { Hall } from "./halls.ts";
import { DOOR, type Shop } from "./shopPlan.ts";
import { dimmed, hungIn, lampsIn, RoomAir } from "./roomLight.ts";
import { ShopRooms } from "./shopRooms.ts";
import { joineryOf } from "./site.ts";
import { emptyFlatsIn, flatsIn } from "../homes/flats/index.ts";
import type { SharedNotes } from "../venues/venue.ts";
import { hallPremisesOf, premisesOf } from "../venues/premises.ts";
import { Venues } from "../venues/venues.ts";

const DETAIL_REACH = 15;
const WARES_REACH = 24;
const OPEN_ANGLE = 1.42;
const LIT_WITHIN = 56;
const BLIND_ROLLS_FOR = 0.9;
const ROLLED_UP = 0.04;
const STEEL_FRAME = 0x23272e;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

interface Door extends SwingDoor {
  readonly shop: Shop;
  readonly doorway: Stance;
  readonly hinge: 1 | -1;
  readonly leaf: Placement;
}

interface Blind {
  readonly shop: Shop | Hall;
  readonly long: number;
  readonly index: number;
  readonly placement: Placement;
  down: number;
}

function unrolled({ placement, long, down }: Blind): Placement {
  const [wide] = placement.scale as readonly [number, number, number];
  return { ...placement, scale: [wide, long * Math.max(ROLLED_UP, down * down * (3 - 2 * down)), 1] };
}

function hangBlinds(hall: Hall): { readonly shop: Hall; readonly long: number; readonly placement: Placement }[] {
  return hall.plan.blinds.map(({ x, y, w, h }) => ({
    shop: hall,
    long: h,
    placement: { asset: BLIND.asset, ...toWorldSpot(hall, x, hall.plan.front - BLIND.behind), y: hall.y + y + h, rotY: hall.rotY, scale: [w, 1, 1], tint: hall.decor.paint, isShadowless: true },
  }));
}

function hangDoor(shop: Shop): Door {
  const hinge = shop.doorX < 0 ? -1 : 1;
  const spot = toWorldSpot(shop, shop.doorX + hinge * (DOOR.w / 2 - DOOR.jamb), DOOR.z);
  const tint = shop.style === "steel" ? STEEL_FRAME : joineryOf(shop.building);
  return {
    shop,
    doorway: { ...toWorldSpot(shop, shop.doorX, DOOR.z), y: shop.y, rotY: shop.rotY },
    hinge,
    leaf: { asset: `door_${shop.style}`, ...spot, y: shop.y, rotY: shop.rotY + (hinge > 0 ? Math.PI : 0), scale: 1, tint, isShadowless: true },
    maxOpenRad: OPEN_ANGLE,
    currentAngle: 0,
    holdOpenSec: 0,
    lastSwingDir: -1,
  };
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
  readonly #curtains: readonly Pick<Blind, "shop" | "long" | "placement">[];
  readonly #blinds: readonly Blind[];
  readonly #isDetailed: boolean[];
  readonly #lamps: readonly (readonly Lamp[])[];
  readonly #air: readonly RoomAir[];
  readonly #hallLamps: readonly (readonly Lamp[])[];
  #goods: KitBatch | null = null;
  #shelved: KitBatch | null = null;
  #leaves: KitBatch | null = null;
  #panes: THREE.InstancedMesh | null = null;
  readonly #cinemas: Cinema[] = [];
  #machines: Machines | null = null;
  #claws: ClawMachines | null = null;

  constructor(
    buildings: readonly Building[],
    readonly fittings: readonly (readonly Fitting[])[],
    readonly place = "",
  ) {
    super(buildings);
    this.posts = this.list.map((shop, i) => postOf(shop, fittings[i]!));
    this.wares = stockOn(this.fittings.flat().map(({ placement }) => placement), place);
    this.venues = new Venues([...premisesOf(this.list), ...hallPremisesOf(this.halls), ...flatsIn(buildings)], emptyFlatsIn(buildings));
    this.#stocked = this.list.filter((_, i) => stockOn(this.fittings[i]!.map(({ placement }) => placement)).length > 0);
    this.#doors = this.list.map(hangDoor);
    const owners = fittings.flatMap((own, i) => own.map(({ placement }) => ({ placement, shop: this.list[i]! })));
    this.#curtains = this.halls.flatMap(hangBlinds);
    this.#blinds = [
      ...owners.flatMap(({ placement, shop }, index) => (placement.asset === BLIND.asset ? [{ shop, index, placement, long: BLIND.long }] : [])),
      ...this.#curtains.map((blind, i) => ({ ...blind, index: owners.length + i })),
    ].map((blind) => ({ ...blind, down: this.venues.isAtHand(blind.shop) ? 0 : 1 }));
    this.#isDetailed = this.list.map(() => true);
    this.#air = this.list.map((shop) => new RoomAir(shop, { wall: shop.decor.wall, floor: shop.decor.ground }));
    this.#hallLamps = this.halls.map(lampsIn);
    this.#lamps = this.list.map((shop, i) => hungIn(shop, fittings[i]!.map(({ placement }) => placement)));
  }

  postIn(shop: Shop | Hall): Stance | null {
    const living = this.venues.livingIn(shop);
    return living ? living.post : (this.posts[this.list.findIndex((one) => one === shop)] ?? null);
  }

  override notesIn(hall: Hall): Pick<SharedNotes, "read"> {
    return this.venues.notesIn(hall);
  }

  lampsNear(x: number, z: number, daylight: number): readonly Lamp[] {
    const isNear = (room: Shop | Hall): boolean => Math.hypot(room.x - x, room.z - z) < LIT_WITHIN;
    return [
      ...this.list.flatMap((shop, i) => (isNear(shop) ? this.#lightOf(shop, this.#lamps[i]!, this.#air[i]!.lightAt(daylight)) : [])),
      ...this.halls.flatMap((hall, i) => (isNear(hall) ? (this.venues.livingIn(hall)?.lightAt(hall.plan.entrance === 0 ? daylight : 0) ?? this.#hallLamps[i]!) : [])),
    ];
  }

  #lightOf(shop: Shop, lamps: readonly Lamp[], air: readonly Lamp[]): readonly Lamp[] {
    const venue = this.venues.livingIn(shop);
    const cinema = this.#cinemas.find((own) => own.shop === shop);
    if (venue) return [...venue.lamps, ...air];
    return cinema ? [...dimmed(lamps, cinema.houseLight), ...dimmed(air, cinema.airLight), cinema.screenLamp] : [...lamps, ...air];
  }

  runCinemas(clock: number, listener: Pick<Stance, "x" | "y" | "z">, sounds: OfficeSoundEngine): void {
    for (const cinema of this.#cinemas) cinema.run(clock, listener, sounds);
  }

  runMachines(store: ArcadeStore, playerAt: (machine: string) => string | null, visitor: Pick<Stance, "x" | "y" | "z">, dt: number, sounds: OfficeSoundEngine): string | null {
    this.#machines?.run(store, playerAt, visitor, dt, sounds);
    return this.#claws?.run(store, playerAt, visitor, dt, sounds) ?? null;
  }

  prizesIn(machine: string, isAway: (id: string) => boolean): number {
    return this.#claws?.prizesIn(machine, isAway) ?? 0;
  }

  poseAtMachine(seat: string, skeleton: Skeleton, bearer: BearerBody): void {
    if (gameOf(seat) === "claw") poseAt("claw", skeleton, bearer, null, 0, 0);
    else this.#machines?.pose(seat, skeleton, bearer);
  }

  *attach(kit: Kit, things: ThingStage): Generator<Fixture | null, void> {
    const placements = this.fittings.flat().map(({ placement }) => placement);
    this.detach(things);
    this.#isDetailed.fill(true);
    const goods = yield* KitBatch.raise(kit, [...placements, ...this.#curtains.map(({ placement }) => placement)], "shop");
    things.uses.attach(`${this.place}shops`, placements, goods, (piece, x, z) => this.roomAt(x, z) === this.roomAt(piece.x, piece.z));
    for (const blind of this.#blinds) goods.move(blind.index, unrolled(blind));
    yield (this.#goods = goods);
    const shelved = new KitBatch(kit, this.wares.map((home) => ({ ...placeHome(home), isShadowless: true })), "shop");
    things.attachHomes(this.wares, shelved, 0);
    yield (this.#shelved = shelved);
    yield (this.#leaves = new KitBatch(kit, this.#doors.map(swungLeaf), "street"));
    const pane = new THREE.PlaneGeometry(PANE.w, PANE.y1 - PANE.y0).translate(PANE.x, (PANE.y0 + PANE.y1) / 2, 0);
    const panes = new THREE.InstancedMesh(pane, shopGlass, this.#doors.length);
    panes.userData.sharedMaterial = true;
    panes.frustumCulled = false;
    this.#doors.forEach((door, i) => turnPane(panes, i, swungLeaf(door)));
    this.#panes = panes;
    yield {
      root: panes,
      dispose() {
        panes.dispose();
        pane.dispose();
      },
    };
    yield (this.#machines = new Machines(placements, this.place));
    yield (this.#claws = new ClawMachines(kit, placements, this.place, (toy, isShown) => things.showHome(toy, isShown)));
    yield this.venues;
    for (const shop of this.list.filter(({ trade }) => trade === "CINEMA")) {
      const cinema = new Cinema(shop);
      this.#cinemas.push(cinema);
      yield cinema;
    }
  }

  detach(things: ThingStage): void {
    if (this.#goods) things.uses.detach(this.#goods);
    this.#goods = this.#shelved = this.#leaves = this.#panes = this.#machines = this.#claws = null;
    this.#cinemas.length = 0;
  }

  stock(shelves: Shelves): void {
    shelves.add(this.fittings.flat().map(({ placement }) => placement), this.#goods!);
  }

  showDetailsNear({ x, z }: Spot): void {
    if (this.#shelved) this.#shelved.root.visible = this.#stocked.some((shop) => Math.hypot(shop.x - x, shop.z - z) < WARES_REACH);
    if (!this.#goods) return;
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
      if (!swingDoor(door, this.venues.isLocked(door.shop) ? null : pushedBy(door.doorway, actors), dt)) continue;
      if (wasClosed) rung.push(door.leaf);
      if (!this.#leaves || !this.#panes) continue;
      const leaf = swungLeaf(door);
      this.#leaves.move(i, leaf);
      turnPane(this.#panes, i, leaf);
    }
    return rung;
  }
}
